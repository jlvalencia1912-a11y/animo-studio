// Shared live camera video element. Acquires the stream once per deviceId
// and holds it across unrelated re-renders — only a deviceId change or
// unmount releases it. Shows a clear fallback when the device is gone
// rather than freezing on the last frame.
import { useEffect, useRef, useState } from "react";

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

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setFailed(false);
    navigator.mediaDevices
      .getUserMedia({ video: { deviceId: { exact: deviceId } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
        s.getVideoTracks()[0]?.addEventListener("ended", () => setFailed(true));
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);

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
