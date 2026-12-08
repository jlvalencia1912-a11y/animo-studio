import { memo } from "react";
import { useAppStore } from "../../store";
import { getSafeFontStack } from "../../utils/fonts";
import type { ClockConfig } from "../../types";

interface ClockOverlayProps {
  config: ClockConfig;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
  now?: number;
}

function ClockOverlayInner({
  config,
  containerWidth,
  containerHeight,
  preview,
  now: nowProp,
}: ClockOverlayProps) {
  const globalNow = useAppStore((state) => state.now);
  const now = nowProp ?? globalNow;
  if (!config.visible || !config.enabled) return null;

  const time = new Date(now);
  // formatToParts lets us render the AM/PM marker at half size — the digits
  // carry the information, the meridiem is a footnote.
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: config.showSeconds ? "2-digit" : undefined,
    hour12: config.format === "12h",
  }).formatToParts(time);

  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize: Math.max(5, Math.min(containerWidth, containerHeight) * (config.style.fontSize / 300)),
    color: config.style.color,
    opacity: config.style.opacity,
    textAlign: "center",
    userSelect: "none",
    pointerEvents: "none",
    whiteSpace: "nowrap",
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    outline: preview ? "1px dashed rgba(250,204,21,0.5)" : undefined,
  };

  return (
    <div style={style}>
      {parts.map((part, i) =>
        part.type === "dayPeriod" ? (
          <span key={i} style={{ fontSize: "0.5em" }}>
            {part.value}
          </span>
        ) : (
          part.value
        ),
      )}
    </div>
  );
}

export const ClockOverlay = memo(ClockOverlayInner);
