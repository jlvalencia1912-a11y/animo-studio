// Shared live camera video element — THE single camera-rendering component
// for the whole app. Every window feeds from the camera hub: the main
// window shares one direct stream per device; output windows render frames
// the hub forwards. So no matter how many slides, previews, PIPs and
// outputs show the same camera at once, the device is opened exactly once.
import { useEffect, useRef, useState } from "react";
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
  useEffect(() => {
    setFrame(null);
    requestCameraFrames(deviceId);
    let unlisten: (() => void) | undefined;
    onCameraFrames((id, data) => {
      if (id === deviceId) setFrame(data);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      releaseCameraFrames(deviceId);
      unlisten?.();
    };
  }, [deviceId]);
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

  useEffect(() => {
    if (useRemote) return;
    let cancelled = false;
    setFailed(false);
    // Direct acquisition first — macOS happily opens one camera in several
    // windows at once, and direct video is full-frame-rate with zero encode
    // cost. Only when the OS refuses (some cameras/windows combinations are
    // single-consumer) do we fall back to the hub's forwarded frames.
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
  }, [deviceId, useRemote]);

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
