// Layer 2 of the output composition: the locked overlay source (video file,
// image, or live camera) that sits UNDER the lyrics and OVER the deck. The
// element identity is stable across broadcast payloads — keyed by source in
// the parent — so videos and camera feeds never restart when lyrics step or
// slides change underneath.
import { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";

export interface OverlaySource {
  kind: "video" | "image" | "camera";
  value: string;
  label: string;
  muted?: boolean;
}

function CameraFeed({ deviceId }: { deviceId: string }) {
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
        // A disconnected camera kills its tracks — surface that instead of
        // freezing on the last frame.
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
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        <div className="text-center text-white/60" style={{ fontSize: "2vw" }}>
          Camera unavailable — check the connection or pick another source
        </div>
      </div>
    );
  }
  return (
    <video
      ref={videoRef}
      autoPlay
      muted
      playsInline
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

export function OverlaySourceLayer({ source }: { source: OverlaySource }) {
  if (source.kind === "camera") {
    return <CameraFeed deviceId={source.value} />;
  }
  if (source.kind === "video") {
    return (
      <video
        autoPlay
        loop
        muted={source.muted ?? true}
        playsInline
        className="absolute inset-0 h-full w-full object-cover"
        src={convertFileSrc(source.value)}
      />
    );
  }
  return (
    <img
      className="absolute inset-0 h-full w-full object-cover"
      src={convertFileSrc(source.value)}
      alt=""
    />
  );
}
