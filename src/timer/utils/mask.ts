import type { MediaConfig } from "../types";

export function getFeatherMaskStyle(
  feather: MediaConfig["feather"],
): React.CSSProperties {
  if (!feather.enabled) return {};

  const top = feather.lock ? feather.all : feather.top;
  const bottom = feather.lock ? feather.all : feather.bottom;
  const left = feather.lock ? feather.all : feather.left;
  const right = feather.lock ? feather.all : feather.right;

  const gradients: string[] = [];

  if (top > 0) {
    gradients.push(`linear-gradient(to bottom, transparent 0%, black ${top}%, black 100%)`);
  }
  if (bottom > 0) {
    gradients.push(`linear-gradient(to bottom, black 0%, black ${100 - bottom}%, transparent 100%)`);
  }
  if (left > 0) {
    gradients.push(`linear-gradient(to right, transparent 0%, black ${left}%, black 100%)`);
  }
  if (right > 0) {
    gradients.push(`linear-gradient(to right, black 0%, black ${100 - right}%, transparent 100%)`);
  }

  if (gradients.length === 0) return {};

  return {
    maskImage: gradients.join(", "),
    WebkitMaskImage: gradients.join(", "),
    maskComposite: "intersect",
    WebkitMaskComposite: "source-in",
  } as React.CSSProperties;
}
