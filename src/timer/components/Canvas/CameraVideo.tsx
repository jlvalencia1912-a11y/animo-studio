// Universal live camera renderer across all windows and modules.
//
// 1. Primary path ("native"): streams 30fps JPEG frames from the Rust
//    `ffmpeg` camera hub (`subscribeNativeCamera`). Supports any number of
//    simultaneous cameras and windows (`main`, `audience`, `zoom`, `stage`)
//    with zero WebKit muting or device-lock contention.
// 2. Fallback path ("webkit"): used automatically for WebKit-only virtual
//    cameras not listed in AVFoundation (e.g. Continuity Desk View).
import { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  acquireCamera,
  releaseCamera,
  resolveCameraLabel,
  subscribeNativeCamera,
} from "../../../workspace/cameraStream";
import {
  requestCameraFrames,
  releaseCameraFrames,
  onCameraFrames,
} from "../../../workspace/cameraHub";

function RemoteWebkitCamera({
  deviceId,
  objectFit,
  opacity,
  className,
}: {
  deviceId: string;
  objectFit: "cover" | "contain";
  opacity: number;
  className: string;
}) {
  const [frame, setFrame] = useState<string | null>(null);
  const consumer = useMemo(() => Math.random().toString(36).slice(2), []);

  useEffect(() => {
    setFrame(null);
    requestCameraFrames(deviceId, consumer);
    const beat = setInterval(() => requestCameraFrames(deviceId, consumer), 2000);
    let unlisten: (() => void) | undefined;
    onCameraFrames((id, data) => {
      if (id === deviceId) setFrame(data);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      clearInterval(beat);
      releaseCameraFrames(deviceId, consumer);
      unlisten?.();
    };
  }, [deviceId, consumer]);

  if (!frame) {
    return (
      <div className={`flex items-center justify-center bg-black ${className}`}>
        <span className="px-2 text-center text-white/50 text-xs">Starting camera…</span>
      </div>
    );
  }
  return (
    <img
      src={frame}
      className={className}
      style={{ objectFit, opacity }}
      alt=""
      draggable={false}
    />
  );
}

function WebkitFallbackCamera({
  deviceId,
  objectFit,
  opacity,
  className,
}: {
  deviceId: string;
  objectFit: "cover" | "contain";
  opacity: number;
  className: string;
}) {
  const isMain = getCurrentWindow().label === "main";
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!isMain) return;
    let cancelled = false;
    setFailed(false);
    acquireCamera(deviceId)
      .then((s) => {
        if (cancelled) {
          releaseCamera(deviceId);
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
        const track = s.getVideoTracks()[0];
        const onEnded = () => {
          if (!cancelled) setFailed(true);
        };
        const onMute = () => {
          // If WebKit transiently mutes the track, re-acquire after a beat.
          setTimeout(() => {
            if (!cancelled && track.muted) {
              setRetryTick((t) => t + 1);
            }
          }, 800);
        };
        track?.addEventListener("ended", onEnded);
        track?.addEventListener("mute", onMute);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      releaseCamera(deviceId);
    };
  }, [deviceId, isMain, retryTick]);

  if (!isMain) {
    return (
      <RemoteWebkitCamera
        deviceId={deviceId}
        objectFit={objectFit}
        opacity={opacity}
        className={className}
      />
    );
  }

  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-black ${className}`}>
        <span className="px-2 text-center text-white/50 text-xs">Camera unavailable</span>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      autoPlay
      muted
      playsInline
      className={className}
      style={{ objectFit, opacity }}
    />
  );
}

export function CameraVideo({
  deviceId,
  deviceLabel,
  objectFit = "cover",
  opacity = 1,
  className = "h-full w-full",
}: {
  deviceId: string;
  deviceLabel?: string;
  objectFit?: "cover" | "contain";
  opacity?: number;
  className?: string;
}) {
  const cameraName = resolveCameraLabel(deviceId, deviceLabel);
  const [useWebkit, setUseWebkit] = useState(() => !cameraName);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);

  useEffect(() => {
    const resolved = resolveCameraLabel(deviceId, deviceLabel);
    if (!resolved) {
      setUseWebkit(true);
      return;
    }
    setUseWebkit(false);
    setFrameUrl(null);
    return subscribeNativeCamera(
      resolved,
      (url) => setFrameUrl(url),
      () => setUseWebkit(true),
    );
  }, [deviceId, deviceLabel]);

  if (useWebkit) {
    return (
      <WebkitFallbackCamera
        deviceId={deviceId}
        objectFit={objectFit}
        opacity={opacity}
        className={className}
      />
    );
  }

  if (!frameUrl) {
    return (
      <div className={`flex items-center justify-center bg-black ${className}`}>
        <span className="px-2 text-center text-white/50 text-xs">Starting camera…</span>
      </div>
    );
  }

  return (
    <img
      src={frameUrl}
      className={className}
      style={{ objectFit, opacity }}
      alt=""
      draggable={false}
    />
  );
}
