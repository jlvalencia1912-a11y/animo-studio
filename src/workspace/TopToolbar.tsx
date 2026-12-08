import { useEffect, useState } from "react";
import { Undo2, Redo2, Check, Type, Radio, ChevronLeft, ChevronRight, Square, Pause, Play, Eraser, MonitorUp, Send, MonitorCog, FolderOpen, Timer, RotateCcw, Projector } from "lucide-react";
import { openAudienceWindow, closeAudienceWindow, toggleAudienceFullscreen, moveAudienceToNextMonitor, openStageWindow } from "./outputWindow";
import { uid } from "../engine/types";
import { DEFAULT_TEXT_BOX } from "../timer/types";
import { useEngineStore as useEngine } from "../engine/store";
import { useEngineStore } from "../engine/store";
import type { Presentation } from "../engine/types";
import { formatTime } from "../timer/types";
import {
  effectiveTimerState,
  getTimerMode,
  liveTimerDisplaySeconds,
} from "../engine/timerRuntime";

/** Workspace toolbar: presentation switcher, undo/redo, autosave status.
 *  Output selector / Apply / Live indicator land in Milestone C with the
 *  audience output — no dead buttons before then. */
export function TopToolbar({
  presentation,
  mediaOpen,
  onToggleMedia,
}: {
  presentation: Presentation;
  mediaOpen?: boolean;
  onToggleMedia?: () => void;
}) {
  const {
    presentations,
    setActivePresentation,
    undo,
    redo,
    past,
    future,
  } = useEngineStore();
  const mutateSlide = useEngine((s) => s.mutateSlide);
  const selectedSlideId = useEngine((s) => s.selectedSlideId);
  const selectElement = useEngine((s) => s.selectElement);

  const addTextBox = () => {
    const slideId = selectedSlideId ?? presentation.slides[0]?.id;
    if (!slideId) return;
    const id = uid();
    mutateSlide(presentation.id, slideId, (sl) => ({
      objects: [
        ...sl.objects,
        {
          ...DEFAULT_TEXT_BOX,
          id,
          layer: Math.max(0, ...sl.objects.map((o) => o.layer)) + 1,
        },
      ],
    }));
    selectElement(`object:${id}`);
  };

  return (
    <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border bg-surface px-3">
      <select
        value={presentation.id}
        onChange={(e) => setActivePresentation(e.target.value)}
        className="max-w-56 rounded-lg border border-border bg-surface-elevated px-2 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
        title="Switch presentation"
      >
        {presentations.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      <div className="flex items-center gap-0.5">
        <button
          title="Undo (⌘Z)"
          disabled={!past.length}
          onClick={undo}
          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-30"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          title="Redo (⌘⇧Z)"
          disabled={!future.length}
          onClick={redo}
          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-30"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <button
        title="Add text box to this slide"
        onClick={addTextBox}
        className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
      >
        <Type className="h-3.5 w-3.5" />
        Text
      </button>

      {onToggleMedia && (
        <button
          title="Media library — drag videos/images onto slides"
          onClick={onToggleMedia}
          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition ${
            mediaOpen
              ? "border-accent bg-accent/10 text-accent"
              : "border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Media
        </button>
      )}

      <div className="flex-1" />

      <LiveControls />

      <span className="flex items-center gap-1 text-[11px] text-muted-foreground" title="Every edit is saved automatically">
        <Check className="h-3.5 w-3.5 text-success" />
        Auto-saved
      </span>
    </div>
  );
}

function LiveControls() {
  const live = useEngineStore((s) => s.live);
  const goLive = useEngineStore((s) => s.goLive);
  const stopLive = useEngineStore((s) => s.stopLive);
  const liveNext = useEngineStore((s) => s.liveNext);
  const livePrev = useEngineStore((s) => s.livePrev);
  const liveApply = useEngineStore((s) => s.liveApply);
  const setBlackout = useEngineStore((s) => s.setBlackout);
  const setClearAll = useEngineStore((s) => s.setClearAll);
  const setFrozen = useEngineStore((s) => s.setFrozen);
  const setMediaPlaying = useEngineStore((s) => s.setMediaPlaying);
  const startLiveTimer = useEngineStore((s) => s.startLiveTimer);
  const pauseLiveTimer = useEngineStore((s) => s.pauseLiveTimer);
  const resetLiveTimer = useEngineStore((s) => s.resetLiveTimer);
  const addLiveTimerSeconds = useEngineStore((s) => s.addLiveTimerSeconds);
  const liveTimerConfig = useEngineStore((s) =>
    s.live.slide?.timer.visible ? s.live.slide.timer : null,
  );
  const liveHasVideo = useEngineStore((s) => {
    const slide = s.live.slide;
    return !!slide && slide.media.enabled && slide.media.visible && slide.media.fileType === "video" && !!(slide.media.path || slide.media.file);
  });
  // paused means: the effective output state is not-playing — either the
  // operator explicitly paused, or the slide config doesn't autoplay
  const mediaPaused = useEngineStore((s) => {
    if (s.live.mediaPlaying != null) return !s.live.mediaPlaying;
    return !(s.live.slide?.media.autoplay || s.live.slide?.media.playing);
  });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!live.isLive || !liveTimerConfig) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [live.isLive, liveTimerConfig]);

  const liveTimerState = liveTimerConfig
    ? effectiveTimerState(liveTimerConfig, live.timer, now)
    : "idle";
  const liveTimerSeconds = liveTimerConfig
    ? liveTimerDisplaySeconds(liveTimerConfig, live.timer, now)
    : 0;
  const liveTimerMode = liveTimerConfig ? getTimerMode(liveTimerConfig) : "countdown";

  const btn =
    "rounded-lg p-1.5 transition disabled:opacity-30 text-muted-foreground hover:bg-surface-hover hover:text-foreground";

  return (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-elevated px-1.5 py-0.5">
      {live.isLive && (
        <span className="mr-0.5 flex items-center gap-1 text-[10px] font-bold uppercase text-danger" title="On air">
          <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
          Live
        </span>
      )}
      {!live.isLive ? (
        <button
          title="Go live — open audience output"
          onClick={async () => {
            goLive();
            await openAudienceWindow().catch(() => {});
          }}
          className="flex items-center gap-1 rounded-md bg-danger/90 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-danger"
        >
          <Radio className="h-3.5 w-3.5" />
          Go Live
        </button>
      ) : (
        <>
          <button title="Previous slide" onClick={livePrev} className={btn}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button title="Next slide" onClick={liveNext} className={btn}>
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            title="Apply — push current edits to the audience output"
            onClick={liveApply}
            className="flex items-center gap-1 rounded-md bg-accent px-2 py-1 text-[11px] font-semibold text-accent-foreground transition hover:opacity-90"
          >
            <Send className="h-3 w-3" />
            Apply
          </button>
          {liveTimerConfig && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              <span
                className="flex items-center gap-1 rounded-md bg-surface px-1.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-foreground"
                title={`${liveTimerMode === "countup" ? "Count-up" : liveTimerMode === "break" ? "Break" : "Countdown"} timer — ${liveTimerState}`}
              >
                <Timer className="h-3.5 w-3.5 text-muted-foreground" />
                {formatTime(liveTimerSeconds)}
              </span>
              <button
                title={
                  liveTimerState === "running"
                    ? "Pause timer"
                    : liveTimerState === "paused"
                      ? "Resume timer"
                      : liveTimerState === "finished"
                        ? "Restart timer"
                        : "Start timer"
                }
                onClick={() =>
                  liveTimerState === "running" ? pauseLiveTimer() : startLiveTimer()
                }
                className={`${btn} ${liveTimerState === "running" ? "text-accent" : ""}`}
              >
                {liveTimerState === "running" ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <button title="Reset timer" onClick={resetLiveTimer} className={btn}>
                <RotateCcw className="h-4 w-4" />
              </button>
              {[30, 60, 300].map((seconds) => (
                <button
                  key={seconds}
                  title={`Add ${seconds / 60 >= 1 ? `${seconds / 60} minute${seconds === 60 ? "" : "s"}` : `${seconds} seconds`} to the live timer`}
                  onClick={() => addLiveTimerSeconds(seconds)}
                  className="rounded-md px-1 py-1 text-[10px] font-semibold text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
                >
                  +{seconds === 30 ? "30s" : `${seconds / 60}m`}
                </button>
              ))}
            </>
          )}
          {liveHasVideo && (
            <button
              title={mediaPaused ? "Play media on output" : "Pause media on output"}
              onClick={() => setMediaPlaying(mediaPaused)}
              className={`${btn} ${mediaPaused ? "" : "text-accent"}`}
            >
              {mediaPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
          <span className="mx-0.5 h-4 w-px bg-border" />
          <button
            title={live.blackout ? "Un-blackout" : "Blackout output"}
            onClick={() => setBlackout(!live.blackout)}
            className={`${btn} ${live.blackout ? "bg-warning/20 text-warning" : ""}`}
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
          <button
            title={live.clearAll ? "Restore content" : "Clear all content (background only)"}
            onClick={() => setClearAll(!live.clearAll)}
            className={`${btn} ${live.clearAll ? "bg-warning/20 text-warning" : ""}`}
          >
            <Eraser className="h-4 w-4" />
          </button>
          <button
            title={live.frozen ? "Unfreeze output" : "Freeze output (holds current frame)"}
            onClick={() => setFrozen(!live.frozen)}
            className={`${btn} ${live.frozen ? "bg-accent/20 text-accent" : ""}`}
          >
            <Pause className="h-4 w-4" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-border" />
          <button
            title="Audience window: fullscreen toggle"
            onClick={() => toggleAudienceFullscreen()}
            className={btn}
          >
            <MonitorUp className="h-4 w-4" />
          </button>
          <button
            title="Move audience window to next monitor"
            onClick={() => moveAudienceToNextMonitor()}
            className={btn}
          >
            <MonitorCog className="h-4 w-4" />
          </button>
          <button
            title="Stop live — close audience output"
            onClick={async () => {
              stopLive();
              await closeAudienceWindow().catch(() => {});
            }}
            className="rounded-md px-2 py-1 text-[11px] font-semibold text-muted-foreground transition hover:bg-danger/20 hover:text-danger"
          >
            Stop
          </button>
        </>
      )}
      <span className="mx-0.5 h-4 w-px bg-border" />
      <button
        title="Open stage display — operator confidence monitor (current/next, timer, clock, notes)"
        onClick={() => openStageWindow()}
        className={btn}
      >
        <Projector className="h-4 w-4" />
      </button>
    </div>
  );
}
