import { memo } from "react";
import { getSafeFontStack } from "../../utils/fonts";
import type { SongConfig } from "../../types";
import { getSongDisplayLabel } from "../../utils/songs";

interface SongOverlayProps {
  config: SongConfig;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function SongOverlayInner({
  config,
  containerWidth,
  containerHeight,
  preview,
}: SongOverlayProps) {
  if (!config.visible) return null;

  const shape = config.style.shape;
  const isRing = shape === "ring";

  const alpha =
    config.showBackground && config.style.backgroundOpacity > 0
      ? Math.round(config.style.backgroundOpacity * 255)
          .toString(16)
          .padStart(2, "0")
      : "00";
  const backgroundColor =
    config.showBackground && config.style.backgroundOpacity > 0 && !isRing
      ? `${config.style.backgroundColor}${alpha}`
      : "transparent";

  const borderWidth = isRing
    ? Math.max(config.style.borderWidth, 2)
    : config.style.borderWidth;
  const border =
    config.showBackground && borderWidth > 0
      ? `${borderWidth}px solid ${config.style.borderColor}`
      : undefined;

  const fontSize = Math.max(5, Math.min(containerWidth, containerHeight) * (config.style.fontSize / 250));

  const borderRadius =
    shape === "pill"
      ? "9999px"
      : shape === "rounded"
        ? "1em"
        : shape === "circle" || shape === "ring"
          ? "50%"
          : `${config.style.borderRadius}px`;

  const padding =
    shape === "rectangle"
      ? "0.25em 0.5em"
      : shape === "rounded"
        ? "0.5em 0.75em"
        : "0.75em 1em";

  const aspectRatio = shape === "circle" || shape === "ring" ? "1 / 1" : undefined;

  const outerStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    userSelect: "none",
    pointerEvents: "none",
    outline: preview ? "1px dashed rgba(245,158,11,0.5)" : undefined,
  };

  const innerStyle: React.CSSProperties = {
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize,
    color: config.style.color,
    opacity: config.style.opacity,
    textAlign: "center",
    lineHeight: 1.1,
    fontWeight: config.style.bold ? "bold" : "normal",
    whiteSpace: "pre-line",
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    backgroundColor,
    border,
    borderRadius,
    padding,
    aspectRatio,
    minWidth: shape === "circle" || shape === "ring" ? "2.5em" : undefined,
    minHeight: shape === "circle" || shape === "ring" ? "2.5em" : undefined,
  };

  return (
    <div style={outerStyle}>
      <div style={innerStyle}>
        {getSongDisplayLabel(config.book, config.number, config.isAppendix)
          .split("\n")
          .map((line, i) => (
            <div key={i}>{line}</div>
          ))}
      </div>
    </div>
  );
}

export const SongOverlay = memo(SongOverlayInner);
