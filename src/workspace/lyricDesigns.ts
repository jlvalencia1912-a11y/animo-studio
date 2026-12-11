// Lower-thirds design presets. "modern-church" is the original Animo artwork
// (PNG strip + sphere badge); every other design is pure CSS so it can be
// previewed as swatches and rendered without assets. Each design controls:
// the bar (shape/position/material), the text, and the number badge.
import type { CSSProperties } from "react";

export interface LyricDesign {
  id: string;
  name: string;
  /** edge = full-width bottom strip · float = rounded bar floating above the
   *  bottom edge · none = text only, no bar at all */
  bar: "edge" | "float" | "none";
  barStyle: CSSProperties;
  textColor: string;
  textShadow: string;
  fontFamily?: string;
  align: "center" | "left";
  /** badge circle colors (CSS designs only) */
  badge: { bg: string; ring: string; text: string };
}

export const LYRIC_DESIGNS: LyricDesign[] = [
  {
    id: "modern-minimal",
    name: "Modern Minimal",
    bar: "float",
    barStyle: {
      background: "rgba(0,0,0,0.55)",
      borderRadius: "1.2em",
    },
    textColor: "#ffffff",
    textShadow: "0 1px 4px rgba(0,0,0,0.5)",
    align: "center",
    badge: { bg: "rgba(0,0,0,0.55)", ring: "rgba(255,255,255,0.35)", text: "#ffffff" },
  },
  {
    id: "elegant-dark",
    name: "Elegant Dark",
    bar: "edge",
    barStyle: {
      background: "linear-gradient(to top, rgba(0,0,0,0.92) 55%, rgba(0,0,0,0.0))",
    },
    textColor: "#f5f2ea",
    textShadow: "0 2px 8px rgba(0,0,0,0.8)",
    fontFamily: "Georgia, 'Times New Roman', serif",
    align: "center",
    badge: { bg: "rgba(20,20,22,0.9)", ring: "rgba(245,242,234,0.4)", text: "#f5f2ea" },
  },
  {
    id: "glass",
    name: "Glass",
    bar: "float",
    barStyle: {
      background: "rgba(255,255,255,0.10)",
      backdropFilter: "blur(18px) saturate(1.4)",
      WebkitBackdropFilter: "blur(18px) saturate(1.4)",
      border: "1px solid rgba(255,255,255,0.22)",
      borderRadius: "1.2em",
      boxShadow: "0 8px 32px rgba(0,0,0,0.35)",
    },
    textColor: "#ffffff",
    textShadow: "0 1px 6px rgba(0,0,0,0.55)",
    align: "center",
    badge: {
      bg: "rgba(255,255,255,0.12)",
      ring: "rgba(255,255,255,0.45)",
      text: "#ffffff",
    },
  },
  {
    id: "classic-broadcast",
    name: "Classic Broadcast",
    bar: "edge",
    barStyle: {
      background: "rgba(12,12,14,0.94)",
      borderTop: "3px solid rgba(255,255,255,0.25)",
    },
    textColor: "#ffffff",
    textShadow: "none",
    align: "left",
    badge: { bg: "#141416", ring: "rgba(255,255,255,0.5)", text: "#ffffff" },
  },
  {
    id: "soft-gradient",
    name: "Soft Gradient",
    bar: "edge",
    barStyle: {
      background:
        "linear-gradient(100deg, rgba(76,54,169,0.82) 0%, rgba(43,89,166,0.82) 55%, rgba(30,64,120,0.82) 100%)",
    },
    textColor: "#ffffff",
    textShadow: "0 1px 5px rgba(0,0,0,0.45)",
    align: "center",
    badge: { bg: "rgba(43,89,166,0.9)", ring: "rgba(255,255,255,0.4)", text: "#ffffff" },
  },
  {
    id: "transparent-text",
    name: "Transparent Text",
    bar: "none",
    barStyle: {},
    textColor: "#ffffff",
    textShadow: "0 2px 10px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.9)",
    align: "center",
    badge: { bg: "rgba(0,0,0,0.35)", ring: "rgba(255,255,255,0.55)", text: "#ffffff" },
  },
  {
    id: "premium-gold",
    name: "Premium Gold",
    bar: "edge",
    barStyle: {
      background: "rgba(8,8,10,0.92)",
      borderTop: "2px solid #d4af37",
    },
    textColor: "#f3e9c8",
    textShadow: "0 1px 6px rgba(0,0,0,0.7)",
    fontFamily: "Georgia, 'Times New Roman', serif",
    align: "center",
    badge: { bg: "rgba(8,8,10,0.92)", ring: "#d4af37", text: "#f3e9c8" },
  },
];

export function designFor(id?: string): LyricDesign | null {
  if (!id) return null;
  return LYRIC_DESIGNS.find((d) => d.id === id) ?? null;
}
