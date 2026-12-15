// VIDEO EDITOR MODULE — preview monitor. Large aspect-ratio-correct preview
// with full playback controls: play/pause, clip stepping, frame stepping,
// timecode readout, fullscreen. Playhead position is shared with the
// timeline through the editor store — they stay in perfect sync.
import { useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Maximize2, Pause, Play, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import { useAudioMixer } from "./audioMixer";
import { useEditorStore } from "./editorStore";
import type { VEClip, VEProject } from "./types";
import { convertFileSrc as cfs } from "@tauri-apps/api/core";
import { clipLen, clipStarts, fmtTime, videoTrackLen } from "./types";

const FRAME = 1 / 30;

export function PreviewPlayer({ project }: { project: import("./types").VEProject }) {
  const clips = project.clips;
  const videoRef = useRef<HTMLVideoElement>(null);
  const underRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const playhead = useEditorStore((s) => s.playhead);
  const seekReq = useEditorStore((s) => s.seekReq);
  const playing = useEditorStore((s) => s.playing);
  const setPlaying = useEditorStore((s) => s.setPlaying);
  const setPlayhead = useEditorStore((s) => s.setPlayhead);
  const seek = useEditorStore((s) => s.seek);

  const [clipIndex, setClipIndex] = useState(0);
  const clip = clips[clipIndex] ?? null;
  const total = videoTrackLen(clips);
  const starts = useMemo(() => clipStarts(clips), [clips]);

  // map a timeline position → clip index + source time
  const locate = useMemo(
    () =>
      (t: number): { idx: number; srcTime: number } => {
        for (let i = 0; i < clips.length; i++) {
          const start = starts[i];
          const end = start + clipLen(clips[i]);
          if (t < end || i === clips.length - 1) {
            const c = clips[i];
            return { idx: i, srcTime: c.trimIn + Math.max(0, t - start) * (c.speed || 1) };
          }
        }
        return { idx: 0, srcTime: clips[0]?.trimIn ?? 0 };
      },
    [clips, starts],
  );

  // consume seek requests from the timeline / keyboard
  useEffect(() => {
    if (seekReq === null || !clips.length) return;
    const v = videoRef.current;
    const { idx, srcTime } = locate(seekReq);
    if (idx !== clipIndex) setClipIndex(idx);
    if (v) {
      const apply = () => {
        v.currentTime = srcTime;
      };
      if (v.dataset.src && v.readyState >= 1) apply();
      else v.addEventListener("loadedmetadata", apply, { once: true });
    }
    useEditorStore.setState({ seekReq: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekReq]);

  // load clip source when index changes
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !clip) return;
    advanceLatch.current = -1;
    const src = convertFileSrc(clip.sourcePath);
    if (v.dataset.src !== src) {
      v.dataset.src = src;
      v.src = src;
      v.addEventListener(
        "loadedmetadata",
        () => {
          v.currentTime = clip.trimIn;
          // play only after the source is actually ready — an interrupted
          // play() during load is normal, NOT a reason to stop playback.
          if (useEditorStore.getState().playing) {
            v.play().catch(() => {});
          }
        },
        { once: true },
      );
    } else {
      // Same source file (split clips): no reload happens, so the element
      // would just keep playing linearly through whatever was cut out.
      // Only let playback ride if we're already inside this clip's trim
      // window (a seamless contiguous cut); otherwise jump to trimIn.
      const inWindow = v.currentTime >= clip.trimIn - 0.02 && v.currentTime < clip.trimOut;
      if (!inWindow) v.currentTime = clip.trimIn;
    }
    v.playbackRate = clip.speed || 1;
    if (playing) v.play().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipIndex, clip?.id, clip?.sourcePath]);

  // keep element volume + rate in sync with clip settings
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, clip?.volume ?? 1));
    v.playbackRate = clip?.speed || 1;
  }, [clip?.volume, clip?.speed, clip]);

  // play/pause driven by the store so the timeline button stays in sync
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !clip) return;
    if (playing) v.play().catch(() => {});
    else v.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // ---------------------------------------------------------------------------
  // transition preview — when the playhead is inside a crossfade window the
  // outgoing clip keeps playing on an underlay element while the incoming
  // clip fades in on top. Opacity + both volumes ramp live. Fully imperative.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const tick = () => {
      const u = underRef.current;
      const v = videoRef.current;
      if (!u || !v) return;
      const st = useEditorStore.getState();
      const ph = st.playhead;
      const i = clipIndex;
      const cur = clips[i];
      const prev = i > 0 ? clips[i - 1] : null;
      let T = 0;
      if (prev && cur && cur.transition >= 0.05) {
        T = Math.min(cur.transition, clipLen(prev), clipLen(cur));
      }
      const startI = starts[i] ?? 0;
      const inOverlap = T >= 0.05 && ph >= startI && ph < startI + T && prev !== null;

      if (inOverlap && prev) {
        const progress = Math.max(0, Math.min(1, (ph - startI) / T));
        // underlay shows the outgoing clip's tail
        const srcUrl = convertFileSrc(prev.sourcePath);
        if (u.dataset.src !== srcUrl) {
          u.dataset.src = srcUrl;
          u.src = srcUrl;
          u.addEventListener(
            "loadedmetadata",
            () => {
              u.currentTime = prev.trimIn + Math.max(0, ph - (starts[i - 1] ?? 0)) * (prev.speed || 1);
              if (useEditorStore.getState().playing) u.play().catch(() => {});
            },
            { once: true },
          );
        }
        u.playbackRate = prev.speed || 1;
        if (st.playing && u.paused && u.readyState >= 1) {
          u.currentTime = prev.trimIn + Math.max(0, ph - (starts[i - 1] ?? 0)) * (prev.speed || 1);
          u.play().catch(() => {});
        } else if (st.playing && !u.paused) {
          const expected = prev.trimIn + Math.max(0, ph - (starts[i - 1] ?? 0)) * (prev.speed || 1);
          if (Math.abs(u.currentTime - expected) > 0.3) u.currentTime = expected;
        }
        if (!st.playing && !u.paused) u.pause();
        // crossfade: top fades in, both audio streams crossfade too
        v.style.opacity = String(progress);
        v.volume = Math.max(0, Math.min(1, (cur?.volume ?? 1) * progress));
        u.volume = Math.max(0, Math.min(1, (prev.volume ?? 1) * (1 - progress)));
      } else {
        if (v.style.opacity !== "" && v.style.opacity !== "1") v.style.opacity = "1";
        if (!u.paused) u.pause();
        // restore the top element's natural volume when no overlap is active
        const natural = Math.max(0, Math.min(1, cur?.volume ?? 1));
        if (Math.abs(v.volume - natural) > 0.02) v.volume = natural;
      }
    };
    const iv = setInterval(tick, 50);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipIndex, clips, starts]);

  // independent audio-track playback — Web Audio mixer: sample-accurate,
  // smooth gain envelopes, no stepping/distortion. Fully imperative.
  useAudioMixer(project.audioClips);

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !clip) return;
    const base = starts[clipIndex] ?? 0;
    const inClip = Math.max(0, (v.currentTime - clip.trimIn) / (clip.speed || 1));
    setPlayhead(base + inClip);
    if (v.currentTime >= clip.trimOut - 0.03) {
      advanceBoundary();
    }
  };

  /** clip-end advance — shared by timeupdate and the rAF watcher. Guarded:
   *  both can fire in the same tick before React re-renders, which would
   *  skip a clip. The ref latch allows exactly one advance per clip. */
  const advanceLatch = useRef(-1);
  const advanceBoundary = () => {
    if (advanceLatch.current === clipIndex) return;
    advanceLatch.current = clipIndex;
    if (clipIndex < clips.length - 1) {
      setClipIndex(clipIndex + 1);
    } else {
      setPlaying(false);
    }
  };

  // ---------------------------------------------------------------------------
  // smoothness 1 — rAF boundary watcher: timeupdate only fires 4-15×/sec, so
  // the clip end is detected up to a quarter second late — that's the visible
  // freeze-frame stutter at junctions. A rAF loop while playing catches the
  // boundary within one frame.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const watch = () => {
      const v = videoRef.current;
      if (v && clip && v.currentTime >= clip.trimOut - 0.02) {
        advanceBoundary();
        return; // clipIndex change re-triggers this effect via deps
      }
      raf = requestAnimationFrame(watch);
    };
    raf = requestAnimationFrame(watch);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, clipIndex, clip?.id]);

  // ---------------------------------------------------------------------------
  // smoothness 2 — next-clip preload: a hidden video element starts loading
  // the upcoming clip ~2s before the boundary, so its demuxer/buffers are warm
  // when the junction hits. The OS file cache is shared per-file, so even a
  // different element benefits; when the source is the SAME file (split clips)
  // the boundary is already seamless.
  // ---------------------------------------------------------------------------
  const preloadRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!playing || !clip) return;
    const iv = window.setInterval(() => {
      const v = videoRef.current;
      const pre = preloadRef.current;
      if (!v || !pre) return;
      const next = clips[clipIndex + 1];
      if (!next) return;
      const remain = (clip.trimOut - v.currentTime) / (clip.speed || 1);
      if (remain > 2 || remain <= 0) return;
      const src = convertFileSrc(next.sourcePath);
      if (pre.dataset.src !== src) {
        pre.dataset.src = src;
        pre.src = src;
        // warm the exact start frame too — seek once metadata lands
        pre.addEventListener("loadedmetadata", () => {
          try { pre.currentTime = next.trimIn; } catch { /* not critical */ }
        }, { once: true });
        pre.load();
      }
    }, 250);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, clipIndex, clips]);

  const jumpToClip = (idx: number) => {
    if (idx < 0 || idx >= clips.length) return;
    seek(starts[idx] ?? 0);
  };

  const stepFrame = (dir: -1 | 1) => {
    setPlaying(false);
    seek(Math.max(0, Math.min(total, playhead + dir * FRAME)));
  };

  const toggleFullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen().catch(() => {});
  };

  return (
    <div ref={wrapRef} className="flex min-h-0 min-w-0 flex-1 flex-col bg-black">
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {clip ? (
          <>
          <video
            ref={underRef}
            className="absolute inset-0 m-auto max-h-full max-w-full"
            style={{ aspectRatio: "auto" }}
          />
          <video ref={preloadRef} muted preload="auto" className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden />
          <video
            ref={videoRef}
            className="relative max-h-full max-w-full"
            style={{
              aspectRatio: "auto",
              filter: previewFilter(clip),
            }}
            onTimeUpdate={onTimeUpdate}
            onEnded={() => {
              if (clipIndex < clips.length - 1) setClipIndex(clipIndex + 1);
              else setPlaying(false);
            }}
            onClick={() => setPlaying(!playing)}
          />
          </>
        ) : (
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-purple-600/20 ring-1 ring-violet-400/20">
              <Film className="h-8 w-8 text-violet-400/60" />
            </div>
            <div className="text-[11px] font-medium text-white/50">Nothing to preview yet</div>
            <div className="mt-1 text-[9px] text-white/30">Add a video clip to the timeline</div>
          </div>
        )}

        {/* ===== fade-to-color preview — computed live from clip + playhead ===== */}
        {clip && fadeOverlay(clip, playhead, starts[clipIndex] ?? 0)}

        {/* ===== vignette preview (css radial overlay) ===== */}
        {(clip?.effects ?? []).includes("vignette") && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)" }}
          />
        )}

        {/* ===== overlay layer: text + image clips at the playhead ===== */}
        <OverlayLayer project={project} playhead={playhead} containerRef={wrapRef} />
      </div>

      {/* playback control bar — studio transport */}
      <div className="relative flex shrink-0 items-center justify-center gap-2 border-t border-black/10 bg-surface/95 px-3 pb-2 pt-2.5 backdrop-blur-xl dark:border-white/10">
        {/* progress hairline — violet fill tracks the playhead */}
        <div className="absolute inset-x-0 top-0 h-[3px] bg-black/10 dark:bg-white/5">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-purple-500 transition-[width] duration-150 ease-linear"
            style={{ width: `${total > 0 ? Math.min(100, (playhead / total) * 100) : 0}%` }}
          />
        </div>

        {/* back cluster */}
        <div className="flex overflow-hidden rounded-xl border border-black/10 shadow-sm dark:border-white/10">
          <button onClick={() => jumpToClip(clipIndex - 1)} disabled={clipIndex <= 0} className="bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:bg-white/5 dark:hover:bg-white/10" title="Previous clip">
            <SkipBack className="h-4 w-4" />
          </button>
          <button onClick={() => stepFrame(-1)} disabled={!clip} className="border-l border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10" title="Previous frame">
            <StepBack className="h-4 w-4" />
          </button>
        </div>
        <button
          onClick={() => setPlaying(!playing)}
          disabled={!clip}
          className="mx-1 rounded-full bg-gradient-to-b from-violet-500 to-purple-600 p-3.5 text-white shadow-lg shadow-purple-500/40 ring-1 ring-purple-400/50 transition hover:scale-110 hover:shadow-xl hover:shadow-purple-500/50 hover:brightness-110 active:scale-95 disabled:opacity-30 disabled:hover:scale-100"
          title={playing ? "Pause (space)" : "Play (space)"}
        >
          {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
        </button>
        {/* forward cluster */}
        <div className="flex overflow-hidden rounded-xl border border-black/10 shadow-sm dark:border-white/10">
          <button onClick={() => stepFrame(1)} disabled={!clip} className="bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:bg-white/5 dark:hover:bg-white/10" title="Next frame">
            <StepForward className="h-4 w-4" />
          </button>
          <button onClick={() => jumpToClip(clipIndex + 1)} disabled={clipIndex >= clips.length - 1} className="border-l border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10" title="Next clip">
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* LCD timecode */}
        <div className="ml-2 flex items-baseline gap-1 rounded-lg bg-black/80 px-2.5 py-1.5 font-mono text-[11px] tabular-nums shadow-inner ring-1 ring-white/10 dark:bg-black/60">
          <span className="font-semibold text-violet-300">{fmtTime(playhead)}</span>
          <span className="text-[9px] text-white/40">/ {fmtTime(total)}</span>
        </div>

        <span className="flex-1" />
        {clip && (
          <span className="mr-1 rounded-full bg-violet-500/15 px-2 py-0.5 font-mono text-[9px] font-bold tabular-nums text-violet-400">
            {clipIndex + 1}/{clips.length}
          </span>
        )}
        <button onClick={toggleFullscreen} className="rounded-xl border border-black/10 bg-black/[0.04] p-1.5 text-foreground/70 shadow-sm transition hover:-translate-y-px hover:bg-black/10 hover:text-foreground active:scale-95 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10" title="Fullscreen preview">
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Film(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M7 3v18" />
      <path d="M3 7.5h4" />
      <path d="M3 12h18" />
      <path d="M3 16.5h4" />
      <path d="M17 3v18" />
      <path d="M17 7.5h4" />
      <path d="M17 16.5h4" />
    </svg>
  );
}


// ---------------------------------------------------------------------------
// Overlay layer — previews text/image overlays as the export will render
// them (position + size). Drag directly on the preview to reposition.
// ---------------------------------------------------------------------------
function OverlayLayer({
  project,
  playhead,
  containerRef,
}: {
  project: VEProject;
  playhead: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const select = useEditorStore((s) => s.select);
  const selected = useEditorStore((s) => s.selected);
  const updateTextClip = useEditorStore((s) => s.updateTextClip);
  const updateImageClip = useEditorStore((s) => s.updateImageClip);
  const updateOverlayClip = useEditorStore((s) => s.updateOverlayClip);
  const [boxH, setBoxH] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setBoxH(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  const visibleTexts = project.textClips.filter((t) => playhead >= t.startTime && playhead < t.startTime + t.duration);
  const visibleImages = project.imageClips.filter(
    (im) => !im.hidden && playhead >= im.startTime && playhead < im.startTime + im.duration,
  );
  const visibleOverlays = (project.overlayClips ?? []).filter(
    (ov) => !ov.hidden && playhead >= ov.startTime && playhead < ov.startTime + Math.max(0.1, ov.trimOut - ov.trimIn),
  );

  // fontSize is authored in output pixels — preview scales relative to a 720p baseline
  const scale = boxH > 0 ? boxH / 720 : 1;

  // load chosen system fonts into the preview via FontFace (cache per path)
  const [loadedFonts, setLoadedFonts] = useState<Record<string, string>>({});
  useEffect(() => {
    for (const t of visibleTexts) {
      if (!t.fontFile || loadedFonts[t.fontFile]) continue;
      const family = `vefont-${t.fontFile.split(/[\\/]/).pop()?.replace(/[^\w]/g, "_")}`;
      const face = new FontFace(family, `url(${cfs(t.fontFile)})`);
      face.load().then((f) => {
        document.fonts.add(f);
        setLoadedFonts((cur) => ({ ...cur, [t.fontFile]: family }));
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTexts.map((t) => t.fontFile).join("|")]);

  /** corner-drag resize for text — vertical drag scales font size */
  const startTextResize = (e: React.PointerEvent, t: { id: string; fontSize: number }) => {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const orig = t.fontSize;
    const onMove = (ev: PointerEvent) => {
      const delta = (startY - ev.clientY) / Math.max(scale, 0.2);
      updateTextClip(t.id, { fontSize: Math.max(10, Math.min(400, Math.round(orig + delta))) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (!visibleTexts.length && !visibleImages.length && !visibleOverlays.length) return null;

  const startDrag = (
    e: React.PointerEvent,
    kind: "text" | "image" | "overlay",
    id: string,
    cur: { fx: number; fy: number },
  ) => {
    e.stopPropagation();
    e.preventDefault();
    select({ kind, id });
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const onMove = (ev: PointerEvent) => {
      const fx = Math.max(0, Math.min(1, cur.fx + (ev.clientX - startX) / rect.width));
      const fy = Math.max(0, Math.min(1, cur.fy + (ev.clientY - startY) / rect.height));
      if (kind === "text") updateTextClip(id, { fx, fy });
      else if (kind === "image") updateImageClip(id, { fx, fy });
      else updateOverlayClip(id, { fx, fy });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };


  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {visibleOverlays.map((ov) => (
        <PipVideo
          key={ov.id}
          clip={ov}
          playhead={playhead}
          selected={selected?.kind === "overlay" && selected.id === ov.id}
          onDragStart={(e) => startDrag(e, "overlay", ov.id, { fx: ov.fx ?? 0.5, fy: ov.fy ?? 0.5 })}
          onResize={(frac) => updateOverlayClip(ov.id, { widthFrac: Math.max(0.05, Math.min(1, frac)) })}
          containerRef={containerRef}
        />
      ))}
      {visibleImages.map((im) => {
        const sel = selected?.kind === "image" && selected.id === im.id;
        return (
          <div
            key={im.id}
            onPointerDown={(e) => startDrag(e, "image", im.id, { fx: im.fx ?? 0.5, fy: im.fy ?? 0.5 })}
            className={`pointer-events-auto absolute cursor-move rounded ${sel ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-accent/50"}`}
            style={{
              left: `${(im.fx ?? 0.5) * 100}%`,
              top: `${(im.fy ?? 0.5) * 100}%`,
              transform: "translate(-50%, -50%)",
              width: `${im.widthFrac * 100}%`,
            }}
            title={`${im.fileName} — drag to reposition`}
          >
            <img src={cfs(im.sourcePath)} alt="" className="w-full" draggable={false} />
          </div>
        );
      })}
      {visibleTexts.map((t) => {
        const sel = selected?.kind === "text" && selected.id === t.id;
        const family = t.fontFile ? loadedFonts[t.fontFile] : undefined;
        return (
          <div
            key={t.id}
            onPointerDown={(e) => startDrag(e, "text", t.id, { fx: t.fx ?? 0.5, fy: t.fy ?? 0.88 })}
            className={`pointer-events-auto absolute cursor-move whitespace-nowrap rounded px-1 font-medium ${sel ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-accent/50"}`}
            style={(() => {
              const ow = (t.outlineW ?? 2) * scale;
              const shadows: string[] = [];
              // outline approximation: four-directional shadow ring, crisper than blur
              if (ow > 0.1) {
                const oc = t.outlineColor ?? "#000000";
                for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
                  shadows.push(`${dx * ow}px ${dy * ow}px 0 ${oc}`);
                }
              }
              if (t.shadow) {
                shadows.push(`${Math.max(1, t.fontSize * 0.04 * scale)}px ${Math.max(1, t.fontSize * 0.05 * scale)}px ${Math.max(2, 3 * scale)}px rgba(0,0,0,0.6)`);
              }
              const hexA = Math.round((t.boxAlpha ?? 0.6) * 255).toString(16).padStart(2, "0");
              return {
                left: `${(t.fx ?? 0.5) * 100}%`,
                top: `${(t.fy ?? 0.88) * 100}%`,
                transform: "translate(-50%, -50%)",
                fontSize: Math.max(8, t.fontSize * scale),
                color: t.color,
                fontFamily: family ? `"${family}"` : undefined,
                textShadow: shadows.length ? shadows.join(", ") : undefined,
                background: t.boxEnabled ? `${t.boxColor ?? "#000000"}${hexA}` : undefined,
                padding: t.boxEnabled ? `${Math.max(1, (t.boxPad ?? 12) * scale * 0.55)}px ${Math.max(2, (t.boxPad ?? 12) * scale)}px` : undefined,
                borderRadius: t.boxEnabled ? `${Math.max(2, 4 * scale)}px` : undefined,
              } as React.CSSProperties;
            })()}
            title={`"${t.text}" — drag to move · drag corner dot to resize`}
          >
            {t.text}
            {sel && (
              <div
                onPointerDown={(e) => startTextResize(e, t)}
                className="absolute -bottom-2 -right-2 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-accent bg-white shadow"
                title="Drag to resize text"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}


// ---------------------------------------------------------------------------
// Live effect preview — CSS approximations of the ffmpeg render chain.
// eq/exact for brightness-contrast-saturation; effect presets approximate.
// ---------------------------------------------------------------------------
function previewFilter(clip: VEClip): string {
  const parts: string[] = [];
  const b = clip.brightness ?? 0;
  const c = clip.contrast ?? 1;
  const s = clip.saturation ?? 1;
  if (Math.abs(b) > 0.001) parts.push(`brightness(${(1 + b).toFixed(3)})`);
  if (Math.abs(c - 1) > 0.001) parts.push(`contrast(${c.toFixed(3)})`);
  if (Math.abs(s - 1) > 0.001) parts.push(`saturate(${s.toFixed(3)})`);
  for (const fx of clip.effects ?? []) {
    switch (fx) {
      case "bw":
        parts.push("grayscale(1)");
        break;
      case "sepia":
        parts.push("sepia(0.9)");
        break;
      case "warm":
        parts.push("sepia(0.35) saturate(1.3)");
        break;
      case "cool":
        parts.push("saturate(0.9) hue-rotate(12deg) brightness(1.04)");
        break;
      case "dreamy":
        parts.push("blur(1.2px) brightness(1.04)");
        break;
    }
  }
  return parts.length ? parts.join(" ") : "none";
}

/** Fullscreen color overlay reproducing the clip's fade in/out at the
 *  current playhead — same timing math as the ffmpeg render. */
function fadeOverlay(clip: VEClip, playhead: number, clipStart: number) {
  const len = clipLen(clip);
  if (len <= 0) return null;
  const t = playhead - clipStart;
  const fi = clip.fadeIn ?? 0;
  const fo = clip.fadeOut ?? 0;
  let opacity = 0;
  if (fi > 0.02 && t < fi) {
    opacity = Math.max(opacity, 1 - t / fi);
  }
  if (fo > 0.02 && t > len - fo) {
    opacity = Math.max(opacity, (t - (len - fo)) / fo);
  }
  if (opacity <= 0.005) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ backgroundColor: clip.fadeColor ?? "black", opacity: Math.min(1, opacity) }}
    />
  );
}


// ---------------------------------------------------------------------------
// PiP overlay video — a muted, frame-synced video element composited over
// the main preview. Audio is never rendered for overlays (v1), so the
// element stays muted; sync is positional only.
// ---------------------------------------------------------------------------
function PipVideo({
  clip,
  playhead,
  selected,
  onDragStart,
  onResize,
  containerRef,
}: {
  clip: { id: string; sourcePath: string; fileName: string; startTime: number; trimIn: number; trimOut: number; widthFrac: number; fx: number; fy: number };
  playhead: number;
  selected: boolean;
  onDragStart: (e: React.PointerEvent) => void;
  onResize: (widthFrac: number) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const vidRef = useRef<HTMLVideoElement>(null);
  const playing = useEditorStore((s) => s.playing);
  const src = useMemo(() => convertFileSrc(clip.sourcePath), [clip.sourcePath]);

  // source-time the overlay should be showing right now
  const expected = clip.trimIn + Math.max(0, playhead - clip.startTime);

  // mount / play-state transitions: position once, then let it free-run
  useEffect(() => {
    const v = vidRef.current;
    if (!v) return;
    const target = clip.trimIn + Math.max(0, useEditorStore.getState().playhead - clip.startTime);
    if (Math.abs(v.currentTime - target) > 0.05) v.currentTime = target;
    if (playing) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, clip.id, src]);

  // paused scrubbing — follow the playhead exactly
  useEffect(() => {
    if (playing) return;
    const v = vidRef.current;
    if (!v) return;
    if (Math.abs(v.currentTime - expected) > 0.04) v.currentTime = expected;
  }, [playing, expected]);

  // playing drift correction — hard snap only when badly out of sync
  useEffect(() => {
    if (!playing) return;
    const iv = window.setInterval(() => {
      const v = vidRef.current;
      if (!v) return;
      const t = clip.trimIn + Math.max(0, useEditorStore.getState().playhead - clip.startTime);
      if (Math.abs(v.currentTime - t) > 0.3) v.currentTime = t;
    }, 500);
    return () => window.clearInterval(iv);
  }, [playing, clip.trimIn, clip.startTime]);

  const startCornerResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const orig = clip.widthFrac;
    const onMove = (ev: PointerEvent) => {
      onResize(orig + (ev.clientX - startX) / rect.width);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      onPointerDown={onDragStart}
      className={`pointer-events-auto absolute cursor-move overflow-hidden rounded-lg shadow-xl shadow-black/40 ${
        selected ? "ring-2 ring-rose-400" : "ring-1 ring-white/20 hover:ring-rose-400/60"
      }`}
      style={{
        left: `${(clip.fx ?? 0.5) * 100}%`,
        top: `${(clip.fy ?? 0.5) * 100}%`,
        transform: "translate(-50%, -50%)",
        width: `${clip.widthFrac * 100}%`,
      }}
      title={`${clip.fileName} (PiP) — drag to reposition`}
    >
      <video ref={vidRef} src={src} muted playsInline preload="auto" className="pointer-events-none block w-full" />
      {selected && (
        <div
          onPointerDown={startCornerResize}
          className="absolute bottom-0.5 right-0.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-rose-400/90 shadow"
          title="Drag to resize"
        />
      )}
    </div>
  );
}
