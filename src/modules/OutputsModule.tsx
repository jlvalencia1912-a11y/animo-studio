// MULTI-OUTPUT — the output management center. One card per destination
// (audience, zoom, stage, operator), each with a live WYSIWYG preview of
// exactly what that destination is receiving, plus the zoom output's
// independent composition controls: mirror/independent mode, its own
// source selection, and its own lower-third visibility.
import { useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  MonitorPlay, Video, Image as ImageIcon, Camera, RefreshCw, X, ChevronDown,
  ExternalLink, Copy, SlidersHorizontal, Eye, EyeOff,
} from "lucide-react";
import { useEngineStore } from "../engine/store";
import { buildPayload } from "../workspace/useLiveBroadcast";
import { OutputComposition } from "../workspace/OutputComposition";
import { openAudienceWindow, openStageWindow, openZoomWindow, closeZoomWindow, isZoomWindowOpen } from "../workspace/outputWindow";
import type { LivePayload } from "../workspace/liveSync";

const PREVIEW_W = 960;
const PREVIEW_H = 540;

/** Scaled-down live preview of a composition — renders the REAL output
 *  layers, so what you see in the card is what the destination shows. */
function ZoomLivePreview({ payload, now, pip }: { payload: LivePayload | null; now: number; pip: import("../workspace/ZoomPipLayer").ZoomPip | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const update = () => {
      if (boxRef.current) setScale(boxRef.current.clientWidth / PREVIEW_W);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return (
    <div ref={boxRef} className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: PREVIEW_W, height: PREVIEW_H, transform: `scale(${scale})` }}
      >
        <OutputComposition payload={payload} stageW={PREVIEW_W} stageH={PREVIEW_H} now={now} pip={pip} />
      </div>
    </div>
  );
}

function LivePreview({ payload, now }: { payload: LivePayload | null; now: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const update = () => {
      if (boxRef.current) setScale(boxRef.current.clientWidth / PREVIEW_W);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return (
    <div ref={boxRef} className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: PREVIEW_W, height: PREVIEW_H, transform: `scale(${scale})` }}
      >
        <OutputComposition payload={payload} stageW={PREVIEW_W} stageH={PREVIEW_H} now={now} />
      </div>
    </div>
  );
}

interface CamDevice { deviceId: string; label: string }

function useCameras() {
  const [cams, setCams] = useState<CamDevice[]>([]);
  useEffect(() => {
    const refresh = async () => {
      try {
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
    refresh();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
  }, []);
  return cams;
}


/** Interactive PIP position editor — sits exactly over the zoom preview,
 *  so dragging the box here IS dragging it on the output. Fractional
 *  coordinates mean the scaled preview and the real window never disagree. */
function PipEditor({
  pip,
  onChange,
}: {
  pip: { x: number; y: number; w: number };
  onChange: (x: number, y: number, w: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "resize"; startX: number; startY: number; x: number; y: number; w: number } | null>(null);

  const begin = (e: React.PointerEvent, mode: "move" | "resize") => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = { mode, startX: e.clientX, startY: e.clientY, x: pip.x, y: pip.y, w: pip.w };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = ref.current;
    if (!d || !box) return;
    const cw = box.clientWidth;
    const ch = box.clientHeight;
    if (d.mode === "move") {
      const h = (d.w * cw * 9) / 16 / ch; // height fraction at current width
      const nx = d.x + (e.clientX - d.startX) / cw;
      const ny = d.y + (e.clientY - d.startY) / ch;
      onChange(Math.min(1 - d.w, Math.max(0, nx)), Math.min(1 - h, Math.max(0, ny)), d.w);
    } else {
      const nw = Math.min(0.6, Math.max(0.08, d.w + (e.clientX - d.startX) / cw));
      // clamp so the box never grows past the stage edge
      const wClamped = Math.min(nw, 1 - d.x);
      const hFrac = (wClamped * cw * 9) / 16 / ch;
      onChange(d.x, Math.min(d.y, 1 - hFrac), wClamped);
    }
  };
  const end = () => {
    drag.current = null;
  };

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-10">
      <div
        className="pointer-events-auto absolute cursor-move rounded-lg ring-2 ring-accent"
        style={{
          left: `${pip.x * 100}%`,
          top: `${pip.y * 100}%`,
          width: `${pip.w * 100}%`,
          aspectRatio: "16 / 9",
        }}
        onPointerDown={(e) => begin(e, "move")}
        onPointerMove={move}
        onPointerUp={end}
      >
        <div
          className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-accent bg-background"
          onPointerDown={(e) => begin(e, "resize")}
          onPointerMove={move}
          onPointerUp={end}
        />
      </div>
    </div>
  );
}

function LiveDot({ active, label }: { active: boolean; label: string }) {
  return (
    <span className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
      active ? "bg-red-500/15 text-red-400" : "bg-surface text-muted-foreground"
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-red-500 animate-pulse" : "bg-muted-foreground/40"}`} />
      {label}
    </span>
  );
}

export function OutputsModule() {
  const live = useEngineStore((s) => s.live);
  const zoom = useEngineStore((s) => s.zoom);
  const customDesigns = useEngineStore((s) => s.customDesigns);
  const setZoomMode = useEngineStore((s) => s.setZoomMode);
  const setZoomSource = useEngineStore((s) => s.setZoomSource);
  const setZoomShowLyrics = useEngineStore((s) => s.setZoomShowLyrics);
  const setZoomPip = useEngineStore((s) => s.setZoomPip);
  const [now, setNow] = useState(() => Date.now());
  const [zoomOpen, setZoomOpen] = useState(false);
  const [camMenuOpen, setCamMenuOpen] = useState(false);
  const [pipCamMenuOpen, setPipCamMenuOpen] = useState(false);
  const cams = useCameras();

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const check = () => isZoomWindowOpen().then(setZoomOpen).catch(() => {});
    check();
    const t = setInterval(check, 2000);
    return () => clearInterval(t);
  }, []);

  // The exact payload the windows receive — previews are WYSIWYG by construction.
  const audiencePayload = useMemo(() => buildPayload(), [live, zoom, customDesigns]);
  const zoomPayload = useMemo(() => {
    if (!audiencePayload) return null;
    if (zoom.mode !== "independent") return audiencePayload;
    return {
      ...audiencePayload,
      source: zoom.source ? { ...zoom.source } : null,
      lyricsHidden: !zoom.showLyrics,
    };
  }, [audiencePayload, zoom]);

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
    setZoomSource({ kind, value: picked, label, muted: kind === "video" ? true : undefined });
  };

  const btn =
    "flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition hover:bg-surface hover:text-foreground";
  const card = "flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-surface/40 p-3";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3">
        <h1 className="text-sm font-semibold text-foreground">Multi-Output</h1>
        <span className="text-[11px] text-muted-foreground">
          What every destination is receiving — controlled independently.
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4 p-4 max-lg:grid-cols-1">
        {/* ============ AUDIENCE ============ */}
        <section className={card}>
          <div className="flex items-center gap-2">
            <MonitorPlay className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Audience Display</span>
            <div className="flex-1" />
            <LiveDot active={!!live.isLive} label={live.isLive ? "Live" : "Idle"} />
            <button onClick={() => openAudienceWindow()} className={btn} title="Open the audience output window">
              <ExternalLink className="h-3.5 w-3.5" /> Output
            </button>
          </div>
          <LivePreview payload={audiencePayload} now={now} />
          <p className="text-[10px] text-muted-foreground">
            Driven from Present — slides, scripture, locked sources and the lower third.
          </p>
        </section>

        {/* ============ ZOOM ============ */}
        <section className={`${card} border-accent/40`}>
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-accent" />
            <span className="text-xs font-semibold text-foreground">Zoom Output</span>
            <div className="flex-1" />
            <LiveDot active={zoomOpen} label={zoomOpen ? "Outputting" : "Stopped"} />
            {zoomOpen ? (
              <button onClick={() => closeZoomWindow().then(() => setZoomOpen(false))} className={btn}>
                <X className="h-3.5 w-3.5" /> Stop
              </button>
            ) : (
              <button
                onClick={() => openZoomWindow().then(() => setZoomOpen(true))}
                className="flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-medium text-accent-foreground transition hover:opacity-90"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Start output
              </button>
            )}
          </div>
          <div className="relative">
            <ZoomLivePreview payload={zoomPayload} now={now} pip={zoom.pip} />
            {zoom.pip && (
              <PipEditor
                pip={zoom.pip}
                onChange={(x, y, w) => setZoomPip({ ...zoom.pip!, x, y, w })}
              />
            )}
          </div>

          {/* mode selector */}
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-border">
              <button
                onClick={() => setZoomMode("mirror")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium transition ${
                  zoom.mode === "mirror" ? "bg-accent/15 text-accent" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Copy className="h-3.5 w-3.5" /> Mirror audience
              </button>
              <button
                onClick={() => setZoomMode("independent")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium transition ${
                  zoom.mode === "independent" ? "bg-accent/15 text-accent" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> Independent
              </button>
            </div>
            {/* lyrics visibility on zoom */}
            <button
              onClick={() => setZoomShowLyrics(!zoom.showLyrics)}
              className={`${btn} ${zoom.showLyrics ? "text-accent border-accent/40" : ""}`}
              title="Whether the lower third appears on the Zoom output"
            >
              {zoom.showLyrics ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Lyrics {zoom.showLyrics ? "on" : "off"}
            </button>
          </div>


          {/* picture-in-picture picker — available in both modes */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">PIP</span>
            {zoom.pip ? (
              <>
                <span className="flex items-center gap-1.5 rounded-lg bg-surface px-2 py-1 text-[11px] text-foreground">
                  {zoom.pip.label}
                  <button onClick={() => setZoomPip(null)} className="rounded p-0.5 hover:bg-surface-hover" title="Remove PIP">
                    <X className="h-3 w-3" />
                  </button>
                </span>
                <span className="text-[10px] text-muted-foreground">drag the box on the preview to move / resize</span>
              </>
            ) : (
              <span className="text-[10px] text-muted-foreground">Off</span>
            )}
            <button
              onClick={() => setZoomPip({ kind: "deck", value: "", label: "Current slide", x: 0.66, y: 0.6, w: 0.3 })}
              className={btn}
              title="The live slide in miniature — camera big + slides in the corner, or inverse"
            >
              <MonitorPlay className="h-3.5 w-3.5" /> Slide
            </button>
            <button
              onClick={async () => {
                const picked = await open({ multiple: false, filters: [{ name: "Videos", extensions: ["mp4", "mov", "m4v", "webm", "mkv"] }] });
                if (picked && typeof picked === "string")
                  setZoomPip({ kind: "video", value: picked, label: picked.split(/[\\/]/).pop() ?? picked, x: 0.66, y: 0.6, w: 0.3 });
              }}
              className={btn}
            >
              <Video className="h-3.5 w-3.5" /> Video…
            </button>
            <button
              onClick={async () => {
                const picked = await open({ multiple: false, filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
                if (picked && typeof picked === "string")
                  setZoomPip({ kind: "image", value: picked, label: picked.split(/[\\/]/).pop() ?? picked, x: 0.66, y: 0.6, w: 0.3 });
              }}
              className={btn}
            >
              <ImageIcon className="h-3.5 w-3.5" /> Image…
            </button>
            <div className="relative">
              <button onClick={() => setPipCamMenuOpen((v) => !v)} className={btn}>
                <Camera className="h-3.5 w-3.5" /> Camera <ChevronDown className="h-3 w-3" />
              </button>
              {pipCamMenuOpen && (
                <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-lg border border-border bg-popover p-1 shadow-xl">
                  {cams.length === 0 && (
                    <div className="px-2 py-1.5 text-[11px] text-muted-foreground">No cameras found</div>
                  )}
                  {cams.map((c) => (
                    <button
                      key={c.deviceId}
                      onClick={() => {
                        setZoomPip({ kind: "camera", value: c.deviceId, label: c.label, x: 0.66, y: 0.6, w: 0.3 });
                        setPipCamMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] text-foreground hover:bg-surface-hover"
                    >
                      <Camera className="h-3.5 w-3.5 text-muted-foreground" /> {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* independent source picker */}
          {zoom.mode === "independent" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Source</span>
              {zoom.source ? (
                <span className="flex items-center gap-1.5 rounded-lg bg-surface px-2 py-1 text-[11px] text-foreground">
                  {zoom.source.label}
                  <button onClick={() => setZoomSource(null)} className="rounded p-0.5 hover:bg-surface-hover" title="Back to following the deck">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : (
                <span className="text-[10px] text-muted-foreground">Following deck</span>
              )}
              <button onClick={() => pickFile("video")} className={btn}><Video className="h-3.5 w-3.5" /> Video…</button>
              <button onClick={() => pickFile("image")} className={btn}><ImageIcon className="h-3.5 w-3.5" /> Image…</button>
              <div className="relative">
                <button onClick={() => setCamMenuOpen((v) => !v)} className={btn}>
                  <Camera className="h-3.5 w-3.5" /> Camera <ChevronDown className="h-3 w-3" />
                </button>
                {camMenuOpen && (
                  <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-lg border border-border bg-popover p-1 shadow-xl">
                    {cams.length === 0 && (
                      <div className="px-2 py-1.5 text-[11px] text-muted-foreground">No cameras found</div>
                    )}
                    {cams.map((c) => (
                      <button
                        key={c.deviceId}
                        onClick={() => {
                          setZoomSource({ kind: "camera", value: c.deviceId, label: c.label });
                          setCamMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] text-foreground hover:bg-surface-hover"
                      >
                        <Camera className="h-3.5 w-3.5 text-muted-foreground" /> {c.label}
                      </button>
                    ))}
                    <button
                      onClick={() => setCamMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] text-muted-foreground hover:bg-surface-hover"
                    >
                      <RefreshCw className="h-3 w-3" /> Close
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
          <p className="text-[10px] text-muted-foreground">
            {zoomOpen
              ? "In Zoom, share the “Animo Studio – Zoom Output” window once — it stays correct as you change sources."
              : "Start the output, then in Zoom share the window titled “Animo Studio – Zoom Output”. Virtual camera support is in development."}
          </p>
        </section>

        {/* ============ STAGE ============ */}
        <section className={card}>
          <div className="flex items-center gap-2">
            <MonitorPlay className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Stage Display</span>
            <div className="flex-1" />
            <LiveDot active={!!live.isLive} label={live.isLive ? "Live" : "Idle"} />
            <button onClick={() => openStageWindow()} className={btn}>
              <ExternalLink className="h-3.5 w-3.5" /> Output
            </button>
          </div>
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black/60 p-3">
            <div className="flex h-full flex-col justify-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Next line preview stays here — never on Zoom unless enabled</span>
              <span className="truncate text-sm text-foreground">
                {audiencePayload?.slide?.name ?? audiencePayload?.presentationName ?? "Nothing live"}
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                Next: {audiencePayload?.nextSlide?.name ?? "—"}
              </span>
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Operator/next-line information for the platform — the congregation never sees this.
          </p>
        </section>

        {/* ============ OPERATOR ============ */}
        <section className={card}>
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Operator Preview</span>
            <div className="flex-1" />
            <LiveDot active label="This screen" />
          </div>
          <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-border bg-black/60 p-4 text-center">
            <span className="text-xs text-foreground">You're looking at it — the operator monitor.</span>
            <span className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
              The audience and Zoom previews above are exact miniature renders of what those
              destinations receive, updated live as you work.
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Lyrics currently live: {live.lyrics && live.lyrics.index < live.lyrics.lines.length ? `"${live.lyrics.title}" line ${live.lyrics.index + 1}` : "none"}
            {live.lyricsHidden ? " (hidden on audience)" : ""}
          </p>
        </section>
      </div>
    </div>
  );
}
