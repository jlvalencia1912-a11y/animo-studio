import { memo, type ReactNode } from "react";
import type { MessageConfig } from "../../types";
import { replacePlaceholders } from "../../utils/time";
import { getSafeFontStack } from "../../utils/fonts";

interface MessageOverlayProps {
  config: MessageConfig;
  remainingSeconds: number;
  now: number;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function renderColoredText(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[color=(#[0-9a-fA-F]{6})\]([\s\S]*?)\[\/color\]/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) parts.push(text.slice(cursor, match.index));
    parts.push(
      <span key={`${match.index}-${match[1]}`} style={{ color: match[1] }}>
        {match[2]}
      </span>,
    );
    cursor = pattern.lastIndex;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

function MessageOverlayInner({
  config,
  remainingSeconds,
  now,
  containerWidth,
  containerHeight,
  preview,
}: MessageOverlayProps) {
  if (!config.visible) return null;

  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems:
      config.style.align === "left"
        ? "flex-start"
        : config.style.align === "right"
          ? "flex-end"
          : "center",
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize: Math.max(5, Math.min(containerWidth, containerHeight) * (config.style.fontSize / 300)),
    color: config.style.color,
    opacity: config.style.opacity,
    textAlign: config.style.align,
    lineHeight: config.style.lineHeight,
    userSelect: "none",
    pointerEvents: "none",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    outline: preview ? "1px dashed rgba(168,85,247,0.5)" : undefined,
  };

  const text = replacePlaceholders(config.text, remainingSeconds, new Date(now));

  return <div style={style}>{renderColoredText(text)}</div>;
}

export const MessageOverlay = memo(MessageOverlayInner);
