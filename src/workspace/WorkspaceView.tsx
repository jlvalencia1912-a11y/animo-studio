import { useEffect, useState } from "react";
import { useEngineStore } from "../engine/store";
import type { Presentation } from "../engine/types";
import { TopToolbar } from "./TopToolbar";
import { SlideCanvas } from "./SlideCanvas";
import { Inspector } from "./Inspector";
import { SlideStrip } from "./SlideStrip";
import { usePanelSize } from "./usePanelSize";
import { useLiveBroadcast } from "./useLiveBroadcast";
import { applyBiblePatch } from "../engine/bibleScene";
import { BIBLE_VERSE_OBJECT_ID, BIBLE_REFERENCE_OBJECT_ID } from "../timer/types";
import { MediaDrawer } from "./MediaDrawer";

/** The Milestone B workspace: toolbar on top, canvas + inspector in the
 *  middle, slide strip along the bottom. */
export function WorkspaceView({ presentation }: { presentation: Presentation }) {
  const [mediaOpen, setMediaOpen] = useState(false);
  const selectedSlideId = useEngineStore((s) => s.selectedSlideId);
  const undo = useEngineStore((s) => s.undo);
  const redo = useEngineStore((s) => s.redo);
  const copySlide = useEngineStore((s) => s.copySlide);
  const pasteSlide = useEngineStore((s) => s.pasteSlide);

  useLiveBroadcast();

  const slide =
    presentation.slides.find((s) => s.id === selectedSlideId) ??
    presentation.slides[0];

  // keyboard shortcuts: undo/redo/copy/paste, scoped so typing in inputs
  // doesn't trigger them
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod && (e.key === "Delete" || e.key === "Backspace") && !typing) {
        // Delete removes objects outright; built-in scene elements
        // (title/timer/message/…) are structural, so they get hidden —
        // re-enable them from the slide inspector's Elements section.
        const st = useEngineStore.getState();
        const el = st.selectedElement;
        if (!el) return;
        const sl =
          presentation.slides.find((x) => x.id === st.selectedSlideId) ??
          presentation.slides[0];
        if (!sl) return;
        e.preventDefault();
        if (el.startsWith("object:")) {
          const id = el.slice(7);
          if (id === BIBLE_VERSE_OBJECT_ID || id === BIBLE_REFERENCE_OBJECT_ID) {
            // Bible objects are structural — deleting them would break the
            // verse-sync pipeline, so Delete hides instead of removing.
            st.mutateSlide(presentation.id, sl.id, (cur) => ({
              objects: cur.objects.map((o) => (o.id === id ? { ...o, visible: false } : o)),
            }));
          } else {
            st.mutateSlide(presentation.id, sl.id, (cur) => ({
              objects: cur.objects.filter((o) => o.id !== id),
            }));
          }
        } else if (el === "bible") {
          st.mutateSlide(presentation.id, sl.id, (cur) => applyBiblePatch(cur, { visible: false }));
        } else {
          st.mutateSlide(presentation.id, sl.id, (cur) => {
            const cfg = (cur as unknown as Record<string, unknown>)[el] as
              | { visible?: boolean }
              | undefined;
            if (!cfg || typeof cfg !== "object" || !("visible" in cfg)) return {};
            return { [el]: { ...cfg, visible: false } } as never;
          });
        }
        st.selectElement(null);
        return;
      }
      // Slide advancement — the keys presentation remotes send. Clickers
      // variously emulate arrows, PageUp/PageDown, or space, so cover them
      // all; they drive the LIVE slide, not the editing selection.
      if (!mod && !typing && useEngineStore.getState().live.isLive) {
        const st = useEngineStore.getState();
        if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
          e.preventDefault();
          st.liveNext();
          return;
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") {
          e.preventDefault();
          st.livePrev();
          return;
        }
      }
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey && !typing) {
        e.preventDefault();
        undo();
      } else if ((k === "z" && e.shiftKey) || (k === "y" && !typing)) {
        if (typing) return;
        e.preventDefault();
        redo();
      } else if (k === "c" && !typing) {
        const sel = useEngineStore.getState().selectedSlideId;
        if (sel) {
          e.preventDefault();
          copySlide(presentation.id, sel);
        }
      } else if (k === "v" && !typing) {
        e.preventDefault();
        pasteSlide(presentation.id, useEngineStore.getState().selectedSlideId ?? undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, copySlide, pasteSlide, presentation]);

  const inspectorPanel = usePanelSize("inspector-width", 256, 200, 480);
  const stripPanel = usePanelSize("strip-height", 128, 96, 320);

  if (!slide) return null;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <TopToolbar
        presentation={presentation}
        mediaOpen={mediaOpen}
        onToggleMedia={() => setMediaOpen((v) => !v)}
      />
      <div className="flex min-h-0 flex-1">
        {mediaOpen && <MediaDrawer onClose={() => setMediaOpen(false)} />}
        <SlideCanvas presentationId={presentation.id} slide={slide} />
        <div
          {...inspectorPanel.handleProps("x", -1)}
          className="w-1 shrink-0 cursor-col-resize bg-transparent transition hover:bg-accent/40"
          title="Drag to resize inspector"
        />
        <Inspector presentationId={presentation.id} slide={slide} width={inspectorPanel.size} />
      </div>
      <div
        {...stripPanel.handleProps("y", -1)}
        className="h-1 shrink-0 cursor-row-resize bg-transparent transition hover:bg-accent/40"
        title="Drag to resize slide strip"
      />
      <SlideStrip presentation={presentation} height={stripPanel.size} />
    </div>
  );
}
