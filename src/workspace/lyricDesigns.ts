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
    id: "ocean-blue",
    name: "Ocean Blue",
    bar: "edge",
    barStyle: {
      background:
        "linear-gradient(to top, rgba(6,52,105,0.95) 40%, rgba(10,90,180,0.75) 80%, rgba(10,90,180,0.0))",
    },
    textColor: "#ffffff",
    textShadow: "0 1px 6px rgba(0,20,60,0.6)",
    align: "center",
    badge: { bg: "rgba(6,52,105,0.95)", ring: "rgba(140,200,255,0.6)", text: "#ffffff" },
  },
  {
    id: "clean-white",
    name: "Clean White",
    bar: "edge",
    barStyle: {
      background: "rgba(250,252,255,0.92)",
      borderTop: "3px solid rgba(10,90,180,0.55)",
    },
    textColor: "#0b2b5c",
    textShadow: "none",
    align: "center",
    badge: { bg: "rgba(10,60,140,0.95)", ring: "rgba(255,255,255,0.7)", text: "#ffffff" },
  },
];

export function designFor(id?: string): LyricDesign | null {
  if (!id) return null;
  return LYRIC_DESIGNS.find((d) => d.id === id) ?? null;
}
