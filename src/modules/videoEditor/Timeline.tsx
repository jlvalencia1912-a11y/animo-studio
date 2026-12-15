// VIDEO EDITOR MODULE — multi-track timeline workspace. Filmstrip video
// track with large thumbnails, audio waveform track, text and image tracks,
// central playhead synced to the preview, click-to-seek ruler, zoom,
// drag-to-move/trim, context menu with split/duplicate/delete.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown, ChevronRight, Copy, Eye, EyeOff, Film, Image as ImageIcon,
  Scissors, Trash2, Type, Volume2, VolumeX, ZoomIn, ZoomOut,
} from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useEditorStore } from "./editorStore";
import { veThumbnail, veWaveform } from "./ffmpegApi";
import type { VEClip, VEImageClip, VEOverlayClip, VEProject, VETextClip } from "./types";
import { clipLen, clipStarts, fmtTime, timelineLen } from "./types";

const MIN_CLIP_LEN = 0.2;

/** Track color identity — shared with the media panel + inspector. */
const TRACK = {
  video: { rgb: "167 139 250", text: "text-violet-400", chip: "bg-gradient-to-br from-violet-500 to-purple-600" },
  audio: { rgb: "16 185 129", text: "text-emerald-400", chip: "bg-gradient-to-br from-emerald-500 to-green-600" },
  text: { rgb: "245 158 11", text: "text-amber-400", chip: "bg-gradient-to-br from-amber-500 to-orange-500" },
  image: { rgb: "14 165 233", text: "text-sky-400", chip: "bg-gradient-to-br from-sky-500 to-blue-600" },
  overlay: { rgb: "244 63 94", text: "text-rose-400", chip: "bg-gradient-to-br from-rose-500 to-pink-600" },
} as const;

// ---------------------------------------------------------------------------
// thumbnails
// ---------------------------------------------------------------------------

/** Filmstrip frames for one video clip — a few evenly spaced thumbnails. */
function ClipStrip({ clip }: { clip: VEClip }) {
  const [thumbs, setThumbs] = useState<(string | null)[]>([null]);
  useEffect(() => {
    let live = true;
    const len = clip.trimOut - clip.trimIn;
    const count = 4;
    const times = Array.from({ length: count }, (_, i) => clip.trimIn + (len * (i + 0.5)) / count);
    Promise.all(times.map((t) => veThumbnail(clip.sourcePath, t))).then((res) => {
      if (live) setThumbs(res);
    });
    return () => {
      live = false;
    };
  }, [clip.sourcePath, clip.trimIn, clip.trimOut]);
  return (
    <div className="flex h-full w-full">
      {thumbs.map((t, i) =>
        t ? (
          <img key={i} src={t} alt="" className="h-full min-w-0 flex-1 object-cover" draggable={false} />
        ) : (
          <div key={i} className="h-full min-w-0 flex-1 bg-white/5" />
        ),
      )}
    </div>
  );
}

/** Waveform of the source file, cropped to exactly the clip's trimmed region.
 *  The rendered image spans source 0..duration — we scale it so source seconds
 *  line up with the clip width, then shift it so trimIn sits at the left edge.
 *  Pure CSS: no extra ffmpeg renders per clip. */
function Waveform({ path, duration, trimIn, trimOut }: { path: string; duration: number; trimIn: number; trimOut: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    veWaveform(path, 1200, 96).then((u) => {
      if (live) setUrl(u);
    });
    return () => {
      live = false;
    };
  }, [path]);
  if (!url) return <div className="h-full w-full bg-accent/10" />;
  const len = Math.max(0.1, trimOut - trimIn);
  const wPct = Math.max(100, (duration / len) * 100);
  const leftPct = -(trimIn / len) * 100;
  return (
    <div className="relative h-full w-full overflow-hidden">
      <img
        src={url}
        alt=""
        className="absolute top-0 h-full max-w-none object-fill opacity-80"
        style={{ width: `${wPct}%`, left: `${leftPct}%` }}
        draggable={false}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// timeline
// ---------------------------------------------------------------------------

interface MenuState {
  x: number;
  y: number;
  kind: "video" | "audio" | "text" | "image" | "overlay";
  id: string;
}

export function Timeline({ project }: { project: VEProject }) {
  const select = useEditorStore((s) => s.select);
  const selected = useEditorStore((s) => s.selected);
  const seek = useEditorStore((s) => s.seek);

  const trimClip = useEditorStore((s) => s.trimClip);
  const removeClip = useEditorStore((s) => s.removeClip);
  const reorderClip = useEditorStore((s) => s.reorderClip);
  const splitClip = useEditorStore((s) => s.splitClip);
  const duplicateClip = useEditorStore((s) => s.duplicateClip);
  const updateAudioClip = useEditorStore((s) => s.updateAudioClip);
  const splitAudioClip = useEditorStore((s) => s.splitAudioClip);
  const removeAudioClip = useEditorStore((s) => s.removeAudioClip);
  const updateTextClip = useEditorStore((s) => s.updateTextClip);
  const removeTextClip = useEditorStore((s) => s.removeTextClip);
  const updateImageClip = useEditorStore((s) => s.updateImageClip);
  const removeImageClip = useEditorStore((s) => s.removeImageClip);
  const updateOverlayClip = useEditorStore((s) => s.updateOverlayClip);
  const removeOverlayClip = useEditorStore((s) => s.removeOverlayClip);
  const addOverlayClip = useEditorStore((s) => s.addOverlayClip);
  const addClips = useEditorStore((s) => s.addClips);
  const addAudioClip = useEditorStore((s) => s.addAudioClip);
  const addImageClip = useEditorStore((s) => s.addImageClip);

  const [pxPerSec, setPxPerSec] = useState(40);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dragging, setDragging] = useState<{ clipId: string; overIndex: number } | null>(null);
  const [trimDrag, setTrimDrag] = useState<{ clipId: string; edge: "in" | "out" } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const lastScrubSeek = useRef(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [hoverXY, setHoverXY] = useState<{ x: number; y: number } | null>(null);
  const [hoverThumb, setHoverThumb] = useState<string | null>(null);
  const thumbCache = useRef(new Map<string, string>());
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clips = project.clips;
  const total = Math.max(timelineLen(project), 1);
  const starts = useMemo(() => clipStarts(clips), [clips]);
  const stripWidth = Math.max(total * pxPerSec + 120, 400);

  // close context menu on any click elsewhere
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const zoom = (dir: 1 | -1) => setPxPerSec((v) => Math.max(8, Math.min(200, v * (dir > 0 ? 1.4 : 1 / 1.4))));

  // ---------- seek from ruler/track click ----------
  const seekAt = (e: React.PointerEvent) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft - 12; // 12 = track content padding
    const t = Math.max(0, Math.min(total, x / pxPerSec));
    seek(t);
  };

  // ---------- video edge trimming ----------
  const startTrim = (e: React.PointerEvent, clip: VEClip, edge: "in" | "out") => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const origIn = clip.trimIn;
    const origOut = clip.trimOut;
    const speed = clip.speed || 1;
    setTrimDrag({ clipId: clip.id, edge });
    const onMove = (ev: PointerEvent) => {
      const dtTimeline = (ev.clientX - startX) / pxPerSec;
      const dt = dtTimeline * speed; // source seconds
      if (edge === "in") {
        const next = Math.max(0, Math.min(origIn + dt, origOut - MIN_CLIP_LEN * speed));
        trimClip(clip.id, next, origOut);
      } else {
        const next = Math.min(clip.duration, Math.max(origOut + dt, origIn + MIN_CLIP_LEN * speed));
        trimClip(clip.id, origIn, next);
      }
    };
    const onUp = () => {
      setTrimDrag(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // ---------- generic horizontal drag for positioned clips (audio/text/image) ----------
  const startMove = (
    e: React.PointerEvent,
    cur: { startTime: number },
    apply: (startTime: number) => void,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const orig = cur.startTime;
    const onMove = (ev: PointerEvent) => {
      apply(Math.max(0, orig + (ev.clientX - startX) / pxPerSec));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  /** Left-edge trim for absolutely-positioned trimmable clips (audio, PiP):
   *  moves trimIn AND startTime together so the clip's content stays pinned
   *  in place on the timeline. */
  const startAbsTrimIn = (
    e: React.PointerEvent,
    a: { trimIn: number; trimOut: number; startTime: number },
    apply: (trimIn: number, startTime: number) => void,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const origIn = a.trimIn;
    const origStart = a.startTime;
    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / pxPerSec;
      // clamp: trimIn within source, startTime never negative, len >= 0.3
      let nextIn = Math.max(0, Math.min(origIn + dt, a.trimOut - 0.3));
      nextIn = Math.max(nextIn, origIn - origStart); // keep startTime >= 0
      apply(nextIn, origStart + (nextIn - origIn));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startResizeEnd = (
    e: React.PointerEvent,
    curLen: number,
    apply: (len: number) => void,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      apply(Math.max(0.3, curLen + (ev.clientX - startX) / pxPerSec));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // ---------- video reorder drag ----------
  const onStripDragOver = (e: React.DragEvent) => {
    if (!dragging) return;
    e.preventDefault();
  };
  const onStripDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const clipId = e.dataTransfer.getData("text/ve-clip");
    if (clipId && dragging && dragging.overIndex >= 0) {
      const fromIdx = clips.findIndex((c) => c.id === clipId);
      let to = dragging.overIndex;
      if (fromIdx >= 0 && to > fromIdx) to -= 1;
      reorderClip(clipId, to);
    }
    setDragging(null);
  };

  // ---------- drops from the media bin ----------
  const acceptBinDrop = async (e: React.DragEvent, track: "video" | "audio" | "image" | "overlay") => {
    const raw = e.dataTransfer.getData("text/ve-bin");
    if (!raw) return;
    e.preventDefault();
    try {
      const item = JSON.parse(raw) as { path: string; kind: string; duration: number; fileName: string };
      if (track === "video" && item.kind === "video") {
        const { veProbe } = await import("./ffmpegApi");
        const probe = await veProbe(item.path);
        if (probe.error || probe.duration <= 0) return;
        addClips([
          {
            sourcePath: item.path, fileName: item.fileName, duration: probe.duration,
            width: probe.width, height: probe.height, fps: probe.fps, hasAudio: probe.has_audio,
            trimIn: 0, trimOut: probe.duration, volume: 1, transition: 0, speed: 1,
            brightness: 0, contrast: 1, saturation: 1,
            fadeIn: 0, fadeOut: 0, fadeColor: "black", effects: [],
          },
        ]);
      } else if (track === "audio" && (item.kind === "audio" || item.kind === "video")) {
        const t = dropTime(e);
        // the bin item's duration is often still 0 (probing is async) — a
        // clip created with duration 0 collapses to zero length on resize.
        // always probe the real duration here.
        const { veProbe } = await import("./ffmpegApi");
        let dur = item.duration;
        if (!dur || dur <= 0) {
          const probe = await veProbe(item.path);
          dur = probe.error ? 0 : probe.duration;
        }
        if (dur <= 0) return;
        addAudioClip({
          sourcePath: item.path, fileName: item.fileName, duration: dur,
          startTime: t, trimIn: 0, trimOut: dur, volume: 1, fadeIn: 0, fadeOut: 0, muted: false,
        });
      } else if (track === "image" && item.kind === "image") {
        addImageClip({
          sourcePath: item.path, fileName: item.fileName, startTime: dropTime(e),
          duration: 4, widthFrac: 0.25, position: "center", fx: 0.5, fy: 0.5, hidden: false,
        });
      } else if (track === "overlay" && item.kind === "video") {
        const { veProbe } = await import("./ffmpegApi");
        let dur = item.duration;
        if (!dur || dur <= 0) {
          const probe = await veProbe(item.path);
          dur = probe.error ? 0 : probe.duration;
        }
        if (dur <= 0) return;
        addOverlayClip({
          sourcePath: item.path, fileName: item.fileName, duration: dur,
          startTime: dropTime(e), trimIn: 0, trimOut: dur,
          widthFrac: 0.3, fx: 0.78, fy: 0.22, hidden: false,
        });
      }
    } catch { /* malformed drop */ }
  };

  /** Hover scrubbing — which timeline position is the mouse over? */
  const updateHover = (e: React.PointerEvent) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft - 12;
    const t = Math.max(0, Math.min(total, x / pxPerSec));
    setHoverT(t);
    setHoverXY({ x: e.clientX, y: e.clientY });
    // frame preview — debounced, cached, only when a video clip exists there
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => {
      for (let i = 0; i < clips.length; i++) {
        const start = starts[i];
        const end = start + clipLen(clips[i]);
        if (t < end || i === clips.length - 1) {
          const c = clips[i];
          const srcTime = c.trimIn + Math.max(0, t - start) * (c.speed || 1);
          const key = `${c.sourcePath}|${srcTime.toFixed(1)}`;
          const cached = thumbCache.current.get(key);
          if (cached) {
            setHoverThumb(cached);
          } else {
            veThumbnail(c.sourcePath, srcTime).then((u) => {
              if (u) {
                thumbCache.current.set(key, u);
                if (thumbCache.current.size > 120) thumbCache.current.clear();
                setHoverThumb((cur) => (hoverTimer.current ? u : cur));
                setHoverThumb(u);
              }
            });
          }
          return;
        }
      }
      setHoverThumb(null);
    }, 60);
  };

  const dropTime = (e: React.DragEvent) => {
    const scroller = scrollRef.current;
    if (!scroller) return useEditorStore.getState().playhead;
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft - 12;
    return Math.max(0, x / pxPerSec);
  };

  const trackHead = (
    icon: React.ReactNode,
    label: string,
    key: keyof typeof TRACK,
    extra?: React.ReactNode,
  ) => {
    const t = TRACK[key];
    return (
      <div className="flex h-full w-28 shrink-0 flex-col justify-center gap-1 border-r border-border bg-surface px-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setCollapsed((c) => ({ ...c, [key]: !c[key] }))}
            className={`rounded p-0.5 transition ${t.text} hover:bg-black/5 dark:hover:bg-white/10`}
            title={collapsed[key] ? "Expand track" : "Collapse track"}
          >
            {collapsed[key] ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          <span className={`flex h-4 w-4 items-center justify-center rounded-md text-white shadow-sm ${t.chip}`}>
            {icon}
          </span>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${t.text}`}>{label}</span>
          {extra}
        </div>
      </div>
    );
  };

  const sel = (kind: MenuState["kind"], id: string) => selected?.kind === kind && selected.id === id;

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-border bg-surface">
      {/* timeline header: zoom + hints */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1.5">
        <span className="flex h-4 w-4 items-center justify-center rounded-md bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm">
          <Film className="h-2.5 w-2.5" />
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">timeline</span>
        <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums text-violet-400">{fmtTime(total)}</span>
        <span className="flex-1" />
        <span className="hidden text-[9px] text-muted-foreground/70 lg:block">
          click ruler to seek · right-click clip for split/duplicate · S splits at playhead
        </span>
        <div className="flex overflow-hidden rounded-lg border border-black/10 shadow-sm dark:border-white/10">
          <button onClick={() => zoom(-1)} className="bg-black/[0.04] px-2 py-1 text-muted-foreground transition hover:bg-black/10 hover:text-foreground active:scale-95 dark:bg-white/5 dark:hover:bg-white/10" title="Zoom out">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => zoom(1)} className="border-l border-black/10 bg-black/[0.04] px-2 py-1 text-muted-foreground transition hover:bg-black/10 hover:text-foreground active:scale-95 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10" title="Zoom in">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* fixed track headers */}
        <div className="flex w-28 shrink-0 flex-col border-r border-border bg-surface">
          <div className="h-6 shrink-0 border-b border-border" />
          {trackHead(<Film className="h-3 w-3" />, "Video", "video")}
          {!collapsed.video && <div className="h-[88px] shrink-0 border-b border-border" />}
          {trackHead(<Volume2 className="h-3 w-3" />, "Audio", "audio")}
          {!collapsed.audio && <div className="h-12 shrink-0 border-b border-border" />}
          {trackHead(<Type className="h-3 w-3" />, "Text", "text")}
          {!collapsed.text && <div className="h-9 shrink-0 border-b border-border" />}
          {trackHead(<ImageIcon className="h-3 w-3" />, "Images", "image")}
          {!collapsed.image && <div className="h-12 shrink-0 border-b border-border" />}
          {trackHead(<Film className="h-3 w-3" />, "PiP", "overlay")}
          {!collapsed.overlay && <div className="h-12 shrink-0 border-b border-border" />}
          <div className="flex-1" />
        </div>

        {/* scrolling track area */}
        <div ref={scrollRef} className="relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden bg-black/20">
          <div
            style={{ width: stripWidth }}
            className="relative px-3"
            onPointerMove={updateHover}
            onPointerLeave={() => {
              setHoverT(null);
              setHoverThumb(null);
              setHoverXY(null);
            }}
          >
            {/* ruler — click/drag to scrub live, hover fast-forwards the preview */}
            <div
              className="sticky top-0 z-20 h-6 cursor-pointer border-b border-white/10 bg-surface/90 backdrop-blur-md"
              onPointerDown={(e) => {
                seekAt(e);
                setScrubbing(true);
                const onUp = () => {
                  setScrubbing(false);
                  window.removeEventListener("pointerup", onUp);
                };
                window.addEventListener("pointerup", onUp);
              }}
              onPointerMove={(e) => {
                if (!scrubbing) return;
                const scroller = scrollRef.current;
                if (!scroller) return;
                const rect = scroller.getBoundingClientRect();
                const x = e.clientX - rect.left + scroller.scrollLeft - 12;
                const t = Math.max(0, Math.min(total, x / pxPerSec));
                const now = Date.now();
                if (now - lastScrubSeek.current > 60) {
                  lastScrubSeek.current = now;
                  seek(t);
                }
              }}
              style={{ width: stripWidth - 24, marginLeft: -12, marginRight: -12, paddingLeft: 12 }}
            >
              {Array.from({ length: Math.ceil(total) + 1 }, (_, i) => i).map((sec) => (
                <div key={sec} className="absolute top-0 h-full" style={{ left: 12 + sec * pxPerSec }}>
                  <div className="h-2.5 w-px bg-black/20 dark:bg-white/20" />
                  {pxPerSec >= 24 && (
                    <span className="absolute left-1 top-1.5 font-mono text-[8px] font-medium tabular-nums text-muted-foreground/80">
                      {fmtTime(sec)}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* ===== VIDEO TRACK (filmstrip) ===== */}
            <div
              className={`relative border-b border-border py-1 ${collapsed.video ? "hidden" : ""}`}
              onDragOver={(e) => {
                onStripDragOver(e);
                e.preventDefault();
              }}
              onDrop={(e) => {
                onStripDrop(e);
                acceptBinDrop(e, "video");
              }}
            >
              <div className="flex h-20 items-stretch gap-1 rounded-lg bg-gradient-to-b from-white/[0.03] to-transparent p-1">
                {clips.length === 0 && (
                  <div className="flex flex-1 items-center justify-center rounded-xl border-2 border-dashed border-violet-400/25 bg-violet-500/[0.04] text-[10px] font-medium text-violet-400/70">
                    drop videos here or click + in the media panel
                  </div>
                )}
                {clips.map((clip, idx) => {
                  const w = Math.max(clipLen(clip) * pxPerSec, 32);
                  const selected = sel("video", clip.id);
                  return (
                    <div
                      key={clip.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/ve-clip", clip.id);
                        setDragging({ clipId: clip.id, overIndex: idx });
                      }}
                      onDragOver={(e) => {
                        if (!dragging) return;
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const before = e.clientX < rect.left + rect.width / 2;
                        const over = before ? idx : idx + 1;
                        if (over !== dragging.overIndex) setDragging({ clipId: dragging.clipId, overIndex: over });
                      }}
                      onClick={() => select(selected ? null : { kind: "video", id: clip.id })}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select({ kind: "video", id: clip.id });
                        setMenu({ x: e.clientX, y: e.clientY, kind: "video", id: clip.id });
                      }}
                      className={`group relative shrink-0 cursor-pointer overflow-hidden rounded-xl border shadow-md transition-all hover:-translate-y-px ${
                        selected ? "border-violet-400 shadow-lg shadow-violet-500/25 ring-2 ring-violet-400/70" : "border-white/10 hover:border-violet-400/60 hover:shadow-lg"
                      }`}
                      style={{ width: w }}
                      title={`${clip.fileName}\n${fmtTime(clipLen(clip))} on timeline · source ${fmtTime(clip.trimIn)}–${fmtTime(clip.trimOut)}${clip.speed !== 1 ? ` · ${clip.speed}× speed` : ""}`}
                    >
                      <div className="pointer-events-none absolute inset-0">
                        <ClipStrip clip={clip} />
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-black/20" />

                      {/* trim handles */}
                      <div
                        onPointerDown={(e) => startTrim(e, clip, "in")}
                        className="absolute inset-y-0 left-0 z-10 flex w-3 cursor-ew-resize items-center justify-center bg-gradient-to-r from-violet-500/90 to-violet-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim clip start"
                      >
                        <div className="h-5 w-0.5 rounded-full bg-white/80" />
                      </div>
                      <div
                        onPointerDown={(e) => startTrim(e, clip, "out")}
                        className="absolute inset-y-0 right-0 z-10 flex w-3 cursor-ew-resize items-center justify-center bg-gradient-to-l from-violet-500/90 to-violet-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim clip end"
                      >
                        <div className="h-5 w-0.5 rounded-full bg-white/80" />
                      </div>

                      {/* bottom bar */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/70 px-1 py-0.5">
                        <span className="truncate text-[8px] text-white/90">{clip.fileName}</span>
                        <span className="shrink-0 font-mono text-[8px] text-white/70">
                          {clip.speed !== 1 ? `${clip.speed}× ` : ""}{fmtTime(clipLen(clip))}
                        </span>
                      </div>

                      {/* cut badges */}
                      {clip.trimIn > 0.049 && (
                        <div className="pointer-events-none absolute left-0 top-0 z-10 rounded-br-md bg-black/75 px-1 py-0.5 font-mono text-[8px] text-amber-300" title={`${fmtTime(clip.trimIn)} cut from start`}>
                          −{fmtTime(clip.trimIn)}
                        </div>
                      )}
                      {clip.duration - clip.trimOut > 0.049 && (
                        <div className="pointer-events-none absolute right-0 top-0 z-10 rounded-bl-md bg-black/75 px-1 py-0.5 font-mono text-[8px] text-amber-300" title={`${fmtTime(clip.duration - clip.trimOut)} cut from end`}>
                          −{fmtTime(clip.duration - clip.trimOut)}
                        </div>
                      )}

                      {/* live trim feedback */}
                      {trimDrag?.clipId === clip.id && (
                        <div className="pointer-events-none absolute left-1/2 top-1 z-30 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 font-mono text-[10px] text-white shadow-lg">
                          {trimDrag.edge === "in" ? (
                            <>start {fmtTime(clip.trimIn)} <span className="text-amber-300">(−{fmtTime(clip.trimIn)} cut)</span></>
                          ) : (
                            <>end {fmtTime(clip.trimOut)} <span className="text-amber-300">(−{fmtTime(clip.duration - clip.trimOut)} cut)</span></>
                          )}
                          <span className="ml-1.5 text-white/60">len {fmtTime(clipLen(clip))}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* transition markers on the gaps */}
              {clips.map((clip, idx) =>
                idx > 0 && clip.transition >= 0.05 ? (
                  <div
                    key={`t-${clip.id}`}
                    className="pointer-events-none absolute top-1 z-10 flex h-20 items-center"
                    style={{ left: starts[idx] * pxPerSec, width: clip.transition * pxPerSec }}
                    title={`${fmtTime(clip.transition)} crossfade`}
                  >
                    <div className="h-full w-full rounded-md bg-violet-400/25 shadow-inner ring-1 ring-violet-400/60 backdrop-blur-[1px]" />
                  </div>
                ) : null,
              )}
            </div>

            {/* ===== AUDIO TRACK ===== */}
            {!collapsed.audio && (
              <div
                className="relative h-12 border-b border-border py-1"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => acceptBinDrop(e, "audio")}
              >
                {project.audioClips.length === 0 && (
                  <div className="flex h-full items-center justify-center rounded-xl border-2 border-dashed border-emerald-400/25 bg-emerald-500/[0.04] text-[9px] font-medium text-emerald-400/70">
                    drop audio here
                  </div>
                )}
                {project.audioClips.map((a) => {
                  const len = a.trimOut - a.trimIn;
                  const selected = sel("audio", a.id);
                  return (
                    <div
                      key={a.id}
                      onClick={() => select(selected ? null : { kind: "audio", id: a.id })}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select({ kind: "audio", id: a.id });
                        setMenu({ x: e.clientX, y: e.clientY, kind: "audio", id: a.id });
                      }}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).dataset.edge) return;
                        startMove(e, a, (t) => updateAudioClip(a.id, { startTime: t }));
                      }}
                      className={`group absolute top-1 h-10 cursor-grab overflow-hidden rounded-xl border shadow-md transition-all hover:-translate-y-px active:cursor-grabbing ${
                        selected ? "border-emerald-400 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/70" : "border-emerald-400/40 hover:border-emerald-300 hover:shadow-lg"
                      } ${a.muted ? "opacity-40" : ""}`}
                      style={{ left: a.startTime * pxPerSec, width: Math.max(len * pxPerSec, 24) }}
                      title={`${a.fileName}\n${fmtTime(len)} at ${fmtTime(a.startTime)} · drag to move`}
                    >
                      <div className="pointer-events-none absolute inset-0 bg-emerald-950/60">
                        <Waveform path={a.sourcePath} duration={a.duration} trimIn={a.trimIn} trimOut={a.trimOut} />
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 text-[8px] text-emerald-200">
                        {a.fileName}
                      </div>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startAbsTrimIn(e, a, (ti, st) => updateAudioClip(a.id, { trimIn: ti, startTime: st }))}
                        className="absolute inset-y-0 left-0 z-10 flex w-2.5 cursor-ew-resize items-center justify-center bg-gradient-to-r from-emerald-500/90 to-emerald-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim audio start — content stays pinned"
                      >
                        <div className="h-4 w-0.5 rounded-full bg-white/80" />
                      </div>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startResizeEnd(e, len, (l) => updateAudioClip(a.id, { trimOut: Math.max(a.trimIn + 0.3, Math.min(a.duration || a.trimIn + l, a.trimIn + l)) }))}
                        className="absolute inset-y-0 right-0 z-10 flex w-2.5 cursor-ew-resize items-center justify-center bg-gradient-to-l from-emerald-500/90 to-emerald-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim audio end"
                      >
                        <div className="h-4 w-0.5 rounded-full bg-white/80" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===== TEXT TRACK ===== */}
            {!collapsed.text && (
              <div className="relative h-9 border-b border-border py-1">
                {project.textClips.length === 0 && (
                  <div className="flex h-full items-center justify-center rounded-xl border-2 border-dashed border-amber-400/25 bg-amber-500/[0.04] text-[9px] font-medium text-amber-400/70">
                    use the inspector's "add text" button to add titles
                  </div>
                )}
                {project.textClips.map((t) => {
                  const selected = sel("text", t.id);
                  return (
                    <div
                      key={t.id}
                      onClick={() => select(selected ? null : { kind: "text", id: t.id })}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select({ kind: "text", id: t.id });
                        setMenu({ x: e.clientX, y: e.clientY, kind: "text", id: t.id });
                      }}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).dataset.edge) return;
                        startMove(e, t, (nt) => updateTextClip(t.id, { startTime: nt }));
                      }}
                      className={`absolute top-1 flex h-7 cursor-grab items-center overflow-hidden rounded-xl border px-1.5 shadow-md transition-all hover:-translate-y-px active:cursor-grabbing ${
                        selected ? "border-amber-400 bg-amber-500/25 shadow-lg shadow-amber-500/25 ring-2 ring-amber-400/70" : "border-amber-400/40 bg-amber-950/60 hover:border-amber-300 hover:shadow-lg"
                      }`}
                      style={{ left: t.startTime * pxPerSec, width: Math.max(t.duration * pxPerSec, 24) }}
                      title={`"${t.text}"\n${fmtTime(t.duration)} at ${fmtTime(t.startTime)} · drag to move`}
                    >
                      <Type className="mr-1 h-2.5 w-2.5 shrink-0 text-yellow-300" />
                      <span className="truncate text-[9px] text-yellow-100">{t.text}</span>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startResizeEnd(e, t.duration, (l) => updateTextClip(t.id, { duration: l }))}
                        className="absolute inset-y-0 right-0 z-10 w-2 cursor-ew-resize bg-yellow-400/70 opacity-0 hover:opacity-100"
                        title="Drag to change duration"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===== IMAGE TRACK ===== */}
            {!collapsed.image && (
              <div
                className="relative h-12 border-b border-border py-1"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => acceptBinDrop(e, "image")}
              >
                {project.imageClips.length === 0 && (
                  <div className="flex h-full items-center justify-center rounded-xl border-2 border-dashed border-sky-400/25 bg-sky-500/[0.04] text-[9px] font-medium text-sky-400/70">
                    drop images/logos here
                  </div>
                )}
                {project.imageClips.map((im) => {
                  const selected = sel("image", im.id);
                  return (
                    <div
                      key={im.id}
                      onClick={() => select(selected ? null : { kind: "image", id: im.id })}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select({ kind: "image", id: im.id });
                        setMenu({ x: e.clientX, y: e.clientY, kind: "image", id: im.id });
                      }}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).dataset.edge) return;
                        startMove(e, im, (t) => updateImageClip(im.id, { startTime: t }));
                      }}
                      className={`absolute top-1 h-10 cursor-grab overflow-hidden rounded-xl border shadow-md transition-all hover:-translate-y-px active:cursor-grabbing ${
                        selected ? "border-sky-400 shadow-lg shadow-sky-500/25 ring-2 ring-sky-400/70" : "border-sky-400/40 hover:border-sky-300 hover:shadow-lg"
                      } ${im.hidden ? "opacity-40" : ""}`}
                      style={{ left: im.startTime * pxPerSec, width: Math.max(im.duration * pxPerSec, 24) }}
                      title={`${im.fileName}\n${fmtTime(im.duration)} at ${fmtTime(im.startTime)} · drag to move`}
                    >
                      <div className="pointer-events-none flex h-full w-full items-center gap-1.5 bg-sky-950/60 px-1">
                        <img
                          src={convertFileSrc(im.sourcePath)}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-md object-cover shadow ring-1 ring-sky-400/30"
                          draggable={false}
                        />
                        <span className="truncate text-[8px] font-medium text-sky-100">{im.fileName}</span>
                      </div>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startResizeEnd(e, im.duration, (l) => updateImageClip(im.id, { duration: l }))}
                        className="absolute inset-y-0 right-0 z-10 w-2 cursor-ew-resize bg-sky-400/70 opacity-0 hover:opacity-100"
                        title="Drag to change duration"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===== OVERLAY VIDEO TRACK (PiP) ===== */}
            {!collapsed.overlay && (
              <div
                className="relative h-12 border-b border-border py-1"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => acceptBinDrop(e, "overlay")}
              >
                {(project.overlayClips ?? []).length === 0 && (
                  <div className="flex h-full items-center justify-center rounded-xl border-2 border-dashed border-rose-400/25 bg-rose-500/[0.04] text-[9px] font-medium text-rose-400/70">
                    drop videos here for picture-in-picture
                  </div>
                )}
                {(project.overlayClips ?? []).map((ov) => {
                  const selected = sel("overlay", ov.id);
                  const len = Math.max(0.1, ov.trimOut - ov.trimIn);
                  return (
                    <div
                      key={ov.id}
                      onClick={() => select(selected ? null : { kind: "overlay", id: ov.id })}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        select({ kind: "overlay", id: ov.id });
                        setMenu({ x: e.clientX, y: e.clientY, kind: "overlay", id: ov.id });
                      }}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).dataset.edge) return;
                        startMove(e, { startTime: ov.startTime }, (t) => updateOverlayClip(ov.id, { startTime: t }));
                      }}
                      className={`absolute top-1 h-10 cursor-grab overflow-hidden rounded-xl border shadow-md transition-all hover:-translate-y-px active:cursor-grabbing ${
                        selected ? "border-rose-400 shadow-lg shadow-rose-500/25 ring-2 ring-rose-400/70" : "border-rose-400/40 hover:border-rose-300 hover:shadow-lg"
                      } ${ov.hidden ? "opacity-40" : ""}`}
                      style={{ left: ov.startTime * pxPerSec, width: Math.max(len * pxPerSec, 24) }}
                      title={`${ov.fileName} (PiP)
${fmtTime(len)} at ${fmtTime(ov.startTime)} · drag to move`}
                    >
                      <div className="pointer-events-none relative flex h-full w-full items-center gap-1.5 overflow-hidden bg-rose-950/60 px-1">
                        <div className="absolute inset-0 opacity-50">
                          <ClipStrip clip={{ ...({} as VEClip), sourcePath: ov.sourcePath, trimIn: ov.trimIn, trimOut: ov.trimOut }} />
                        </div>
                        <span className="relative truncate rounded bg-black/50 px-1 text-[8px] font-medium text-rose-100">{ov.fileName}</span>
                      </div>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startAbsTrimIn(e, ov, (ti, st) => updateOverlayClip(ov.id, { trimIn: ti, startTime: st }))}
                        className="absolute inset-y-0 left-0 z-10 flex w-2.5 cursor-ew-resize items-center justify-center bg-gradient-to-r from-rose-500/90 to-rose-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim PiP start"
                      >
                        <div className="h-4 w-0.5 rounded-full bg-white/80" />
                      </div>
                      <div
                        data-edge="1"
                        onPointerDown={(e) => startResizeEnd(e, len, (l) => updateOverlayClip(ov.id, { trimOut: Math.max(ov.trimIn + 0.3, Math.min(ov.duration || ov.trimIn + l, ov.trimIn + l)) }))}
                        className="absolute inset-y-0 right-0 z-10 flex w-2.5 cursor-ew-resize items-center justify-center bg-gradient-to-l from-rose-500/90 to-rose-500/40 opacity-0 transition group-hover:opacity-100"
                        title="Drag to trim PiP end"
                      >
                        <div className="h-4 w-0.5 rounded-full bg-white/80" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===== PLAYHEAD — isolated subscription: only this tiny
                component re-renders as playback advances, not the tracks ===== */}
            <PlayheadLine pxPerSec={pxPerSec} />

            {/* ===== HOVER SCRUB LINE + FRAME PREVIEW ===== */}
            {hoverT !== null && (
              <>
                <div
                  className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-white/50"
                  style={{ left: 12 + hoverT * pxPerSec }}
                />
                {hoverXY && (
                  <div
                    className="pointer-events-none fixed z-[80] flex flex-col items-center rounded-xl border border-white/15 bg-black/90 p-1.5 shadow-2xl backdrop-blur-sm"
                    style={{
                      left: Math.max(8, Math.min(hoverXY.x - 72, window.innerWidth - 152)),
                      top: Math.max(8, hoverXY.y - 108),
                    }}
                  >
                    {hoverThumb ? (
                      <img src={hoverThumb} alt="" className="h-16 w-28 rounded-lg object-cover" draggable={false} />
                    ) : (
                      <div className="flex h-16 w-28 items-center justify-center rounded-lg bg-white/5 text-[8px] text-muted-foreground">
                        no video here
                      </div>
                    )}
                    <span className="mt-1 font-mono text-[9px] font-semibold tabular-nums text-violet-300">{fmtTime(hoverT)}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ===== CONTEXT MENU ===== */}
      {menu && (
        <div
          className="fixed z-50 w-44 overflow-hidden rounded-xl border border-black/10 bg-surface/95 py-1 shadow-2xl backdrop-blur-xl dark:border-white/10"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {menu.kind === "video" && (
            <>
              <button
                onClick={() => { splitClip(menu.id, useEditorStore.getState().playhead); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
              >
                <Scissors className="h-3 w-3" /> Split at playhead
              </button>
              <button
                onClick={() => { duplicateClip(menu.id); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
              >
                <Copy className="h-3 w-3" /> Duplicate
              </button>
            </>
          )}
          {menu.kind === "audio" && (
            <>
              <button
                onClick={() => { splitAudioClip(menu.id, useEditorStore.getState().playhead); setMenu(null); }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
              >
                <Scissors className="h-3 w-3" /> Split at playhead
              </button>
              <button
                onClick={() => {
                  const a = project.audioClips.find((x) => x.id === menu.id);
                  if (a) updateAudioClip(menu.id, { muted: !a.muted });
                  setMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
              >
                <VolumeX className="h-3 w-3" /> Toggle mute
              </button>
            </>
          )}
          {menu.kind === "image" && (
            <button
              onClick={() => {
                const im = project.imageClips.find((x) => x.id === menu.id);
                if (im) updateImageClip(menu.id, { hidden: !im.hidden });
                setMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
            >
              <EyeOff className="h-3 w-3" /> Toggle visibility
            </button>
          )}
          {menu.kind === "overlay" && (
            <button
              onClick={() => {
                const ov = (project.overlayClips ?? []).find((x) => x.id === menu.id);
                if (ov) updateOverlayClip(menu.id, { hidden: !ov.hidden });
                setMenu(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-foreground hover:bg-surface-hover"
            >
              <EyeOff className="h-3 w-3" /> Toggle visibility
            </button>
          )}
          <button
            onClick={() => {
              if (menu.kind === "video") removeClip(menu.id);
              else if (menu.kind === "audio") removeAudioClip(menu.id);
              else if (menu.kind === "text") removeTextClip(menu.id);
              else if (menu.kind === "image") removeImageClip(menu.id);
              else removeOverlayClip(menu.id);
              setMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[11px] text-red-400 hover:bg-surface-hover"
          >
            <Trash2 className="h-3 w-3" /> Delete (source file safe)
          </button>
        </div>
      )}

    </div>
  );
}

// re-export icons referenced in headers
export { Eye };


/** The red playhead — subscribes to the playhead position in isolation so
 *  the rest of the timeline doesn't re-render on every frame of playback. */
function PlayheadLine({ pxPerSec }: { pxPerSec: number }) {
  const playhead = useEditorStore((s) => s.playhead);
  return (
    <div
      className="pointer-events-none absolute bottom-0 top-0 z-30 w-px bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.8)]"
      style={{ left: 12 + playhead * pxPerSec }}
    >
      <div className="absolute -left-[5px] top-0 h-3 w-3 bg-red-500 drop-shadow" style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)" }} />
    </div>
  );
}
