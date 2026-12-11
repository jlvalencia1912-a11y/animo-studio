// Shared live camera video element — THE single camera-rendering component
// for the whole app. Every window feeds from the camera hub: the main
// window shares one direct stream per device; output windows render frames
// the hub forwards. So no matter how many slides, previews, PIPs and
// outputs show the same camera at once, the device is opened exactly once.
import { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { acquireCamera, releaseCamera } from "../../../workspace/cameraStream";
import { requestCameraFrames, releaseCameraFrames, onCameraFrames } from "../../../workspace/cameraHub";

function RemoteCameraVideo({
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
    // Heartbeat acquire: a one-shot request can race the hub's startup (or
    // land while the hub is mid-teardown) and be lost forever. Re-asking
    // every couple of seconds is idempotent and cheap, and makes the pipe
    // self-healing no matter which window appears first.
    requestCameraFrames(deviceId, consumer);
    const beat = setInterval(() => requestCameraFrames(deviceId, consumer), 2500);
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
        <span className="px-2 text-center text-white/50" style={{ fontSize: "1.2em" }}>
          Connecting to camera…
        </span>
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

export function CameraVideo({
  deviceId,
  objectFit = "cover",
  opacity = 1,
  className = "h-full w-full",
}: {
  deviceId: string;
  objectFit?: "cover" | "contain";
  opacity?: number;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [useRemote, setUseRemote] = useState(false);

  const isMain = getCurrentWindow().label === "main";

  useEffect(() => {
    // Output windows NEVER open the device: wireless/continuity cameras
    // can't serve concurrent streams, and even USB devices degrade when
    // shared — single acquisition is the only correct design. The hub's
    // forwarded frames are their one and only source.
    if (!isMain) {
      setUseRemote(true);
      return;
    }
    if (useRemote) return;
    let cancelled = false;
    setFailed(false);
    // Main window: share the hub's own stream directly — zero extra cost.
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
        s.getVideoTracks()[0]?.addEventListener("ended", () => setFailed(true));
      })
      .catch(() => setUseRemote(true));
    return () => {
      cancelled = true;
      releaseCamera(deviceId);
    };
  }, [deviceId, useRemote, isMain]);

  if (useRemote) {
    return (
      <RemoteCameraVideo deviceId={deviceId} objectFit={objectFit} opacity={opacity} className={className} />
    );
  }

  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-black ${className}`}>
        <span className="px-2 text-center text-white/50" style={{ fontSize: "1.2em" }}>
          Camera unavailable
        </span>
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
