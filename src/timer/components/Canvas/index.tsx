import { useRef, useState, useCallback, useEffect } from "react";
import { BackgroundRenderer } from "./BackgroundRenderer";
import { TimerOverlay } from "./TimerOverlay";
import { MessageOverlay } from "./MessageOverlay";
import { TitleOverlay } from "./TitleOverlay";
import { ClockOverlay } from "./ClockOverlay";
import { ObjectOverlay } from "./ObjectOverlay";
import { MediaPanel } from "./MediaPanel";
import { SongOverlay } from "./SongOverlay";
import { ResizableOverlay } from "./ResizableOverlay";
import { useAppStore } from "../../store";

export function PresentationCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1152, height: 648 });
  const [dragging, setDragging] = useState<{
    id: string;
    type: "timer" | "clock" | "object";
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    initials?: Record<string, { x: number; y: number }>;
  } | null>(null);

  const {
    presets,
    editor,
    remainingSeconds,
    now,
    updateTimer,
    updateMessage,
    updateTitle,
    updateMedia,
    updateClock,
    updateSong,
    updateObject,
    setSelectedObject,
    toggleObjectSelection,
    clearObjectSelection,
    nudgeSelectedObjects,
    deleteSelectedObjects,
    duplicateSelectedObjects,
  } = useAppStore();

  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const isPresentationMode = editor.presentationMode;

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPresentationMode) return;
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;
      if (isTyping) return;

      const fast = e.shiftKey ? 0.02 : 0.005;
      if (editor.selectedObjectIds.length > 0) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          nudgeSelectedObjects(-fast, 0);
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          nudgeSelectedObjects(fast, 0);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          nudgeSelectedObjects(0, -fast);
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          nudgeSelectedObjects(0, fast);
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteSelectedObjects();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
          e.preventDefault();
          duplicateSelectedObjects();
          return;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isPresentationMode,
    editor.selectedObjectIds,
    nudgeSelectedObjects,
    deleteSelectedObjects,
    duplicateSelectedObjects,
  ]);

  const handleMouseDown = useCallback(
    (type: "timer" | "clock" | "object", id?: string) =>
      (e: React.MouseEvent) => {
        if (isPresentationMode) return;
        e.preventDefault();
        e.stopPropagation();

        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;

        if (type === "object" && id) {
          const obj = preset.objects.find((o) => o.id === id);
          if (obj && (obj as any).locked) return;

          if (e.ctrlKey || e.metaKey) {
            toggleObjectSelection(id);
          } else if (!editor.selectedObjectIds.includes(id)) {
            setSelectedObject(id);
          }

          const selectedIds = editor.selectedObjectIds.includes(id)
            ? editor.selectedObjectIds
            : [id];
          const initials: Record<string, { x: number; y: number }> = {};
          for (const selectedId of selectedIds) {
            const o = preset.objects.find((x) => x.id === selectedId);
            if (o) initials[selectedId] = { x: o.x, y: o.y };
          }

          setDragging({
            id,
            type,
            startX: e.clientX,
            startY: e.clientY,
            initialX: (obj?.x ?? 0.5) * rect.width,
            initialY: (obj?.y ?? 0.5) * rect.height,
            initials,
          });
          return;
        }

        const item =
          type === "timer"
            ? preset.timer.position
            : type === "clock"
              ? preset.clock.position
              : undefined;
        if (!item) return;
        setDragging({
          id: id || type,
          type,
          startX: e.clientX,
          startY: e.clientY,
          initialX: item.x * rect.width,
          initialY: item.y * rect.height,
        });
      },
    [isPresentationMode, preset, editor.selectedObjectIds, setSelectedObject, toggleObjectSelection],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!dragging || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dx = e.clientX - dragging.startX;
      const dy = e.clientY - dragging.startY;

      if (dragging.type === "timer") {
        const newX = dragging.initialX + dx;
        const newY = dragging.initialY + dy;
        updateTimer({
          position: {
            x: Math.max(0, Math.min(1, newX / rect.width)),
            y: Math.max(0, Math.min(1, newY / rect.height)),
          },
        });
      } else if (dragging.type === "clock") {
        const newX = dragging.initialX + dx;
        const newY = dragging.initialY + dy;
        updateClock({
          position: {
            x: Math.max(0, Math.min(1, newX / rect.width)),
            y: Math.max(0, Math.min(1, newY / rect.height)),
          },
        });
      } else if (dragging.type === "object" && dragging.initials) {
        for (const [sid, pos] of Object.entries(dragging.initials)) {
          const newX = pos.x * rect.width + dx;
          const newY = pos.y * rect.height + dy;
          updateObject(sid, {
            x: Math.max(0, Math.min(1, newX / rect.width)),
            y: Math.max(0, Math.min(1, newY / rect.height)),
          });
        }
      }
    },
    [dragging, updateTimer, updateClock, updateObject],
  );

  const handleMouseUp = useCallback(() => {
    setDragging(null);
  }, []);

  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (isPresentationMode || e.defaultPrevented) return;
      clearObjectSelection();
    },
    [isPresentationMode, clearObjectSelection],
  );

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden rounded-2xl"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onMouseDown={handleCanvasMouseDown}
    >
      <BackgroundRenderer background={preset.background} />

      <div
        className="absolute"
        style={{ inset: 0, cursor: dragging ? "grabbing" : "default" }}
      >
        {preset.timer.visible && (
          <div
            className={isPresentationMode ? "" : "hover:outline hover:outline-1 hover:outline-sky-500/50"}
            style={{
              position: "absolute",
              left: (preset.timer.position.x - preset.timer.size.width / 2) * size.width,
              top: (preset.timer.position.y - preset.timer.size.height / 2) * size.height,
              width: preset.timer.size.width * size.width,
              height: preset.timer.size.height * size.height,
              overflow: "visible",
            }}
            onMouseDown={handleMouseDown("timer")}
          >
            <TimerOverlay
              config={preset.timer}
              remainingSeconds={remainingSeconds}
              containerWidth={size.width}
              containerHeight={size.height}
              preview={!isPresentationMode}
            />
          </div>
        )}

        {preset.message.visible && (
          <ResizableOverlay
            position={preset.message.position}
            size={preset.message.size}
            containerWidth={size.width}
            containerHeight={size.height}
            isPresentationMode={isPresentationMode}
            onUpdate={(patch) => updateMessage(patch)}
            preview={!isPresentationMode}
          >
            <MessageOverlay
              config={preset.message}
              remainingSeconds={remainingSeconds}
              now={now}
              containerWidth={size.width}
              containerHeight={size.height}
              preview={!isPresentationMode}
            />
          </ResizableOverlay>
        )}

        {preset.title.visible && (
          <ResizableOverlay
            position={preset.title.position}
            size={preset.title.size}
            containerWidth={size.width}
            containerHeight={size.height}
            isPresentationMode={isPresentationMode}
            onUpdate={(patch) => updateTitle(patch)}
            preview={!isPresentationMode}
          >
            <TitleOverlay
              config={preset.title}
              containerWidth={size.width}
              containerHeight={size.height}
              preview={!isPresentationMode}
            />
          </ResizableOverlay>
        )}

        {preset.clock.enabled && preset.clock.visible && (
          <div
            className={isPresentationMode ? "" : "hover:outline hover:outline-1 hover:outline-yellow-500/50"}
            style={{
              position: "absolute",
              left: (preset.clock.position.x - preset.clock.size.width / 2) * size.width,
              top: (preset.clock.position.y - preset.clock.size.height / 2) * size.height,
              width: preset.clock.size.width * size.width,
              height: preset.clock.size.height * size.height,
              overflow: "visible",
            }}
            onMouseDown={handleMouseDown("clock")}
          >
            <ClockOverlay
              config={preset.clock}
              now={now}
              containerWidth={size.width}
              containerHeight={size.height}
              preview={!isPresentationMode}
            />
          </div>
        )}

        {preset.media.enabled && (preset.media.file || preset.media.path) && (
          <MediaPanel
            media={preset.media}
            containerWidth={size.width}
            containerHeight={size.height}
            isPresentationMode={isPresentationMode}
            onUpdate={updateMedia}
          />
        )}

        {preset.song.visible && (
          <ResizableOverlay
            position={preset.song.position}
            size={preset.song.size}
            containerWidth={size.width}
            containerHeight={size.height}
            isPresentationMode={isPresentationMode}
            onUpdate={(patch) => updateSong(patch)}
            preview={!isPresentationMode}
          >
            <SongOverlay
              config={preset.song}
              containerWidth={size.width}
              containerHeight={size.height}
              preview={!isPresentationMode}
            />
          </ResizableOverlay>
        )}

        {preset.objects.map((object) => (
          <div
            key={object.id}
            data-object-id={object.id}
            onMouseDown={handleMouseDown("object", object.id)}
          >
            <ObjectOverlay
              object={object}
              selected={editor.selectedObjectIds.includes(object.id)}
              containerWidth={size.width}
              containerHeight={size.height}
              onUpdate={updateObject}
              preview={isPresentationMode}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
