import { useEffect, useRef, useState, useCallback } from "react";
import { PresentationView } from "../timer/components/PresentationView";
import { useEngineStore } from "../engine/store";
import type { Slide } from "../engine/types";
import {
  sceneElements,
  slideToPresentationState,
  boxPatch,
  fontScalePatch,
  elementFontSize,
  type SceneElementKey,
} from "./sceneUtils";

interface DragState {
  key: SceneElementKey;
  mode: "move" | "resize";
  startMouseX: number;
  startMouseY: number;
  startBox: { left: number; top: number; width: number; height: number };
  startFontSize: number | null;
}

/** Interactive slide editor: renders the scene with the existing
 *  PresentationView (WYSIWYG) and layers transparent interaction boxes on
 *  top for select / drag-move / resize. Edits write straight into the
 *  engine store — which is also the autosave. */
export function SlideCanvas({
  presentationId,
  slide,
}: {
  presentationId: string;
  slide: Slide;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ width: 960, height: 540, x: 0, y: 0 });
  const [drag, setDrag] = useState<DragState | null>(null);

  const selectedElement = useEngineStore((s) => s.selectedElement);
  const selectElement = useEngineStore((s) => s.selectElement);
  const mutateSlide = useEngineStore((s) => s.mutateSlide);
  const snapshot = useEngineStore((s) => s.snapshot);

  // Measure the wrapper and fit a 16:9 stage inside it.
  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const pad = 24;
      const availW = Math.max(100, rect.width - pad * 2);
      const availH = Math.max(100, rect.height - pad * 2);
      let w = availW;
      let h = (w * 9) / 16;
      if (h > availH) {
        h = availH;
        w = (h * 16) / 9;
      }
      setStage({
        width: Math.round(w),
        height: Math.round(h),
        x: Math.round((rect.width - w) / 2),
        y: Math.round((rect.height - h) / 2),
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const applyBox = useCallback(
    (key: SceneElementKey, box: { left: number; top: number; width: number; height: number }) => {
      mutateSlide(presentationId, slide.id, (sl) => boxPatch(sl, key, box), {
        undoable: false,
      });
    },
    [mutateSlide, presentationId, slide.id],
  );

  const applyFontScale = useCallback(
    (key: SceneElementKey, scale: number, startFontSize: number) => {
      mutateSlide(
        presentationId,
        slide.id,
        (sl) => fontScalePatch(sl, key, scale, startFontSize),
        { undoable: false },
      );
    },
    [mutateSlide, presentationId, slide.id],
  );

  // refs so the window-level drag effect always calls the latest version
  const mutateRef = useRef(applyBox);
  const fontScaleRef = useRef(applyFontScale);
  mutateRef.current = applyBox;
  fontScaleRef.current = applyFontScale;

  // Drag tracking on window so leaving the stage mid-drag doesn't stick.
  useEffect(() => {
    if (!drag) return;
    // Undo history is pushed lazily on the first real movement — a plain
    // click that never drags must not pollute the undo stack.
    let snapshotted = false;
    const onMove = (e: MouseEvent) => {
      const dxPx = e.clientX - drag.startMouseX;
      const dyPx = e.clientY - drag.startMouseY;
      if (!snapshotted && Math.hypot(dxPx, dyPx) > 2) {
        snapshot();
        snapshotted = true;
      }
      if (!snapshotted) return;
      const dx = dxPx / stage.width;
      const dy = dyPx / stage.height;
      const b = drag.startBox;
      if (drag.mode === "move") {
        mutateRef.current(drag.key, {
          left: b.left + dx,
          top: b.top + dy,
          width: b.width,
          height: b.height,
        });
      } else {
        const width = Math.max(0.03, b.width + dx);
        const height = Math.max(0.03, b.height + dy);
        mutateRef.current(drag.key, { left: b.left, top: b.top, width, height });
        // ProPresenter feel: the text grows with the box
        if (drag.startFontSize != null) {
          fontScaleRef.current(drag.key, width / b.width, drag.startFontSize);
        }
      }
    };
    const onUp = () => setDrag(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [drag, stage.width, stage.height, applyBox, snapshot]);

  const boxes = sceneElements(slide);
  const state = slideToPresentationState(slide);

  return (
    <div ref={wrapRef} data-media-drop className="relative min-h-0 flex-1 overflow-hidden bg-black/40">
      <div
        className="absolute overflow-hidden rounded-lg border border-border shadow-2xl"
        style={{
          left: stage.x,
          top: stage.y,
          width: stage.width,
          height: stage.height,
        }}
        onMouseDown={() => selectElement(null)}
      >
        {/* read-only WYSIWYG scene render */}
        <div className="pointer-events-none absolute inset-0">
          <PresentationView
            state={state}
            containerWidth={stage.width}
            containerHeight={stage.height}
            muteMedia
            mediaControls={false}
            renderBackground
          />
        </div>

        {/* interaction layer */}
        {boxes.map((b) => {
          const selected = selectedElement === b.key;
          return (
            <div
              key={b.key}
              className={`absolute cursor-move touch-none ${
                selected ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-accent/60"
              }`}
              style={{
                left: b.left * stage.width,
                top: b.top * stage.height,
                width: Math.max(12, b.width * stage.width),
                height: Math.max(12, b.height * stage.height),
              }}
              title={b.label}
              onMouseDown={(e) => {
                e.stopPropagation();
                selectElement(b.key);
                setDrag({
                  key: b.key,
                  mode: "move",
                  startMouseX: e.clientX,
                  startMouseY: e.clientY,
                  startBox: { left: b.left, top: b.top, width: b.width, height: b.height },
                  startFontSize: elementFontSize(slide, b.key),
                });
              }}
            >
              {selected && (
                <>
                  <span className="absolute -top-5 left-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
                    {b.label}
                  </span>
                  <span
                    className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-accent bg-white"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setDrag({
                        key: b.key,
                        mode: "resize",
                        startMouseX: e.clientX,
                        startMouseY: e.clientY,
                        startBox: { left: b.left, top: b.top, width: b.width, height: b.height },
                        startFontSize: elementFontSize(slide, b.key),
                      });
                    }}
                  />
                </>
              )}
            </div>
          );
        })}

      </div>
    </div>
  );
}
