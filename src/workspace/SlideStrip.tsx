import { useState } from "react";
import { Plus, Copy, Trash2, ClipboardPaste, ClipboardCopy } from "lucide-react";
import { PresentationView } from "../timer/components/PresentationView";
import { useEngineStore } from "../engine/store";
import type { Presentation } from "../engine/types";
import { slideToPresentationState } from "./sceneUtils";

const THUMB_W = 144;
const THUMB_H = 81; // 16:9

/** Bottom slide strip: live-rendered thumbnails, click to select,
 *  drag to reorder, add/duplicate/delete/copy/paste. */
export function SlideStrip({ presentation }: { presentation: Presentation }) {
  const {
    selectedSlideId,
    setSelectedSlide,
    selectElement,
    addSlide,
    duplicateSlide,
    deleteSlide,
    reorderSlides,
    copySlide,
    pasteSlide,
    slideClipboard,
  } = useEngineStore();
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  return (
    <div className="flex h-32 shrink-0 flex-col border-t border-border bg-surface">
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
      </div>

      <div className="flex flex-1 items-center gap-2 overflow-x-auto px-2 py-1.5">
        {presentation.slides.map((slide, i) => {
          const selected = slide.id === selectedSlideId;
          return (
            <div
              key={slide.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/animo-slide-index", String(i));
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("text/animo-slide-index")) {
                  e.preventDefault();
                  setDropIndex(i);
                }
              }}
              onDragLeave={() => setDropIndex((d) => (d === i ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                const from = parseInt(e.dataTransfer.getData("text/animo-slide-index"), 10);
                if (!isNaN(from) && from !== i) reorderSlides(presentation.id, from, i);
                setDropIndex(null);
              }}
              onDragEnd={() => setDropIndex(null)}
              onClick={() => {
                setSelectedSlide(slide.id);
                selectElement(null);
              }}
              className={`relative shrink-0 cursor-pointer overflow-hidden rounded-md border-2 transition ${
                selected
                  ? "border-accent shadow-lg"
                  : dropIndex === i
                    ? "border-warning"
                    : "border-border hover:border-accent/50"
              }`}
              style={{ width: THUMB_W, height: THUMB_H }}
              title={slide.name || `Slide ${i + 1}`}
            >
              <div className="pointer-events-none absolute inset-0">
                <PresentationView
                  state={slideToPresentationState(slide)}
                  containerWidth={THUMB_W}
                  containerHeight={THUMB_H}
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
