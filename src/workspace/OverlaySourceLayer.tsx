// Layer 2 of the output composition: the locked overlay source (video file,
// image, or live camera) that sits UNDER the lyrics and OVER the deck. The
// element identity is stable across broadcast payloads — keyed by source in
// the parent — so videos and camera feeds never restart when lyrics step or
// slides change underneath.
import { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { CameraVideo } from "../timer/components/Canvas/CameraVideo";

export interface OverlaySource {
  kind: "video" | "image" | "camera";
  value: string;
  label: string;
  muted?: boolean;
}

export function OverlaySourceLayer({ source }: { source: OverlaySource }) {
  if (source.kind === "camera") {
    return (
      <CameraVideo
        deviceId={source.value}
        deviceLabel={source.label}
        objectFit="cover"
        className="absolute inset-0 h-full w-full"
      />
    );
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
