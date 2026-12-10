// Resizable workspace panels (Milestone H2) — drag-handle hook with
// localStorage persistence so layouts survive restarts.
import { useCallback, useState } from "react";

export function usePanelSize(
  key: string,
  initial: number,
  min: number,
  max: number,
) {
  const storageKey = `animo-panel-${key}`;
  const [size, setSize] = useState(() => {
    const v = Number(localStorage.getItem(storageKey));
    return Number.isFinite(v) && v >= min && v <= max ? v : initial;
  });

  /** Drag handle props. axis: which pointer axis drives the size; sign +1
   *  means dragging in the positive axis direction grows the panel. */
  const handleProps = useCallback(
    (axis: "x" | "y", sign: 1 | -1) => ({
      onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault();
        const startPos = axis === "x" ? e.clientX : e.clientY;
        const startSize = size;
        const move = (ev: MouseEvent) => {
          const pos = axis === "x" ? ev.clientX : ev.clientY;
          const next = Math.round(startSize + (pos - startPos) * sign);
          const clamped = Math.min(max, Math.max(min, next));
          setSize(clamped);
          localStorage.setItem(storageKey, String(clamped));
        };
        const up = () => {
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
        };
        document.body.style.cursor = axis === "x" ? "col-resize" : "row-resize";
        document.body.style.userSelect = "none";
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
      },
    }),
    [size, min, max, storageKey],
  );

  return { size, handleProps };
}
