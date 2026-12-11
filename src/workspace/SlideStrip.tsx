import { useEffect, useRef, useState } from "react";
import { Plus, Copy, Trash2, ClipboardPaste, ClipboardCopy, Timer, FileInput } from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { importPowerPoint, importPdf } from "../engine/powerpoint";
import { PresentationView } from "../timer/components/PresentationView";
import { useEngineStore } from "../engine/store";
import type { Presentation } from "../engine/types";
import { slideToPresentationState } from "./sceneUtils";

const THUMB_W = 144;
const THUMB_H = 81; // 16:9
const GAP = 8;

interface StripDrag {
  from: number;
  startX: number;
  active: boolean;
  target: number | null;
}

/** Bottom slide strip: live-rendered thumbnails, click to select,
 *  drag horizontally to reorder (pointer-based — HTML5 drag-and-drop is
 *  unreliable inside a Tauri webview with OS file-drop enabled). */
export function SlideStrip({ presentation, height = 128 }: { presentation: Presentation; height?: number }) {
  const {
    selectedSlideId,
    setSelectedSlide,
    selectElement,
    addSlide,
    addTimerSlide,
    duplicateSlide,
    deleteSlide,
    reorderSlides,
    copySlide,
    pasteSlide,
    slideClipboard,
    goLive,
    liveGoTo,
  } = useEngineStore();
  const livePresentationId = useEngineStore((s) => s.live.presentationId);
  const liveIsLive = useEngineStore((s) => s.live.isLive);
  const [drag, setDrag] = useState<StripDrag | null>(null);
  const [timerMenuOpen, setTimerMenuOpen] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);

  const runImport = async () => {
    const picked = await open({
      multiple: false,
      filters: [
        { name: "PowerPoint or PDF", extensions: ["pptx", "ppt", "odp", "pdf"] },
      ],
    });
    if (typeof picked !== "string") return;
    const isPdf = /\.pdf$/i.test(picked);
    setImporting(isPdf ? "Importing PDF…" : "Converting PowerPoint…");
    try {
      const count = isPdf
        ? await importPdf(presentation.id, picked)
        : await importPowerPoint(presentation.id, picked, (done, total) =>
            setImporting(`Rendering slide ${done}/${total}…`),
          );
      setImporting(null);
      if (!count) setImporting("No slides imported");
    } catch (err) {
      setImporting(String(err).slice(0, 120));
      // leave the error visible — the user needs to read it; cleared on next try
    }
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<StripDrag | null>(null);
  dragRef.current = drag;
  // mouseup clears the drag state before the click event fires, so click
  // suppression after a reorder gesture needs its own ref
  const suppressClick = useRef(false);

  // window-level move/up tracking for the reorder gesture
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      const strip = scrollRef.current;
      if (!d || !strip) return;
      const dist = Math.abs(e.clientX - d.startX);
      if (!d.active && dist < 6) return;
      const rect = strip.getBoundingClientRect();
      const x = e.clientX - rect.left + strip.scrollLeft - 8; // 8 = px-2 padding
      const slot = Math.max(
        0,
        Math.min(presentation.slides.length - 1, Math.floor(x / (THUMB_W + GAP))),
      );
      setDrag({ ...d, active: true, target: slot });
    };
    const onUp = () => {
      const d = dragRef.current;
      if (d?.active && d.target != null && d.target !== d.from) {
        reorderSlides(presentation.id, d.from, d.target);
      }
      suppressClick.current = !!d?.active;
      setDrag(null);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [drag != null, presentation.id, presentation.slides.length, reorderSlides]);

  return (
    <div className="flex w-full min-w-0 shrink-0 flex-col overflow-hidden border-t border-border bg-surface select-none" style={{ height }}>
      <div className="flex items-center gap-1 border-b border-border px-2 py-1">
        <span className="mr-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Slides
        </span>
        <button
          title="Add slide"
          onClick={() => addSlide(presentation.id, selectedSlideId ?? undefined)}
          className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <div className="relative">
          <button
            title="Add timer slide"
            onClick={() => setTimerMenuOpen((v) => !v)}
            className={`rounded p-1 transition hover:bg-surface-hover hover:text-foreground ${
              timerMenuOpen ? "bg-surface-hover text-foreground" : "text-muted-foreground"
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
          </button>
          {timerMenuOpen && (
            <div className="absolute left-0 top-6 z-30 w-32 overflow-hidden rounded-lg border border-border bg-surface-elevated py-1 shadow-xl">
              {(
                [
                  ["countdown", "Countdown"],
                  ["countup", "Count up"],
                  ["break", "Break timer"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => {
                    addTimerSlide(presentation.id, mode, selectedSlideId ?? undefined);
                    setTimerMenuOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-foreground transition hover:bg-surface-hover"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          title="Duplicate slide"
          disabled={!selectedSlideId}
          onClick={() => selectedSlideId && duplicateSlide(presentation.id, selectedSlideId)}
          className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-30"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          title="Copy slide"
          disabled={!selectedSlideId}
          onClick={() => selectedSlideId && copySlide(presentation.id, selectedSlideId)}
          className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-30"
        >
          <ClipboardCopy className="h-3.5 w-3.5" />
        </button>
        <button
          title="Paste slide"
          disabled={!slideClipboard}
          onClick={() => pasteSlide(presentation.id, selectedSlideId ?? undefined)}
          className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-30"
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
        </button>
        <button
          title="Delete slide"
          disabled={!selectedSlideId || presentation.slides.length <= 1}
          onClick={() => selectedSlideId && deleteSlide(presentation.id, selectedSlideId)}
          className="rounded p-1 text-muted-foreground transition hover:bg-danger/20 hover:text-danger disabled:opacity-30"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        <span className="mx-0.5 h-3.5 w-px bg-border" />
        <button
          title="Import PowerPoint or PDF — each page becomes a slide"
          onClick={runImport}
          disabled={!!importing}
          className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
        >
          <FileInput className="h-3.5 w-3.5" />
          Import
        </button>
        {importing && (
          <span className="ml-1 max-w-64 truncate text-[10px] text-muted-foreground">
            {importing}
          </span>
        )}
        {drag?.active && (
          <span className="ml-2 text-[10px] text-muted-foreground">
            release to move slide {drag.from + 1} to position {(drag.target ?? drag.from) + 1}
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        className="flex flex-1 items-center gap-2 overflow-x-auto px-2 py-1.5"
        onWheel={(e) => {
          const el = scrollRef.current;
          if (!el) return;
          // Vertical wheel drives horizontal scrolling here — the strip is
          // the one place where sideways travel is the primary axis, and
          // most mice can't produce horizontal deltas on their own.
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            el.scrollLeft += e.deltaY;
            e.preventDefault();
          }
        }}
      >
        {presentation.slides.map((slide, i) => {
          const selected = slide.id === selectedSlideId;
          const isDropTarget = drag?.active && drag.target === i && drag.target !== drag.from;
          const isDragged = drag?.active && drag.from === i;
          return (
            <div
              key={slide.id}
              data-slide-id={slide.id}
              onMouseDown={(e) => {
                e.preventDefault();
                setDrag({ from: i, startX: e.clientX, active: false, target: null });
              }}
              onClick={() => {
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                setSelectedSlide(slide.id);
                selectElement(null);
              }}
              onDoubleClick={() => {
                // Fire this slide live. Mid-song this is how the operator
                // swaps what's underneath the lyric banner — the overlay
                // rides over the change (FOLLOW PRESENT).
                if (liveIsLive && livePresentationId === presentation.id) {
                  liveGoTo(i);
                } else {
                  setSelectedSlide(slide.id);
                  goLive();
                }
              }}
              className={`relative shrink-0 cursor-grab overflow-hidden rounded-md border-2 transition ${
                isDropTarget
                  ? "border-warning"
                  : selected
                    ? "border-accent shadow-lg"
                    : "border-border hover:border-accent/50"
              } ${isDragged ? "opacity-40" : ""}`}
              style={{ width: THUMB_W, height: THUMB_H }}
              title={`${slide.name || `Slide ${i + 1}`} — double-click to send live`}
            >
              <div className="pointer-events-none absolute inset-0">
                <PresentationView
                  state={slideToPresentationState(slide)}
                  containerWidth={THUMB_W}
                  containerHeight={THUMB_H}
                  muteMedia
                  mediaControls={false}
                  renderBackground
                />
              </div>
              <span className="absolute bottom-0.5 left-1 rounded bg-black/60 px-1 text-[9px] font-medium tabular-nums text-white">
                {i + 1}
              </span>
            </div>
          );
        })}
        <button
          onClick={() => addSlide(presentation.id, selectedSlideId ?? undefined)}
          title="Add slide"
          className="flex shrink-0 items-center justify-center rounded-md border-2 border-dashed border-border text-muted-foreground transition hover:border-accent hover:text-accent"
          style={{ width: THUMB_W / 2, height: THUMB_H }}
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
