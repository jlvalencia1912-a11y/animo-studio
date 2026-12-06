import { useRef, useCallback, type ReactNode } from "react";
import type { Position, Size } from "../../types";

interface ResizableConfig {
  position: Position;
  size: Size;
}

interface ResizableOverlayProps {
  position: Position;
  size: Size;
  containerWidth: number;
  containerHeight: number;
  isPresentationMode: boolean;
  onUpdate: (patch: Partial<ResizableConfig>) => void;
  children: ReactNode;
  className?: string;
  preview?: boolean;
  locked?: boolean;
}

export function ResizableOverlay({
  position,
  size,
  containerWidth,
  containerHeight,
  isPresentationMode,
  onUpdate,
  children,
  className,
  preview,
  locked,
}: ResizableOverlayProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const left = (position.x - size.width / 2) * containerWidth;
  const top = (position.y - size.height / 2) * containerHeight;
  const width = size.width * containerWidth;
  const height = size.height * containerHeight;

  const handleStyle: React.CSSProperties = {
    position: "absolute",
    width: 10,
    height: 10,
    background: "#38bdf8",
    borderRadius: 2,
    zIndex: 30,
  };

  const startDrag = useCallback(
    (e: React.MouseEvent) => {
      if (isPresentationMode || locked || !wrapperRef.current) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const initialLeft = left;
      const initialTop = top;

      const handleMove = (moveEvent: MouseEvent) => {
        if (!wrapperRef.current) return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        wrapperRef.current.style.left = `${initialLeft + dx}px`;
        wrapperRef.current.style.top = `${initialTop + dy}px`;
      };

      const handleUp = (upEvent: MouseEvent) => {
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleUp);
        const dx = upEvent.clientX - startX;
        const dy = upEvent.clientY - startY;
        const newLeft = initialLeft + dx;
        const newTop = initialTop + dy;
        onUpdate({
          position: {
            x: (newLeft + width / 2) / containerWidth,
            y: (newTop + height / 2) / containerHeight,
          },
        });
      };

      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleUp);
    },
    [isPresentationMode, locked, left, top, width, height, containerWidth, containerHeight, onUpdate],
  );

  const startResize = useCallback(
    (e: React.MouseEvent) => {
      if (isPresentationMode || locked || !wrapperRef.current) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const initialLeft = left;
      const initialTop = top;
      const initialWidth = width;
      const initialHeight = height;

      const handleMove = (moveEvent: MouseEvent) => {
        if (!wrapperRef.current) return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        const newWidth = Math.max(40, initialWidth + dx);
        const newHeight = Math.max(40, initialHeight + dy);
        wrapperRef.current.style.width = `${newWidth}px`;
        wrapperRef.current.style.height = `${newHeight}px`;
      };

      const handleUp = (upEvent: MouseEvent) => {
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleUp);
        const dx = upEvent.clientX - startX;
        const dy = upEvent.clientY - startY;
        const newWidth = Math.max(40, initialWidth + dx);
        const newHeight = Math.max(40, initialHeight + dy);
        onUpdate({
          size: {
            width: newWidth / containerWidth,
            height: newHeight / containerHeight,
          },
          position: {
            x: (initialLeft + newWidth / 2) / containerWidth,
            y: (initialTop + newHeight / 2) / containerHeight,
          },
        });
      };

      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleUp);
    },
    [isPresentationMode, locked, left, top, width, height, containerWidth, containerHeight, onUpdate],
  );

  return (
    <div
      ref={wrapperRef}
      className={`absolute overflow-hidden ${className ?? ""}`}
      style={{
        left,
        top,
        width,
        height,
        outline: preview ? "1px dashed rgba(56,189,248,0.5)" : undefined,
      }}
      onMouseDown={startDrag}
    >
      {children}
      {!isPresentationMode && !locked && (
        <div
          style={{ ...handleStyle, right: -5, bottom: -5, cursor: "nwse-resize" }}
          onMouseDown={startResize}
        />
      )}
    </div>
  );
}
