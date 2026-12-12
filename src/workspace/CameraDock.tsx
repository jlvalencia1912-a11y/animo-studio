// CAMERAS dock — live preview thumbnails of every camera the OS exposes,
// docked under the presentations library. Clicking a thumbnail applies that
// camera to the selected slide as a media element (full-bleed on first use;
// the operator can then drag/resize it into picture-in-picture on the canvas
// like any other element). If the slide is live, the change is applied to
// the output immediately — one click from preview to audience.
import { useCallback, useEffect, useState } from "react";
import { Camera, Eye, EyeOff, RefreshCw, Settings2 } from "lucide-react";
import { CameraVideo } from "../timer/components/Canvas/CameraVideo";
import { useEngineStore } from "../engine/store";
import {
  listCameras,
  listAllCameras,
  setCameraHidden,
  getHiddenCameraIds,
  type CamDevice,
} from "../workspace/cameraStream";

export function CameraDock() {
  const [cams, setCams] = useState<CamDevice[]>([]);
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem("animo-cameras-open") === "true";
    } catch {
      return false;
    }
  });

  const [manage, setManage] = useState(false);
  const [allCams, setAllCams] = useState<CamDevice[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

  const refreshCams = useCallback(async () => {
    const found = await listCameras();
    setCams(found);
    const all = await listAllCameras();
    setAllCams(all);
    setHiddenIds(getHiddenCameraIds());
  }, []);

  const toggleHidden = useCallback(
    (cam: CamDevice) => {
      const hidden = !hiddenIds.has(cam.deviceId);
      setCameraHidden(cam.deviceId, hidden);
      refreshCams();
    },
    [hiddenIds, refreshCams],
  );

  useEffect(() => {
    refreshCams();
    const onChange = () => refreshCams();
    navigator.mediaDevices?.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", onChange);
  }, [refreshCams]);

  const applyCamera = (cam: CamDevice) => {
    const st = useEngineStore.getState();
    const pres = st.presentations.find((p) => p.id === st.activePresentationId);
    if (!pres) return;
    const slide =
      pres.slides.find((s) => s.id === st.selectedSlideId) ?? pres.slides[0];
    if (!slide) return;
    st.mutateSlide(pres.id, slide.id, (cur) => {
      const alreadyCamera = cur.media.fileType === "camera";
      return {
        media: {
          ...cur.media,
          enabled: true,
          visible: true,
          fileType: "camera" as const,
          deviceId: cam.deviceId,
          deviceLabel: cam.label,
          path: undefined,
          file: undefined,
          // First application goes full-bleed — the operator shrinks it into
          // PIP on the canvas if wanted. Re-clicking preserves geometry.
          ...(alreadyCamera
            ? {}
            : {
                position: { x: 0.5, y: 0.5 },
                size: { width: 1, height: 1 },
                borderRadius: 0,
              }),
        },
      };
    });
    // Live slide? One click straight to the audience.
    if (
      st.live.isLive &&
      st.live.slide?.id === slide.id
    ) {
      st.liveApply();
    }
  };

  const activeDeviceId = useEngineStore((s) => {
    const pres = s.presentations.find((p) => p.id === s.activePresentationId);
    const slide =
      pres?.slides.find((x) => x.id === s.selectedSlideId) ?? pres?.slides[0];
    return slide?.media.fileType === "camera" ? slide.media.deviceId : undefined;
  });

  if (!cams.length && !open) return null;

  return (
    <div className="shrink-0 border-t border-border">
      <button
        onClick={() =>
          setOpen((v) => {
            const next = !v;
            try {
              localStorage.setItem("animo-cameras-open", String(next));
            } catch {
              // ignore
            }
            return next;
          })
        }
        className="flex w-full items-center gap-2 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
      >
        <Camera className="h-3.5 w-3.5" />
        Cameras{cams.length ? ` (${cams.length})` : ""}
        <span className="flex-1" />
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => {
              if (!v) {
                try { localStorage.setItem("animo-cameras-open", "true"); } catch { /* ignore */ }
              }
              return true;
            });
            setManage((m) => !m);
          }}
          onKeyDown={(e) => e.key === "Enter" && setManage((m) => !m)}
          className={`rounded p-0.5 hover:bg-border ${manage ? "text-accent" : ""}`}
          title="Manage devices — choose which cameras appear"
        >
          <Settings2 className="h-3 w-3" />
        </span>
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            refreshCams();
          }}
          onKeyDown={(e) => e.key === "Enter" && refreshCams()}
          className="rounded p-0.5 hover:bg-border"
          title="Refresh camera list"
        >
          <RefreshCw className="h-3 w-3" />
        </span>
      </button>
      {open && manage && (
        <div className="mx-3 mb-2 rounded-lg border border-border bg-surface-elevated p-2">
          <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
            All video devices — click to show/hide
          </div>
          <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
            {allCams.length === 0 && (
              <span className="py-1 text-[10px] text-muted-foreground">No video devices detected</span>
            )}
            {allCams.map((cam) => {
              const hidden = hiddenIds.has(cam.deviceId);
              return (
                <button
                  key={cam.deviceId}
                  onClick={() => toggleHidden(cam)}
                  className={`flex items-center gap-2 rounded-md px-2 py-1 text-left text-[10px] transition ${
                    hidden
                      ? "text-muted-foreground/60 hover:bg-border/60"
                      : "text-foreground hover:bg-border"
                  }`}
                >
                  {hidden ? <EyeOff className="h-3 w-3 shrink-0" /> : <Eye className="h-3 w-3 shrink-0 text-accent" />}
                  <span className={`flex-1 truncate ${hidden ? "line-through" : ""}`}>{cam.label}</span>
                  <span className="text-[8px] uppercase tracking-wider text-muted-foreground">
                    {hidden ? "hidden" : "shown"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {open && (
        <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto px-3 pb-3">
          {cams.length === 0 && (
            <div className="col-span-2 py-2 text-center text-[10px] text-muted-foreground">
              No cameras — connect one and hit refresh
            </div>
          )}
          {cams.map((cam) => {
            const active = activeDeviceId === cam.deviceId;
            return (
              <button
                key={cam.deviceId}
                onClick={() => applyCamera(cam)}
                title={`Apply "${cam.label}" to the selected slide${active ? " (active)" : ""}`}
                className={`group relative overflow-hidden rounded-lg border bg-black text-left transition ${
                  active ? "border-accent ring-1 ring-accent" : "border-border hover:border-accent/60"
                }`}
              >
                <div className="aspect-video w-full">
                  <CameraVideo deviceId={cam.deviceId} deviceLabel={cam.label} objectFit="cover" />
                </div>
                <div className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1.5 py-0.5 text-[9px] text-white/90">
                  {cam.label}
                </div>
                {active && (
                  <div className="absolute right-1 top-1 rounded bg-accent px-1 py-0.5 text-[8px] font-bold text-accent-foreground">
                    ON SLIDE
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
