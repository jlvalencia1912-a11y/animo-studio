import { Undo2, Redo2, Check, Type } from "lucide-react";
import { uid } from "../engine/types";
import { DEFAULT_TEXT_BOX } from "../timer/types";
import { useEngineStore as useEngine } from "../engine/store";
import { useEngineStore } from "../engine/store";
import type { Presentation } from "../engine/types";

/** Workspace toolbar: presentation switcher, undo/redo, autosave status.
 *  Output selector / Apply / Live indicator land in Milestone C with the
 *  audience output — no dead buttons before then. */
export function TopToolbar({ presentation }: { presentation: Presentation }) {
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

      <div className="flex-1" />

      <span className="flex items-center gap-1 text-[11px] text-muted-foreground" title="Every edit is saved automatically">
        <Check className="h-3.5 w-3.5 text-success" />
        Auto-saved
      </span>
    </div>
  );
}
