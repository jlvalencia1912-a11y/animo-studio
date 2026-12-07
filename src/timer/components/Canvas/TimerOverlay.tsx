import { memo } from "react";
import { getSafeFontStack } from "../../utils/fonts";
import type { TimerConfig } from "../../types";
import { formatTime } from "../../types";

interface TimerOverlayProps {
  config: TimerConfig;
  remainingSeconds: number;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function TimerOverlayInner({
  config,
  remainingSeconds,
  containerWidth,
  containerHeight,
  preview,
}: TimerOverlayProps) {
  if (!config.visible) return null;

  const finished = config.mode !== "countup" && remainingSeconds <= 0;
  const inCountdown =
    config.mode !== "countup" &&
    !finished &&
    remainingSeconds <= (config.countdownAnimationThreshold ?? 10) &&
    remainingSeconds > 0;

  const base = Math.min(containerWidth, containerHeight);
  const fontSize = Math.max(5, base * (config.style.fontSize / 300));

  const baseColor = finished ? "#ef4444" : config.style.color;

  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize,
    color: inCountdown && config.countdownAnimation === "color" ? "#f59e0b" : baseColor,
    opacity: config.style.opacity,
    textAlign: "center",
    userSelect: "none",
    pointerEvents: "none",
    textShadow: config.style.shadow.enabled
      ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
      : undefined,
    outline: preview ? "1px dashed rgba(56,189,248,0.5)" : undefined,
    animation: finished ? finishAnimationCss(config.finishAnimation) : inCountdown ? countdownAnimationCss(config.countdownAnimation) : undefined,
  };

  return (
    <>
      <style>{`
        @keyframes timer-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.75; transform: scale(1.05); }
        }
        @keyframes timer-flash {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
        @keyframes timer-shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-4px); }
          20%, 40%, 60%, 80% { transform: translateX(4px); }
        }
        @keyframes timer-bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        @keyframes timer-tick {
          0% { transform: scale(1); }
          50% { transform: scale(1.08); }
          100% { transform: scale(1); }
        }
        @keyframes timer-countdown-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.04); }
        }
      `}</style>
      <div style={style}>{formatTime(remainingSeconds)}</div>
    </>
  );
}

function finishAnimationCss(animation: TimerConfig["finishAnimation"]): string | undefined {
  switch (animation) {
    case "pulse":
      return "timer-pulse 1.2s ease-in-out infinite";
    case "flash":
      return "timer-flash 0.6s ease-in-out infinite";
    case "shake":
      return "timer-shake 0.8s ease-in-out infinite";
    case "bounce":
      return "timer-bounce 1s ease-in-out infinite";
    case "none":
    default:
      return undefined;
  }
}

function countdownAnimationCss(animation: TimerConfig["countdownAnimation"]): string | undefined {
  switch (animation) {
    case "tick":
      return "timer-tick 0.5s ease-in-out";
    case "pulse":
      return "timer-countdown-pulse 1s ease-in-out infinite";
    case "color":
      return undefined;
    case "none":
    default:
      return undefined;
  }
}

export const TimerOverlay = memo(TimerOverlayInner);
