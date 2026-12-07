import { memo, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { CanvasObject } from "../../types";
import { TextBoxOverlay } from "./TextBoxOverlay";

interface ObjectOverlayProps {
  object: CanvasObject;
  selected: boolean;
  containerWidth: number;
  containerHeight: number;
  onUpdate?: (id: string, updates: Partial<CanvasObject>) => void;
  preview?: boolean;
  editable?: boolean;
}

function ObjectOverlayInner({
  object,
  selected,
  containerWidth,
  containerHeight,
  onUpdate,
  preview,
  editable = true,
}: ObjectOverlayProps) {
  const left = object.x * containerWidth;
  const top = object.y * containerHeight;
  const width = object.width * containerWidth;
  const height = object.height * containerHeight;

  const isLocked = (object as any).locked;

  const startResize = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (preview || !editable || isLocked || !onUpdate) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const initialWidth = width;
      const initialHeight = height;
      const topLeftX = left - width / 2;
      const topLeftY = top - height / 2;

      const handleMove = (moveEvent: MouseEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        const newWidth = Math.max(40, initialWidth + dx);
        const newHeight = Math.max(40, initialHeight + dy);
        const newLeft = topLeftX + newWidth / 2;
        const newTop = topLeftY + newHeight / 2;
        onUpdate(object.id, {
          x: newLeft / containerWidth,
          y: newTop / containerHeight,
          width: newWidth / containerWidth,
          height: newHeight / containerHeight,
        });
      };

      const handleUp = () => {
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleUp);
      };

      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleUp);
    },
    [preview, editable, isLocked, onUpdate, object.id, left, top, width, height, containerWidth, containerHeight],
  );

  const startRotate = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (preview || !editable || isLocked || !onUpdate) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const startAngle = Math.atan2(startY - top, startX - left) * (180 / Math.PI);
      const startRotation = object.rotation || 0;

      const handleMove = (moveEvent: MouseEvent) => {
        const currentAngle = Math.atan2(moveEvent.clientY - top, moveEvent.clientX - left) * (180 / Math.PI);
        onUpdate(object.id, { rotation: startRotation + (currentAngle - startAngle) });
      };

      const handleUp = () => {
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleUp);
      };

      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleUp);
    },
    [preview, editable, isLocked, onUpdate, object.id, left, top, object.rotation],
  );

  const handleStyle: React.CSSProperties = {
    position: "absolute",
    width: 10,
    height: 10,
    background: "#38bdf8",
    borderRadius: 2,
    zIndex: 30,
    right: -5,
    bottom: -5,
    cursor: "nwse-resize",
  };

  const rotateHandleStyle: React.CSSProperties = {
    position: "absolute",
    width: 10,
    height: 10,
    background: "#facc15",
    borderRadius: "50%",
    zIndex: 30,
    left: "50%",
    top: -18,
    transform: "translateX(-50%)",
    cursor: "grab",
  };

  const commonStyle: React.CSSProperties = {
    position: "absolute",
    left,
    top,
    width,
    height,
    opacity: object.visible ? object.opacity : 0,
    transform: `translate(-50%, -50%) rotate(${object.rotation}deg)`,
    borderRadius: "rounded" in object ? `${object.rounded}px` : `${(object as any).borderRadius || 0}px`,
    // Box shadow on the object container only makes sense when the container
    // itself is visible (filled background or border) — otherwise a transparent
    // text box paints a dark rectangle halo. Plain text keeps its TEXT shadow
    // (applied in TextBoxOverlay) instead.
    boxShadow:
      "shadow" in object &&
      object.shadow.enabled &&
      (("backgroundOpacity" in object && (object as any).backgroundOpacity > 0) ||
        ("borderWidth" in object && (object as any).borderWidth > 0) ||
        !("text" in object))
        ? `${object.shadow.x}px ${object.shadow.y}px ${object.shadow.blur}px ${object.shadow.color}`
        : undefined,
    filter:
      "glow" in object && object.glow.enabled
        ? `drop-shadow(0 0 ${object.glow.intensity}px ${object.glow.color})`
        : undefined,
    outline: selected ? "2px solid #38bdf8" : preview ? "1px dashed rgba(255,255,255,0.25)" : undefined,
    cursor: preview || !editable || isLocked ? "default" : "move",
    userSelect: "none",
    overflow: "hidden",
    pointerEvents: object.visible ? "auto" : "none",
    border:
      "borderWidth" in object && (object as any).borderWidth > 0
        ? `${(object as any).borderWidth}px solid ${(object as any).borderColor}`
        : undefined,
  };

  const showHandles = !preview && editable && selected && object.visible && !isLocked;

  if ("text" in object) {
    return (
      <div style={commonStyle}>
        <TextBoxOverlay
          config={object}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          preview={preview}
        />
        {showHandles && (
          <>
            <div style={handleStyle} onMouseDown={startResize} />
            <div style={rotateHandleStyle} onMouseDown={startRotate} />
          </>
        )}
      </div>
    );
  }

  if ("value" in object) {
    // QR code
    return (
      <div style={commonStyle}>
        {(object as any).imageFile ? (
          <img
            src={(object as any).imageFile}
            alt="QR code"
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
            draggable={false}
          />
        ) : (
          <QRCodeSVG
            value={object.value || " "}
            size={Math.min(width, height)}
            bgColor={object.backgroundColor}
            fgColor={object.color}
            style={{ width: "100%", height: "100%" }}
          />
        )}
        {showHandles && (
          <>
            <div style={handleStyle} onMouseDown={startResize} />
            <div style={rotateHandleStyle} onMouseDown={startRotate} />
          </>
        )}
      </div>
    );
  }

  // Logo / image
  return (
    <div style={commonStyle}>
      <img
        src={object.file}
        alt="Presentation object"
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
        draggable={false}
      />
      {showHandles && (
        <>
          <div style={handleStyle} onMouseDown={startResize} />
          <div style={rotateHandleStyle} onMouseDown={startRotate} />
        </>
      )}
    </div>
  );
}

export const ObjectOverlay = memo(ObjectOverlayInner);
