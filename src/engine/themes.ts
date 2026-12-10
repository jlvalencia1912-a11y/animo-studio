// Theme model + application logic (Milestone H1). A theme is a reskin:
// fonts, colors, background, shadow — never sizes or positions, so applying
// one can never break a layout the user spent time on.
import type { Theme, Slide } from "./types";
import type { TextBoxConfig } from "../timer/types";
import { BIBLE_VERSE_OBJECT_ID, BIBLE_REFERENCE_OBJECT_ID } from "../timer/types";
import { applyBiblePatch } from "./bibleScene";

const now = () => Date.now();

function bg(type: "image" | "gradient" | "solid", value: string, presetId?: string) {
  return { type, value, presetId, brightness: 1, blur: 0, opacity: 1, visible: true };
}

/** Built-in starter themes. Names use the congregation's own vocabulary. */
export const BUILTIN_THEMES: Theme[] = [
  {
    id: "builtin-sabbath-service",
    name: "Sabbath Service",
    builtin: true,
    background: bg("image", "/backgrounds/scripture-dawn.png", "scripture-dawn"),
    title: { fontFamily: "'Playfair Display', Georgia, serif", color: "#f5f0e1" },
    body: { fontFamily: "Merriweather, Georgia, serif", color: "#ffffff" },
    accent: { fontFamily: "Montserrat, sans-serif", color: "#e8d9a8" },
    shadow: { enabled: true, color: "#000000", blur: 8, x: 0, y: 2 },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: "builtin-family-night",
    name: "Family Night",
    builtin: true,
    background: bg("image", "/backgrounds/golden-light.png", "golden-light"),
    title: { fontFamily: "Comfortaa, sans-serif", color: "#fff7ed" },
    body: { fontFamily: "Quicksand, sans-serif", color: "#ffffff" },
    accent: { fontFamily: "Quicksand, sans-serif", color: "#ffd9a0" },
    shadow: { enabled: true, color: "#000000", blur: 6, x: 0, y: 2 },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: "builtin-bible-study",
    name: "Bible Study",
    builtin: true,
    background: bg("image", "/backgrounds/brown-parchment.png", "brown-parchment"),
    title: { fontFamily: "Garamond, Baskerville, 'Times New Roman', serif", color: "#3a2a18" },
    body: { fontFamily: "'Crimson Text', Georgia, serif", color: "#33261a" },
    accent: { fontFamily: "Garamond, Baskerville, 'Times New Roman', serif", color: "#6b4d2e" },
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: "builtin-high-contrast",
    name: "High Contrast",
    builtin: true,
    background: bg("solid", "#000000"),
    title: { fontFamily: "Arial, Helvetica, sans-serif", color: "#ffffff" },
    body: { fontFamily: "Arial, Helvetica, sans-serif", color: "#ffffff" },
    accent: { fontFamily: "Arial, Helvetica, sans-serif", color: "#ffeb3b" },
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: "builtin-evening-vespers",
    name: "Evening Vespers",
    builtin: true,
    background: bg("image", "/backgrounds/space-nebula.png", "space-nebula"),
    title: { fontFamily: "Raleway, sans-serif", color: "#e6e6fa" },
    body: { fontFamily: "'Open Sans', sans-serif", color: "#ffffff" },
    accent: { fontFamily: "Raleway, sans-serif", color: "#a8c5f0" },
    shadow: { enabled: true, color: "#000000", blur: 10, x: 0, y: 2 },
    createdAt: 0,
    updatedAt: 0,
  },
];

/** Reskin one slide. Layout (positions, sizes, font sizes) is preserved;
 * scripture objects re-sync through the usual pipeline so nothing diverges. */
export function applyThemeToSlide(slide: Slide, theme: Theme): Partial<Slide> {
  const sh = theme.shadow;
  const patch: Partial<Slide> = {
    background: {
      ...slide.background,
      type: theme.background.type,
      value: theme.background.value,
      presetId: theme.background.presetId,
      brightness: theme.background.brightness,
      blur: theme.background.blur,
      opacity: theme.background.opacity,
    },
    title: {
      ...slide.title,
      style: {
        ...slide.title.style,
        fontFamily: theme.title.fontFamily,
        color: theme.title.color,
        shadow: { ...slide.title.style.shadow, ...sh },
      },
    },
    message: {
      ...slide.message,
      style: { ...slide.message.style, fontFamily: theme.body.fontFamily, color: theme.body.color, shadow: { ...sh } },
    },
    timer: {
      ...slide.timer,
      style: { ...slide.timer.style, fontFamily: theme.accent.fontFamily, color: theme.accent.color, shadow: { ...slide.timer.style.shadow, ...sh } },
    },
    clock: {
      ...slide.clock,
      style: { ...slide.clock.style, fontFamily: theme.accent.fontFamily, color: theme.accent.color, shadow: { ...slide.clock.style.shadow, ...sh } },
    },
    song: {
      ...slide.song,
      style: { ...slide.song.style, fontFamily: theme.body.fontFamily, color: theme.body.color, shadow: { ...slide.song.style.shadow, ...sh } },
    },
    // Text boxes that are NOT scripture-synced reskin as body text. Bible
    // objects are excluded — they follow the bible config below.
    objects: slide.objects.map((o) => {
      if (o.id === BIBLE_VERSE_OBJECT_ID || o.id === BIBLE_REFERENCE_OBJECT_ID) return o;
      if ("fontFamily" in o && typeof (o as TextBoxConfig).fontFamily === "string") {
        return { ...o, fontFamily: theme.body.fontFamily, color: theme.body.color } as typeof o;
      }
      return o;
    }),
  };

  // Bible goes through applyBiblePatch so the visible verse/reference objects
  // re-sync in the same mutation instead of diverging.
  const bibleBase = { ...slide, ...patch } as Slide;
  const biblePatch = applyBiblePatch(bibleBase, {
    style: { ...slide.bible.style, fontFamily: theme.body.fontFamily, color: theme.body.color },
    referenceStyle: { ...slide.bible.referenceStyle, fontFamily: theme.accent.fontFamily, color: theme.accent.color },
  });
  patch.bible = biblePatch.bible;
  patch.objects = biblePatch.objects ?? patch.objects;

  return patch;
}

/** Capture a theme from an existing slide — the "save this look" action. */
export function themeFromSlide(slide: Slide, name: string): Theme {
  return {
    id: Math.random().toString(36).slice(2) + Date.now().toString(36),
    name,
    background: { ...slide.background },
    title: { fontFamily: slide.title.style.fontFamily, color: slide.title.style.color },
    body: { fontFamily: slide.message.style.fontFamily, color: slide.message.style.color },
    accent: { fontFamily: slide.timer.style.fontFamily, color: slide.timer.style.color },
    shadow: { ...slide.message.style.shadow },
    createdAt: now(),
    updatedAt: now(),
  };
}
