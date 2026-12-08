import { memo } from "react";
import type { TextBoxConfig } from "../../types";
import { BIBLE_VERSE_OBJECT_ID, BIBLE_REFERENCE_OBJECT_ID } from "../../types";
import { getSafeFontStack } from "../../utils/fonts";

interface TextBoxOverlayProps {
  config: TextBoxConfig;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function TextBoxOverlayInner({
  config,
  containerWidth,
  containerHeight,
  preview,
}: TextBoxOverlayProps) {
  if (!config.visible) return null;

  const base = Math.min(containerWidth, containerHeight);
  const fontSize = Math.max(5, base * (config.fontSize / 300));

  const alignItems =
    config.align === "left"
      ? "flex-start"
      : config.align === "right"
        ? "flex-end"
        : "center";

  const textAlign = config.align;

  const alpha =
    config.backgroundOpacity > 0
      ? Math.round(config.backgroundOpacity * 255)
          .toString(16)
          .padStart(2, "0")
      : "00";

  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems,
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.fontFamily),
    fontSize,
    color: config.color,
    textAlign,
    lineHeight: config.lineHeight,
    letterSpacing: `${config.letterSpacing}px`,
    fontWeight: config.bold ? "bold" : "normal",
    fontStyle: config.italic ? "italic" : "normal",
    textDecoration: config.underline ? "underline" : "none",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    wordBreak: "break-word",
    textShadow: config.shadow.enabled
      ? `${config.shadow.x}px ${config.shadow.y}px ${config.shadow.blur}px ${config.shadow.color}`
      : undefined,
    userSelect: "none",
    pointerEvents: "none",
    backgroundColor: `${config.backgroundColor}${alpha}`,
    padding: "0.25em",
    outline: preview ? "1px dashed rgba(56,189,248,0.5)" : undefined,
    overflow: "hidden",
    borderRadius: "inherit",
  };

  // Scripture objects fade their content in on every text change — keying each
  // line by the text forces a remount, replaying the animation. This is what
  // makes verse navigation read as a crossfade instead of a hard cut, in the
  // workspace, the timer canvas, and the audience output alike.
  const isBibleObject =
    config.id === BIBLE_VERSE_OBJECT_ID || config.id === BIBLE_REFERENCE_OBJECT_ID;

  return (
    <div style={style}>
      {config.text.split("\n").map((line, i) => (
        <div
          key={isBibleObject ? `${config.text}-${i}` : i}
          style={isBibleObject ? { animation: "animoVerseFade 0.45s ease-out" } : undefined}
        >
          {line}
        </div>
      ))}
    </div>
  );
}

export const TextBoxOverlay = memo(TextBoxOverlayInner);
