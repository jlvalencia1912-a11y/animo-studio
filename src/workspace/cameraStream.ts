// Unified camera stream & device manager.
//
// Primary path: native Rust `ffmpeg` multi-camera hub (`camera_poll_frame`),
// which captures any number of physical/Continuity/USB/HDMI cameras
// concurrently at 30fps without WebKit's single-camera muting rule, and
// serves raw binary JPEG frames to all windows (`main`, `audience`, `zoom`,
// `stage`) with zero cross-window contention.
//
// Fallback path: serialized WebKit `getUserMedia` for WebKit-only virtual
// devices that AVFoundation's device list doesn't expose (e.g. macOS
// Continuity Desk View Camera).
import { invoke } from "@tauri-apps/api/core";

export interface CamDevice {
  deviceId: string;
  label: string;
}

const LABELS_STORAGE_KEY = "animo-camera-labels-v1";
const labelMap = new Map<string, string>();
let hydratedLabels = false;
let permissionProbed = false;

function hydrateLabels() {
  if (hydratedLabels) return;
  hydratedLabels = true;
  try {
    const raw = localStorage.getItem(LABELS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(parsed)) {
      if (k && v) labelMap.set(k, v);
    }
  } catch {
    // ignore storage errors
  }
}

function persistLabels() {
  try {
    const obj: Record<string, string> = {};
    for (const [k, v] of labelMap.entries()) obj[k] = v;
    localStorage.setItem(LABELS_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

export function rememberCameraLabel(deviceId: string, label: string) {
  hydrateLabels();
  if (!deviceId || !label) return;
  if (labelMap.get(deviceId) !== label) {
    labelMap.set(deviceId, label);
    persistLabels();
  }
}

// --- Device visibility management -----------------------------------------
// Any video-input device enumerates as a camera; operators pick which ones
// appear in the app and hide the rest (virtual capture cables, screen
// capture devices, spare webcams...). Persisted per machine.
const HIDDEN_STORAGE_KEY = "animo-hidden-cameras-v1";
let hiddenIds: Set<string> | null = null;

function loadHidden(): Set<string> {
  if (hiddenIds) return hiddenIds;
  hiddenIds = new Set<string>();
  try {
    const raw = localStorage.getItem(HIDDEN_STORAGE_KEY);
    if (raw) {
      for (const id of JSON.parse(raw) as string[]) hiddenIds.add(id);
    }
  } catch {
    // ignore
  }
  return hiddenIds;
}

export function getHiddenCameraIds(): Set<string> {
  return new Set(loadHidden());
}

export function setCameraHidden(deviceId: string, hidden: boolean): void {
  const set = loadHidden();
  if (hidden) set.add(deviceId);
  else set.delete(deviceId);
  try {
    localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

/** Every video-input device, including hidden ones — for the manager UI. */
export async function listAllCameras(): Promise<CamDevice[]> {
  return enumerateCameras();
}

export function resolveCameraLabel(deviceId: string, explicitLabel?: string): string {
  hydrateLabels();
  if (explicitLabel && explicitLabel.trim()) {
    rememberCameraLabel(deviceId, explicitLabel.trim());
    return explicitLabel.trim();
  }
  if (deviceId.startsWith("native:")) {
    return deviceId.slice("native:".length);
  }
  return labelMap.get(deviceId) ?? "";
}

// Global serialized queue for any WebKit getUserMedia call so two calls
// never overlap and hang Continuity devices.
let webkitQueue: Promise<unknown> = Promise.resolve();

function runSerializedWebkit<T>(fn: () => Promise<T>): Promise<T> {
  const next = webkitQueue.then(fn, fn);
  webkitQueue = next.catch(() => {});
  return next;
}

/** Enumerate all available cameras WITHOUT disrupting active streams.
 *  Crucially, never calls getUserMedia({ video: true }) if labels are
 *  already unlocked — calling a rogue probe stream in WKWebView mutes
 *  existing camera tracks. */
async function enumerateCameras(): Promise<CamDevice[]> {
  hydrateLabels();
  const out: CamDevice[] = [];
  const seenNames = new Set<string>();

  try {
    if (navigator.mediaDevices?.enumerateDevices) {
      let devices = await navigator.mediaDevices.enumerateDevices();
      let videoInputs = devices.filter((d) => d.kind === "videoinput");
      const allEmptyLabels =
        videoInputs.length > 0 && videoInputs.every((d) => !d.label || !d.label.trim());

      if (allEmptyLabels && !permissionProbed && devicesMap.size === 0) {
        permissionProbed = true;
        await runSerializedWebkit(async () => {
          const probe = await Promise.race<MediaStream | null>([
            navigator.mediaDevices.getUserMedia({ video: true, audio: false }),
            new Promise<null>((r) => setTimeout(() => r(null), 4000)),
          ]).catch((): null => null);
          (probe as MediaStream | null)?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
        });
        devices = await navigator.mediaDevices.enumerateDevices();
        videoInputs = devices.filter((d) => d.kind === "videoinput");
      }

      videoInputs.forEach((d, i) => {
        const label = (d.label || "").trim() || `Camera ${i + 1}`;
        const id = d.deviceId || `native:${label}`;
        rememberCameraLabel(id, label);
        seenNames.add(label.toLowerCase());
        out.push({ deviceId: id, label });
      });
    }
  } catch {
    // fall through to native enumeration
  }

  try {
    const native = await invoke<{ index: string; name: string }[]>("list_native_cameras");
    for (const nc of native) {
      const clean = nc.name.trim();
      if (!clean || seenNames.has(clean.toLowerCase())) continue;
      const id = `native:${clean}`;
      rememberCameraLabel(id, clean);
      seenNames.add(clean.toLowerCase());
      out.push({ deviceId: id, label: clean });
    }
  } catch {
    // ignore
  }

  return out;
}

/** Cameras visible to the operator — hidden devices filtered out. */
export async function listCameras(): Promise<CamDevice[]> {
  const all = await enumerateCameras();
  const hidden = loadHidden();
  return all.filter((c) => !hidden.has(c.deviceId));
}

// ============================================================================
// Primary path: Shared per-window Native Binary Frame Poller
// ============================================================================

interface NativeSubscriber {
  onFrame: (blobUrl: string) => void;
  onUnsupported: () => void;
}

interface NativePoller {
  cameraName: string;
  seq: number;
  currentUrl: string | null;
  prevUrl: string | null;
  unsupported: boolean;
  subs: Set<NativeSubscriber>;
  running: boolean;
  graceTimer: ReturnType<typeof setTimeout> | null;
}

const nativePollers = new Map<string, NativePoller>();

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) return new Uint8Array(raw);
  return new Uint8Array(0);
}

function startPollerLoop(poller: NativePoller) {
  if (poller.running) return;
  poller.running = true;

  const step = async () => {
    while (poller.running) {
      try {
        const raw = await invoke<unknown>("camera_poll_frame", {
          cameraName: poller.cameraName,
          afterSeq: poller.seq,
        });
        if (!poller.running) break;
        const bytes = toUint8Array(raw);
        if (bytes.byteLength === 1 && bytes[0] === 0) {
          // Rust signaled this device isn't in ffmpeg's native list (e.g. Desk View)
          poller.unsupported = true;
          poller.running = false;
          for (const sub of [...poller.subs]) sub.onUnsupported();
          break;
        }
        if (bytes.byteLength >= 10) {
          const dv = new DataView(bytes.buffer, bytes.byteOffset, 8);
          const hi = dv.getUint32(0, false);
          const lo = dv.getUint32(4, false);
          poller.seq = hi * 0x100000000 + lo;

          const jpeg = bytes.subarray(8);
          const nextUrl = URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
          if (poller.prevUrl) URL.revokeObjectURL(poller.prevUrl);
          poller.prevUrl = poller.currentUrl;
          poller.currentUrl = nextUrl;

          for (const sub of [...poller.subs]) sub.onFrame(nextUrl);
        }
      } catch {
        // transient IPC error — retry gently
      }
      await new Promise((r) => setTimeout(r, 33));
    }
  };

  step();
}

export function subscribeNativeCamera(
  cameraName: string,
  onFrame: (blobUrl: string) => void,
  onUnsupported: () => void,
): () => void {
  const key = cameraName.trim();
  if (!key) {
    onUnsupported();
    return () => {};
  }

  let poller = nativePollers.get(key);
  if (!poller) {
    poller = {
      cameraName: key,
      seq: 0,
      currentUrl: null,
      prevUrl: null,
      unsupported: false,
      subs: new Set(),
      running: false,
      graceTimer: null,
    };
    nativePollers.set(key, poller);
  }

  if (poller.graceTimer) {
    clearTimeout(poller.graceTimer);
    poller.graceTimer = null;
  }

  const sub: NativeSubscriber = { onFrame, onUnsupported };
  poller.subs.add(sub);

  if (poller.unsupported) {
    queueMicrotask(() => {
      if (poller!.subs.has(sub)) onUnsupported();
    });
  } else {
    if (poller.currentUrl) {
      onFrame(poller.currentUrl);
    }
    startPollerLoop(poller);
  }

  return () => {
    const p = nativePollers.get(key);
    if (!p) return;
    p.subs.delete(sub);
    if (p.subs.size === 0 && !p.graceTimer) {
      // Keep warm for 1.5s across module switches / StrictMode remounts so
      // switching Present <-> Outputs is instantaneous with zero flicker.
      p.graceTimer = setTimeout(() => {
        p.graceTimer = null;
        if (p.subs.size > 0) return;
        p.running = false;
        if (p.currentUrl) URL.revokeObjectURL(p.currentUrl);
        if (p.prevUrl) URL.revokeObjectURL(p.prevUrl);
        p.currentUrl = null;
        p.prevUrl = null;
        nativePollers.delete(key);
      }, 1500);
    }
  };
}

// ============================================================================
// Secondary fallback: WebKit getUserMedia (for WebKit-only virtual cameras)
// ============================================================================

interface DeviceState {
  refs: number;
  stream: MediaStream | null;
  promise: Promise<MediaStream> | null;
  stopWhenReady: boolean;
}

const devicesMap = new Map<string, DeviceState>();

function isHealthyStream(stream: MediaStream | null): stream is MediaStream {
  if (!stream || !stream.active) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks.every((t) => t.readyState === "live" && !t.muted);
}

function openWebkitDevice(deviceId: string): Promise<MediaStream> {
  const open = () =>
    navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: deviceId } },
      audio: false,
    });
  const withTimeout = (p: Promise<MediaStream>) =>
    Promise.race([
      p,
      new Promise<MediaStream>((_, reject) =>
        setTimeout(() => reject(new Error("camera acquisition timed out")), 6000),
      ),
    ]);
  return runSerializedWebkit(() =>
    withTimeout(open()).catch((firstError) =>
      new Promise<MediaStream>((resolve, reject) =>
        setTimeout(() => withTimeout(open()).then(resolve, reject), 1000),
      ).catch(() => {
        throw firstError;
      }),
    ),
  );
}

export function acquireCamera(deviceId: string): Promise<MediaStream> {
  let s = devicesMap.get(deviceId);
  if (!s) {
    s = { refs: 0, stream: null, promise: null, stopWhenReady: false };
    devicesMap.set(deviceId, s);
  }
  s.refs++;
  if (s.refs > 0) s.stopWhenReady = false;
  if (isHealthyStream(s.stream)) return Promise.resolve(s.stream);
  const stale = (s as { stream: MediaStream | null }).stream;
  if (stale) {
    (stale as MediaStream).getTracks().forEach((t: MediaStreamTrack) => t.stop());
    s.stream = null;
  }
  if (!s.promise) {
    s.promise = openWebkitDevice(deviceId)
      .then((stream) => {
        if (s!.stopWhenReady || s!.refs <= 0) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error("acquisition superseded");
        }
        s!.stream = stream;
        return stream;
      })
      .finally(() => {
        s!.promise = null;
      });
  }
  return s.promise;
}

export function releaseCamera(deviceId: string): void {
  const s = devicesMap.get(deviceId);
  if (!s) return;
  s.refs--;
  if (s.refs > 0) return;
  if (s.stream) {
    s.stream.getTracks().forEach((t) => t.stop());
    s.stream = null;
  } else if (s.promise) {
    s.stopWhenReady = true;
  }
}
