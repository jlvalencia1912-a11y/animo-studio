import { memo } from "react";
import type { BibleConfig } from "../../types";
import { getCurrentReference, getSlideVerses } from "../../utils/bible";
import { getSafeFontStack } from "../../utils/fonts";

interface BibleOverlayProps {
  config: BibleConfig;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function BibleOverlayInner({
  config,
  containerWidth,
  containerHeight,
  preview,
}: BibleOverlayProps) {
  if (!config.visible || !config.enabled || !config.reference) return null;

  const slideVerses = getSlideVerses(config);
  const displayText = slideVerses.length
    ? slideVerses.map((v) => v.text).join("\n")
    : config.text;
  const displayReference = getCurrentReference(config);
  const base = Math.min(containerWidth, containerHeight);
  const verseSize = Math.max(5, base * (config.style.fontSize / 300));
  const refSize = Math.max(5, base * (config.referenceStyle.fontSize / 300));
  const hasText = displayText.trim().length > 0;

  const alignToJustify =
    config.style.align === "left"
      ? "flex-start"
      : config.style.align === "right"
        ? "flex-end"
        : "center";

  const textAlign = config.style.align;

  const wrapperStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: alignToJustify,
    justifyContent: "center",
    backgroundColor:
      config.showBackground && config.style.backgroundOpacity > 0
        ? `${config.style.backgroundColor}${Math.round(config.style.backgroundOpacity * 255)
            .toString(16)
            .padStart(2, "0")}`
        : "transparent",
    outline: preview ? "1px dashed rgba(34,197,94,0.5)" : undefined,
  };

  const verseAreaStyle: React.CSSProperties = {
    width: "100%",
    minHeight: 0,
    flex: "1 1 auto",
    display: "flex",
    flexDirection: "column",
    alignItems: alignToJustify,
    justifyContent: "center",
    overflow: config.style.wordWrap ? "auto" : "hidden",
    padding: "0.25em",
  };

  const verseStyle: React.CSSProperties = {
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize: verseSize,
    color: config.style.color,
    opacity: hasText ? config.style.opacity : 0,
    textAlign,
    lineHeight: config.style.lineHeight,
    fontWeight: config.style.bold ? "bold" : "normal",
    fontStyle: config.style.italic ? "italic" : "normal",
    textDecoration: config.style.underline ? "underline" : "none",
    whiteSpace: config.style.wordWrap ? "pre-wrap" : "pre-wrap",
    overflowWrap: config.style.wordWrap ? "break-word" : "normal",
    wordBreak: config.style.wordWrap ? "break-word" : "normal",
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    userSelect: "none",
    pointerEvents: "none",
    transition: "opacity 150ms ease-in-out",
  };

  const referenceStyle: React.CSSProperties = {
    width: "100%",
    paddingTop: "0.5em",
    paddingBottom: "0.25em",
    flex: "0 0 auto",
    fontFamily: getSafeFontStack(config.referenceStyle.fontFamily),
    fontSize: refSize,
    color: config.referenceStyle.color,
    fontWeight: config.referenceStyle.bold ? "bold" : "normal",
    fontStyle: config.referenceStyle.italic ? "italic" : "normal",
    textAlign: config.referenceStyle.align,
    opacity: displayReference ? config.style.opacity : 0,
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    userSelect: "none",
    pointerEvents: "none",
    transition: "opacity 150ms ease-in-out",
  };

  return (
    <div style={wrapperStyle}>
      <div style={verseAreaStyle}>
        {hasText ? (
          <div style={verseStyle}>
            {displayText.split("\n").map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        ) : null}
      </div>
      {(config.showReference || !hasText) && displayReference ? (
        <div style={referenceStyle}>{displayReference}</div>
      ) : null}
    </div>
  );
}

export const BibleOverlay = memo(BibleOverlayInner);
