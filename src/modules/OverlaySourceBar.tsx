// OVERLAY SOURCE — the operator picks what sits under the lyrics instead of
// the deck: a video file, an image, or a live camera. Nothing selected =
// FOLLOW PRESENT (the deck is the underneath). The lock survives deck
// navigation and lyric stepping; Remove returns to FOLLOW PRESENT instantly.
import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Video, Image as ImageIcon, Camera, RefreshCw, X, ChevronDown } from "lucide-react";
import { useEngineStore } from "../engine/store";

interface CamDevice {
  deviceId: string;
  label: string;
}

function CameraPreview({ deviceId }: { deviceId: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { deviceId: { exact: deviceId } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (ref.current) {
          ref.current.srcObject = s;
          ref.current.play().catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [deviceId]);
  return <video ref={ref} muted playsInline className="h-full w-full object-cover" />;
}

export function OverlaySourceBar() {
  const source = useEngineStore((s) => s.live.source);
  const setOverlaySource = useEngineStore((s) => s.setOverlaySource);
  const [cams, setCams] = useState<CamDevice[]>([]);
  const [camMenuOpen, setCamMenuOpen] = useState(false);

  const refreshCams = async () => {
    try {
      // Labels stay empty until permission is granted — a quick one-shot
      // stream unlocks them, then the real acquisition happens in the output.
      const probe = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }).catch(() => null);
      probe?.getTracks().forEach((t) => t.stop());
      const devices = await navigator.mediaDevices.enumerateDevices();
      setCams(
        devices
          .filter((d) => d.kind === "videoinput")
          .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` })),
      );
    } catch {
      setCams([]);
    }
  };

  useEffect(() => {
    refreshCams();
    const onChange = () => refreshCams();
    navigator.mediaDevices?.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", onChange);
  }, []);

  const pickFile = async (kind: "video" | "image") => {
    const picked = await open({
      multiple: false,
      filters: [
        kind === "video"
          ? { name: "Videos", extensions: ["mp4", "mov", "m4v", "webm", "mkv"] }
          : { name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] },
      ],
    });
    if (!picked || typeof picked !== "string") return;
    const label = picked.split(/[\\/]/).pop() ?? picked;
    setOverlaySource({ kind, value: picked, label, muted: kind === "video" ? true : undefined });
  };

  const btnCls =
    "flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition hover:bg-surface hover:text-foreground";

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface/50 px-4 py-2">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Overlay source
      </span>
      {/* status / preview */}
      <div className="flex items-center gap-2">
        {source ? (
          <>
            <div className="h-9 w-16 overflow-hidden rounded border border-border bg-black">
              {source.kind === "camera" ? (
                <CameraPreview deviceId={source.value} />
              ) : source.kind === "video" ? (
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                  src={convertFileSrc(source.value)}
                />
              ) : (
                <img className="h-full w-full object-cover" src={convertFileSrc(source.value)} alt="" />
              )}
            </div>
            <span className="max-w-40 truncate text-[11px] text-foreground" title={source.label}>
              {source.label}
            </span>
            {source.kind === "video" && (
              <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={!(source.muted ?? true)}
                  onChange={(e) =>
                    setOverlaySource({ ...source, muted: !e.target.checked })
                  }
                  className="h-3 w-3"
                />
                audio
              </label>
            )}
            <button
              onClick={() => setOverlaySource(null)}
              title="Remove source — back to FOLLOW PRESENT (the deck shows under lyrics)"
              className="flex items-center gap-1 rounded-lg border border-danger/40 px-2 py-1.5 text-[11px] font-medium text-danger transition hover:bg-danger/10"
            >
              <X className="h-3 w-3" />
              Remove
            </button>
          </>
        ) : (
          <span className="text-[11px] italic text-muted-foreground">
            Follow Present — deck shows under lyrics
          </span>
        )}
      </div>
      <div className="flex-1" />
      {/* pickers */}
      <button onClick={() => pickFile("video")} className={btnCls} title="Lock a video file under the lyrics">
        <Video className="h-3.5 w-3.5" />
        Video…
      </button>
      <button onClick={() => pickFile("image")} className={btnCls} title="Lock an image under the lyrics">
        <ImageIcon className="h-3.5 w-3.5" />
        Image…
      </button>
      <div className="relative">
        <button
          onClick={() => {
            setCamMenuOpen((v) => !v);
            if (!camMenuOpen) refreshCams();
          }}
          className={btnCls}
          title="Lock a live camera under the lyrics"
        >
          <Camera className="h-3.5 w-3.5" />
          Camera
          <ChevronDown className="h-3 w-3" />
        </button>
        {camMenuOpen && (
          <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-lg border border-border bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-2 py-1.5">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">Cameras</span>
              <button onClick={refreshCams} className="rounded p-1 text-muted-foreground hover:bg-border" title="Refresh camera list">
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
            {cams.length === 0 && (
              <div className="px-3 py-2 text-[11px] text-muted-foreground">
                No cameras found — check permissions/connection
              </div>
            )}
            {cams.map((cam) => (
              <button
                key={cam.deviceId}
                onClick={() => {
                  setOverlaySource({ kind: "camera", value: cam.deviceId, label: cam.label });
                  setCamMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] text-foreground hover:bg-border/50"
              >
                <Camera className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{cam.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
