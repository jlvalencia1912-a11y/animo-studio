// Media drawer — the player's library surfaced inside the presentation
// workspace, so media can be placed on slides without leaving Present.
// Dragging uses pointer events (HTML5 DnD is unreliable in Tauri webviews);
// drop targets are hit-tested via data attributes on strip thumbs + canvas.
import { useMemo, useRef, useState } from "react";
import { Film, Image as ImageIcon, Music, Plus, X, Search } from "lucide-react";
import { useAppStore } from "../store";
import { isVideoPath, isImagePath, isAudioPath, type Track } from "../types";
import { useEngineStore } from "../engine/store";

interface DragState {
  track: Track;
  x: number;
  y: number;
  active: boolean;
}

export function MediaDrawer({ onClose }: { onClose: () => void }) {
  const tracks = useAppStore((s) => s.tracks);
  const [query, setQuery] = useState("");
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const presentation = useEngineStore((s) =>
    s.presentations.find((p) => p.id === s.activePresentationId),
  );
  const selectedSlideId = useEngineStore((s) => s.selectedSlideId);
  const mutateSlide = useEngineStore((s) => s.mutateSlide);
  const addSlideFromMedia = useEngineStore((s) => s.addSlideFromMedia);

  const media = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks
      .filter((t) => isVideoPath(t.path) || isImagePath(t.path) || isAudioPath(t.path))
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.fileName.toLowerCase().includes(q))
      .slice(0, 200);
  }, [tracks, query]);

  const assignToSlide = (track: Track, slideId: string) => {
    if (!presentation) return;
    const slide = presentation.slides.find((x) => x.id === slideId);
    if (!slide) return;
    const video = isVideoPath(track.path);
    mutateSlide(presentation.id, slideId, (draft) => ({
      media: {
        ...draft.media,
        path: track.path,
        file: undefined,
        fileType: video ? ("video" as const) : isAudioPath(track.path) ? ("audio" as const) : ("image" as const),
        enabled: true,
        visible: true,
        autoplay: video,
      },
    }));
  };

  const createSlide = (track: Track) => {
    if (!presentation) return;
    addSlideFromMedia(presentation.id, track.path, isVideoPath(track.path) ? "video" : isAudioPath(track.path) ? "audio" : "image", track.title || track.fileName, selectedSlideId ?? undefined);
  };

  const startDrag = (track: Track, e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    dragRef.current = { track, x: startX, y: startY, active: false };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.active && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
        d.active = true;
      }
      d.x = ev.clientX;
      d.y = ev.clientY;
      if (d.active) setDrag({ ...d });
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d?.active) return;
      // hit-test: strip thumbnails carry data-slide-id, canvas data-media-drop
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const slideEl = el?.closest("[data-slide-id]") as HTMLElement | null;
      if (slideEl?.dataset.slideId) {
        assignToSlide(track, slideEl.dataset.slideId);
        return;
      }
      const canvasEl = el?.closest("[data-media-drop]") as HTMLElement | null;
      if (canvasEl && selectedSlideId) {
        assignToSlide(track, selectedSlideId);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div data-media-drawer className="flex h-full w-56 shrink-0 flex-col border-r border-border bg-surface">
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <span className="flex-1 text-xs font-semibold text-foreground">Media Library</span>
        <button onClick={onClose} className="rounded p-0.5 text-muted-foreground hover:bg-surface-hover hover:text-foreground">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-1 border-b border-border px-2 py-1">
        <Search className="h-3 w-3 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search media…"
          className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
      <div className="flex-1 overflow-y-auto p-1">
        {media.length === 0 && (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            No media in the library yet — drop files onto the canvas or add them in the Media module.
          </p>
        )}
        {media.map((t) => (
          <div
            key={t.id}
            onPointerDown={(e) => startDrag(t, e)}
            className="group mb-0.5 flex cursor-grab items-center gap-1.5 rounded px-1.5 py-1 hover:bg-surface-hover active:cursor-grabbing"
            title="Drag onto a slide or the canvas — or use + for a new slide"
          >
            {isVideoPath(t.path) ? (
              <Film className="h-3.5 w-3.5 shrink-0 text-accent" />
            ) : isAudioPath(t.path) ? (
              <Music className="h-3.5 w-3.5 shrink-0 text-warning" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-success" />
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">{t.title || t.fileName}</span>
            <button
              title="Create new slide from this media"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                createSlide(t);
              }}
              className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 transition hover:bg-accent/20 hover:text-accent group-hover:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
      <div className="border-t border-border px-2 py-1 text-[10px] text-muted-foreground">
        Drag onto a slide thumbnail or the canvas. + creates a new slide. You can also drop files from Finder straight onto slides.
      </div>
      {drag?.active && (
        <div
          className="pointer-events-none fixed z-50 flex items-center gap-1 rounded bg-accent px-2 py-1 text-[11px] font-medium text-accent-foreground shadow-lg"
          style={{ left: drag.x + 12, top: drag.y + 8 }}
        >
          {isVideoPath(drag.track.path) ? <Film className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
          {drag.track.title || drag.track.fileName}
        </div>
      )}
    </div>
  );
}
