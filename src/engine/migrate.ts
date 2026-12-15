// Migration helpers: AnimoTimer presets become one-slide presentations.
// The Slide scene fields mirror Preset exactly, so this is lossless.
import type { Preset } from "../timer/types";
import { DEFAULT_PRESET } from "../timer/types";
import { uid, type Presentation, type Slide, type SlideKind } from "./types";

export function inferSlideKind(preset: Preset): SlideKind {
  // Note: bible/song/media default to visible:true but enabled:false in a
  // blank scene — kind inference must respect the enabled flags, not just
  // visibility, or every blank slide would masquerade as Scripture.
  if (preset.media?.enabled && preset.media?.visible && (preset.media.file || preset.media.path)) {
    return preset.media.fileType === "image" ? "image" : "video";
  }
  if (preset.bible?.enabled && preset.bible?.visible) return "bible";
  if (preset.song?.visible) return "song";
  if (preset.timer?.visible) return "timer";
  return "custom";
}

export function presetToSlide(preset: Preset): Slide {
  return {
    id: uid(),
    kind: inferSlideKind(preset),
    name: preset.name,
    timer: { ...preset.timer },
    message: { ...preset.message },
    title: { ...preset.title },
    background: { ...preset.background },
    media: { ...preset.media, feather: { ...preset.media.feather } },
    clock: { ...preset.clock },
    bible: { ...preset.bible },
    song: { ...preset.song },
    objects: preset.objects.map((o) => ({ ...o })),
    transition: "fade",
  };
}

export function presentationFromPreset(preset: Preset): Presentation {
  const now = Date.now();
  return {
    id: uid(),
    name: preset.name,
    slides: [presetToSlide(preset)],
    favorite: preset.favorite,
    createdAt: preset.createdAt || now,
    updatedAt: now,
  };
}

/** A blank presentation with one empty custom slide. */
export function blankPresentation(name = "Untitled Presentation"): Presentation {
  const now = Date.now();
  // DEFAULT_PRESET is the timer's demo scene — title, welcome message,
  // countdown and clock all visible. A blank presentation must be genuinely
  // empty: same canvas furniture, everything hidden.
  const blank: Preset = {
    ...DEFAULT_PRESET,
    name: "Slide 1",
    timer: { ...DEFAULT_PRESET.timer, visible: false },
    message: { ...DEFAULT_PRESET.message, text: "", visible: false },
    title: { ...DEFAULT_PRESET.title, text: "", visible: false },
    clock: { ...DEFAULT_PRESET.clock, visible: false },
    bible: { ...DEFAULT_PRESET.bible, enabled: false, visible: false },
    song: { ...DEFAULT_PRESET.song, visible: false },
    media: { ...DEFAULT_PRESET.media, enabled: false, visible: false },
    objects: [],
  };
  return {
    id: uid(),
    name,
    slides: [presetToSlide(blank)],
    favorite: false,
    createdAt: now,
    updatedAt: now,
  };
}

/** Reads timer presets out of the AnimoTimer zustand persist blob without
 *  coupling the two stores. Returns [] when absent or unreadable. */
export function readTimerPresets(): Preset[] {
  try {
    const raw = localStorage.getItem("animotimer-storage");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const presets = parsed?.state?.presets;
    return Array.isArray(presets) ? (presets as Preset[]) : [];
  } catch {
    return [];
  }
}
