// Stage display — the operator-facing confidence monitor. Unlike the
// audience output it is dense with information: what's live right now,
// what's next, how much time is left, and the speaker notes. Panels are
// freely repositionable/resizable and the arrangement persists; named
// layout presets give one-click starting points.
import { useCallback, useEffect, useRef, useState } from "react";
import { PresentationView } from "../timer/components/PresentationView";
import { slideToPresentationState } from "./sceneUtils";
import { onLiveState, notifyAudienceReady, type LivePayload } from "./liveSync";
import { liveTimerDisplaySeconds, effectiveTimerState } from "../engine/timerRuntime";
import type { Slide } from "../engine/types";

type PanelId = "current" | "next" | "timer" | "clock" | "notes";

interface PanelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Layout = Record<PanelId, PanelBox>;

const LAYOUT_KEY = "animo-stage-layout";
const PRESET_KEY = "animo-stage-preset";

const PRESETS: Record<string, Layout> = {
  Default: {
    current: { x: 0.0, y: 0.0, w: 0.62, h: 0.66 },
    next: { x: 0.63, y: 0.0, w: 0.37, h: 0.44 },
    notes: { x: 0.63, y: 0.45, w: 0.37, h: 0.55 },
    timer: { x: 0.0, y: 0.67, w: 0.3, h: 0.33 },
    clock: { x: 0.31, y: 0.67, w: 0.31, h: 0.33 },
  },
  "Notes focus": {
    current: { x: 0.0, y: 0.0, w: 0.5, h: 0.56 },
    next: { x: 0.51, y: 0.0, w: 0.49, h: 0.56 },
    notes: { x: 0.0, y: 0.57, w: 0.66, h: 0.43 },
    timer: { x: 0.67, y: 0.57, w: 0.33, h: 0.22 },
    clock: { x: 0.67, y: 0.8, w: 0.33, h: 0.2 },
  },
  "Timer focus": {
    timer: { x: 0.0, y: 0.0, w: 0.5, h: 0.52 },
    clock: { x: 0.0, y: 0.53, w: 0.5, h: 0.47 },
    current: { x: 0.51, y: 0.0, w: 0.49, h: 0.6 },
    next: { x: 0.51, y: 0.61, w: 0.49, h: 0.39 },
    notes: { x: 0.0, y: 0.0, w: 0.0, h: 0.0 },
  },
};

function loadLayout(): Layout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Layout;
      if (parsed.current && parsed.timer) return parsed;
    }
  } catch {
    // fall through to default
  }
  return PRESETS.Default;
}

function formatClock(now: number): { time: string; meridiem: string } {
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(new Date(now));
  let time = "";
  let meridiem = "";
  for (const p of parts) {
    if (p.type === "dayPeriod") meridiem = p.value;
    else time += p.value;
  }
  return { time: time.trim(), meridiem };
}

function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function SlidePreview({ slide, now, label }: { slide: Slide; now: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const state = slideToPresentationState(slide, { now });
  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden bg-black">
      {size.w > 0 && (
        <PresentationView
          state={state}
          containerWidth={size.w}
          containerHeight={size.h}
          muteMedia
          mediaControls={false}
          renderBackground
        />
      )}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function StageWindow() {
  const [payload, setPayload] = useState<LivePayload | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [layout, setLayout] = useState<Layout>(loadLayout);
  const [presetName, setPresetName] = useState(
    () => localStorage.getItem(PRESET_KEY) ?? "Default",
  );
  const dragRef = useRef<{
    id: PanelId;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    box: PanelBox;
  } | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onLiveState((p) => setPayload(p)).then((fn) => {
      unlisten = fn;
    });
    notifyAudienceReady();
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, []);

  const persist = useCallback((next: Layout) => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  }, []);

  // Drag/resize tracking on window so leaving a panel mid-drag doesn't stick.
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const fx = dx / window.innerWidth;
      const fy = dy / window.innerHeight;
      setLayout((cur) => {
        const box = { ...cur[drag.id] };
        if (drag.mode === "move") {
          box.x = Math.min(1 - box.w, Math.max(0, drag.box.x + fx));
          box.y = Math.min(1 - box.h, Math.max(0, drag.box.y + fy));
        } else {
          box.w = Math.min(1 - box.x, Math.max(0.1, drag.box.w + fx));
          box.h = Math.min(1 - box.y, Math.max(0.1, drag.box.h + fy));
        }
        const next = { ...cur, [drag.id]: box };
        persist(next);
        return next;
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [persist]);

  const applyPreset = (name: string) => {
    const preset = PRESETS[name];
    if (!preset) return;
    setPresetName(name);
    localStorage.setItem(PRESET_KEY, name);
    const next = JSON.parse(JSON.stringify(preset)) as Layout;
    setLayout(next);
    persist(next);
  };

  const slide = payload?.slide ?? null;
  const timerCfg = slide?.timer;
  const timerRuntime = payload?.timer;
  const timerSeconds =
    timerCfg && timerRuntime ? liveTimerDisplaySeconds(timerCfg, timerRuntime, now) : null;
  const timerState =
    timerCfg && timerRuntime ? effectiveTimerState(timerCfg, timerRuntime, now) : "idle";
  const clock = formatClock(now);

  const panelDefs: {
    id: PanelId;
    title: string;
    render: () => React.ReactNode;
  }[] = [
    {
      id: "current",
      title: payload?.isLive
        ? `Live — ${slide?.name ?? "slide"} (${(payload?.slideIndex ?? 0) + 1}/${payload?.slideCount ?? 0})`
        : "Live — nothing on output",
      render: () =>
        slide ? (
          <SlidePreview slide={slide} now={now} label="current slide" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-500">
            Go live to see the current slide
          </div>
        ),
    },
    {
      id: "next",
      title: payload?.nextSlide ? `Next — ${payload.nextSlide.name}` : "Next",
      render: () =>
        payload?.nextSlide ? (
          <SlidePreview slide={payload.nextSlide} now={now} label="next slide" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-500">
            End of presentation
          </div>
        ),
    },
    {
      id: "timer",
      title: timerCfg?.visible ? "Timer" : "Timer — not on this slide",
      render: () =>
        timerCfg?.visible && timerSeconds != null ? (
          <div
            className={`flex h-full items-center justify-center font-mono font-bold tabular-nums ${
              timerState === "finished"
                ? "text-red-400"
                : timerState === "paused"
                  ? "text-amber-300"
                  : timerState === "running"
                    ? "text-emerald-300"
                    : "text-neutral-300"
            }`}
            style={{ fontSize: "min(12vh, 9vw)" }}
          >
            {formatTimer(timerSeconds)}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-500">
            No timer on the live slide
          </div>
        ),
    },
    {
      id: "clock",
      title: "Clock",
      render: () => (
        <div
          className="flex h-full items-baseline justify-center gap-1 font-mono font-bold tabular-nums text-neutral-100"
          style={{ fontSize: "min(9vh, 7vw)" }}
        >
          {clock.time}
          <span style={{ fontSize: "0.5em" }}>{clock.meridiem}</span>
        </div>
      ),
    },
    {
      id: "notes",
      title: "Notes",
      render: () =>
        slide?.notes ? (
          <div className="h-full overflow-y-auto whitespace-pre-wrap p-2 text-sm leading-relaxed text-neutral-200">
            {slide.notes}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-neutral-500">
            No notes on this slide
          </div>
        ),
    },
  ];

  return (
    <div className="flex h-screen flex-col bg-neutral-950 text-neutral-100 select-none">
      {/* header bar */}
      <div className="flex items-center gap-3 border-b border-neutral-800 px-3 py-1.5">
        <span className="text-xs font-semibold tracking-wide text-neutral-300">
          Stage{displayStageName(payload)}
        </span>
        <div className="flex-1" />
        <label className="flex items-center gap-1.5 text-[11px] text-neutral-400">
          Layout
          <select
            value={presetName}
            onChange={(e) => applyPreset(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-[11px] text-neutral-200"
          >
            {Object.keys(PRESETS).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* panel canvas */}
      <div className="relative min-h-0 flex-1">
        {panelDefs.map(({ id, title, render }) => {
          const box = layout[id];
          if (!box || box.w < 0.02 || box.h < 0.02) return null;
          return (
            <div
              key={id}
              className="absolute flex flex-col overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900"
              style={{
                left: `calc(${box.x * 100}% + 4px)`,
                top: `calc(${box.y * 100}% + 4px)`,
                width: `calc(${box.w * 100}% - 8px)`,
                height: `calc(${box.h * 100}% - 8px)`,
              }}
            >
              <div
                className="flex shrink-0 cursor-move items-center border-b border-neutral-800 bg-neutral-900/80 px-2 py-1"
                onMouseDown={(e) => {
                  dragRef.current = {
                    id,
                    mode: "move",
                    startX: e.clientX,
                    startY: e.clientY,
                    box: { ...box },
                  };
                }}
              >
                <span className="truncate text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                  {title}
                </span>
              </div>
              <div className="relative min-h-0 flex-1">{render()}</div>
              <div
                className="absolute right-0 bottom-0 h-3.5 w-3.5 cursor-nwse-resize"
                style={{
                  background:
                    "linear-gradient(135deg, transparent 50%, rgb(82 82 82) 50%)",
                  borderBottomRightRadius: 8,
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  dragRef.current = {
                    id,
                    mode: "resize",
                    startX: e.clientX,
                    startY: e.clientY,
                    box: { ...box },
                  };
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function displayStageName(payload: LivePayload | null): string {
  if (!payload?.isLive) return " — idle";
  return payload.presentationName ? ` — ${payload.presentationName}` : "";
}
