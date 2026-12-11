// Camera frame hub — the final answer to camera contention. A physical
// camera can be opened exactly ONCE on most systems, but several windows
// (operator previews, the zoom output, the audience output) all need the
// feed at once. So: the main window acquires each camera once and forwards
// JPEG frames to the output windows over Tauri events. Every consumer in
// the main window shares the same stream directly; output windows render
// the forwarded frames. System-wide acquisitions per camera: exactly one.
//
// This pipe is also the foundation the native virtual camera will use —
// same frames, different sink.
import { useEffect } from "react";
import { emit, emitTo, listen } from "@tauri-apps/api/event";
import { acquireCamera, releaseCamera } from "./cameraStream";

const ACQUIRE = "animo:camera-acquire";
const RELEASE = "animo:camera-release";
const FRAMES = "animo:camera-frame";
const FRAME_W = 960;
const FRAME_H = 540;
const INTERVAL_MS = 50; // 20 fps — smooth enough for PIP/fullscreen use, cheap enough to run all day

/** Main window only: owns the cameras and serves frames to output windows. */
export function useCameraHub() {
  useEffect(() => {
    const refs = new Map<string, Set<string>>();
    const loops = new Map<string, () => void>();

    const start = async (deviceId: string) => {
      if (loops.has(deviceId)) return;
      // Placeholder so a second request during acquisition doesn't double-start.
      loops.set(deviceId, () => {});
      const stream = await acquireCamera(deviceId).catch(() => null);
      if (!stream) {
        loops.delete(deviceId);
        return;
      }
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      video.play().catch(() => {});
      const canvas = document.createElement("canvas");
      canvas.width = FRAME_W;
      canvas.height = FRAME_H;
      const ctx = canvas.getContext("2d");
      const iv = setInterval(() => {
        if (!ctx || video.readyState < 2) return;
        // No remote consumers left — the release path handles teardown, but
        // guard against drawing after stop anyway.
        ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H);
        const data = canvas.toDataURL("image/jpeg", 0.72);
        emit(FRAMES, { deviceId, data }).catch(() => {});
      }, INTERVAL_MS);
      loops.set(deviceId, () => {
        clearInterval(iv);
        video.srcObject = null;
        releaseCamera(deviceId);
      });
    };

    const stop = (deviceId: string) => {
      loops.get(deviceId)?.();
      loops.delete(deviceId);
    };

    const unlistenAcq = listen<{ deviceId: string; consumer: string }>(ACQUIRE, (e) => {
      const id = e.payload.deviceId;
      // Refcount by CONSUMER IDENTITY: consumers heartbeat their request to
      // survive races, so counting raw requests would inflate without bound.
      // A repeated acquire from the same consumer is a no-op.
      const set = refs.get(id) ?? new Set<string>();
      const isNew = !set.has(e.payload.consumer);
      set.add(e.payload.consumer);
      refs.set(id, set);
      if (isNew) start(id).catch(() => {});
    });
    const unlistenRel = listen<{ deviceId: string; consumer: string }>(RELEASE, (e) => {
      const id = e.payload.deviceId;
      const set = refs.get(id);
      if (!set) return;
      set.delete(e.payload.consumer);
      if (set.size === 0) {
        refs.delete(id);
        stop(id);
      }
    });

    return () => {
      unlistenAcq.then((f) => f());
      unlistenRel.then((f) => f());
      for (const id of [...loops.keys()]) stop(id);
    };
  }, []);
}

/** Output windows: request frames for a camera and receive them here. */
export function requestCameraFrames(deviceId: string, consumer: string): void {
  emitTo("main", ACQUIRE, { deviceId, consumer }).catch(() => {});
}
export function releaseCameraFrames(deviceId: string, consumer: string): void {
  emitTo("main", RELEASE, { deviceId, consumer }).catch(() => {});
}
export function onCameraFrames(cb: (deviceId: string, data: string) => void): Promise<() => void> {
  return listen<{ deviceId: string; data: string }>(FRAMES, (e) => cb(e.payload.deviceId, e.payload.data));
}
