import { memo, useMemo } from "react";
import { motion } from "framer-motion";
import type { TitleConfig } from "../../types";
import { getSafeFontStack } from "../../utils/fonts";

interface TitleOverlayProps {
  config: TitleConfig;
  containerWidth: number;
  containerHeight: number;
  preview?: boolean;
}

function TitleOverlayInner({
  config,
  containerWidth,
  containerHeight,
  preview,
}: TitleOverlayProps) {
  if (!config.visible) return null;

  const alignItems =
    config.style.align === "left"
      ? "flex-start"
      : config.style.align === "right"
        ? "flex-end"
        : "center";

  const baseSize = Math.min(containerWidth, containerHeight);
  const fontSize = Math.max(5, baseSize * (config.style.fontSize / 300));

  const bevelShadow = config.style.bevel
    ? `0 1px 0 rgba(255,255,255,0.45),
       0 -1px 0 rgba(0,0,0,0.45),
       1px 0 0 rgba(255,255,255,0.35),
       -1px 0 0 rgba(0,0,0,0.35),
       0 4px 8px rgba(0,0,0,0.5)`
    : undefined;

  const dropShadow = config.style.shadow.enabled
    ? `${config.style.shadow.x}px ${config.style.shadow.y}px ${config.style.shadow.blur}px ${config.style.shadow.color}`
    : undefined;

  const textShadow = dropShadow ?? bevelShadow;
  const stroke = config.style.bevel ? "1px #8a6e0b" : undefined;
  const isShimmer = config.style.effect === "shimmer" && config.style.animation;

  const shimmer: React.CSSProperties = isShimmer
    ? {
        backgroundImage: `linear-gradient(
          110deg,
          ${config.style.color} 0%,
          ${config.style.color} 35%,
          ${config.style.highlight} 50%,
          ${config.style.color} 65%,
          ${config.style.color} 100%
        )`,
        backgroundSize: "250% 100%",
        color: "transparent",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
        animation: `titleShimmer ${config.style.animationSpeed}s linear infinite`,
      }
    : { color: config.style.color };

  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems,
    justifyContent: "center",
    fontFamily: getSafeFontStack(config.style.fontFamily),
    fontSize,
    textAlign: config.style.align,
    lineHeight: config.style.lineHeight,
    opacity: config.style.opacity,
    fontWeight: config.style.bold ? "bold" : "normal",
    fontStyle: config.style.italic ? "italic" : "normal",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    textShadow,
    WebkitTextStroke: stroke,
    outline: preview ? "1px dashed rgba(34,197,94,0.5)" : undefined,
    ...shimmer,
  };

  const animation = useMemo(() => {
    const duration = config.style.effectDuration;
    const visible = { opacity: 1, x: 0, y: 0, scale: 1 };
    switch (config.style.effect) {
      case "fly-left":
        return {
          initial: { opacity: 0, x: "-100%" },
          animate: visible,
          transition: { duration },
        };
      case "fly-right":
        return {
          initial: { opacity: 0, x: "100%" },
          animate: visible,
          transition: { duration },
        };
      case "fly-top":
        return {
          initial: { opacity: 0, y: "-100%" },
          animate: visible,
          transition: { duration },
        };
      case "fly-bottom":
        return {
          initial: { opacity: 0, y: "100%" },
          animate: visible,
          transition: { duration },
        };
      case "zoom":
        return {
          initial: { opacity: 0, scale: 0.2 },
          animate: visible,
          transition: { duration },
        };
      case "bounce":
        return {
          initial: { opacity: 0, y: -50 },
          animate: visible,
          transition: { type: "spring" as const, damping: 8, stiffness: 100 },
        };
      case "shimmer":
      case "none":
      default:
        return {
          initial: { opacity: 0 },
          animate: visible,
          transition: { duration },
        };
    }
  }, [config.style.effect, config.style.effectDuration]);

  return (
    <motion.div
      style={style}
      initial={animation.initial}
      animate={animation.animate}
      transition={animation.transition}
    >
      {config.text}
    </motion.div>
  );
}

export const TitleOverlay = memo(TitleOverlayInner);
