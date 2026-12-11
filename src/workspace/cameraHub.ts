// Fallback frame hub for WebKit-only virtual cameras (such as macOS
// Continuity Desk View) when viewed in secondary output windows.
// Standard cameras stream directly from Rust's native `ffmpeg` hub and
// never touch this path.
//
// Importantly, WebKit refuses to decode MediaStream frames on a detached
// <video> element — the element MUST be mounted in document.body with
// non-zero dimensions and autoplay enabled.
import { useEffect } from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { acquireCamera, releaseCamera } from "./cameraStream";

const ACQUIRE = "animo:camera-acquire";
const RELEASE = "animo:camera-release";
const FRAMES = "animo:camera-frame";
const FRAME_W = 960;
const FRAME_H = 540;
const INTERVAL_MS = 45;

interface ConsumerEntry {
  winLabel: string;
  lastSeen: number;
}

export function useCameraHub() {
  useEffect(() => {
    const refs = new Map<string, Map<string, ConsumerEntry>>();
    const loops = new Map<string, () => void>();

    const host = document.createElement("div");
    host.style.cssText =
      "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;overflow:hidden;z-index:-1;";
    document.body.appendChild(host);

    const stop = (deviceId: string) => {
      loops.get(deviceId)?.();
      loops.delete(deviceId);
    };

    const start = async (deviceId: string) => {
      if (loops.has(deviceId)) return;
      loops.set(deviceId, () => {});
      const stream = await acquireCamera(deviceId).catch(() => null);
      if (!stream || !refs.get(deviceId)?.size) {
        if (stream) releaseCamera(deviceId);
        loops.delete(deviceId);
        return;
      }

      const video = document.createElement("video");
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.style.cssText = "width:2px;height:2px;";
      host.appendChild(video);
      video.srcObject = stream;
      video.play().catch(() => {});

      const canvas = document.createElement("canvas");
      canvas.width = FRAME_W;
      canvas.height = FRAME_H;
      const ctx = canvas.getContext("2d");
      let sending = false;

      const iv = setInterval(() => {
        if (sending || !ctx || video.readyState < 2 || video.videoWidth === 0) return;
        const consumers = refs.get(deviceId);
        if (!consumers || consumers.size === 0) return;

        ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H);
        const data = canvas.toDataURL("image/jpeg", 0.72);
        const targets = new Set<string>();
        for (const c of consumers.values()) targets.add(c.winLabel);

        sending = true;
        Promise.all(
          [...targets].map((label) => emitTo(label, FRAMES, { deviceId, data }).catch(() => {})),
        ).finally(() => {
          sending = false;
        });
      }, INTERVAL_MS);

      loops.set(deviceId, () => {
        clearInterval(iv);
        video.srcObject = null;
        video.remove();
        releaseCamera(deviceId);
      });
    };

    const reaper = setInterval(() => {
      const cutoff = Date.now() - 6500;
      for (const [id, map] of [...refs.entries()]) {
        for (const [cid, entry] of [...map.entries()]) {
          if (entry.lastSeen < cutoff) map.delete(cid);
        }
        if (map.size === 0) {
          refs.delete(id);
          stop(id);
        }
      }
    }, 2000);

    const unlistenAcq = listen<{ deviceId: string; consumer: string; winLabel?: string }>(
      ACQUIRE,
      (e) => {
        const { deviceId, consumer, winLabel } = e.payload;
        const map = refs.get(deviceId) ?? new Map<string, ConsumerEntry>();
        map.set(consumer, { winLabel: winLabel || "audience", lastSeen: Date.now() });
        refs.set(deviceId, map);
        if (!loops.has(deviceId)) start(deviceId).catch(() => {});
      },
    );

    const unlistenRel = listen<{ deviceId: string; consumer: string }>(RELEASE, (e) => {
      const { deviceId, consumer } = e.payload;
      const map = refs.get(deviceId);
      if (!map) return;
      map.delete(consumer);
      if (map.size === 0) {
        refs.delete(deviceId);
        stop(deviceId);
      }
    });

    return () => {
      clearInterval(reaper);
      unlistenAcq.then((f) => f());
      unlistenRel.then((f) => f());
      for (const id of [...loops.keys()]) stop(id);
      host.remove();
    };
  }, []);
}

export function requestCameraFrames(deviceId: string, consumer: string): void {
  const winLabel = getCurrentWindow().label;
  emitTo("main", ACQUIRE, { deviceId, consumer, winLabel }).catch(() => {});
}

export function releaseCameraFrames(deviceId: string, consumer: string): void {
  emitTo("main", RELEASE, { deviceId, consumer }).catch(() => {});
}

export function onCameraFrames(cb: (deviceId: string, data: string) => void): Promise<() => void> {
  return listen<{ deviceId: string; data: string }>(FRAMES, (e) =>
    cb(e.payload.deviceId, e.payload.data),
  );
}
