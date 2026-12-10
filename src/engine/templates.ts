// Template presentations (Milestone H2) — starter decks for recurring
// services so the operator never starts from a blank rectangle.
import { blankPresentation, presetToSlide } from "./migrate";
import { DEFAULT_PRESET } from "../timer/types";
import { uid, type Presentation, type Slide, type SlideKind } from "./types";
import { applyThemeToSlide, BUILTIN_THEMES } from "./themes";

export interface PresentationTemplate {
  id: string;
  name: string;
  description: string;
  themeId: string;
  /** Slide starters: kind + display name + what text is pre-filled where. */
  slides: { name: string; kind: SlideKind; title?: string; message?: string; timer?: boolean }[];
}

export const PRESENTATION_TEMPLATES: PresentationTemplate[] = [
  {
    id: "tpl-sabbath-service",
    name: "Sabbath Service",
    description: "Welcome, opening song, scripture, sermon, closing song",
    themeId: "builtin-sabbath-service",
    slides: [
      { name: "Welcome", kind: "custom", title: "Welcome", message: "Happy Sabbath" },
      { name: "Opening Song", kind: "song" },
      { name: "Scripture", kind: "bible" },
      { name: "Sermon", kind: "custom", timer: true },
      { name: "Closing Song", kind: "song" },
      { name: "Announcements", kind: "custom", title: "Announcements" },
    ],
  },
  {
    id: "tpl-family-night",
    name: "Family Night",
    description: "Games, songs, and a short devotional for all ages",
    themeId: "builtin-family-night",
    slides: [
      { name: "Welcome", kind: "custom", title: "Family Night", message: "We're glad you're here!" },
      { name: "Game Time", kind: "custom", timer: true },
      { name: "Song", kind: "song" },
      { name: "Devotional", kind: "bible" },
      { name: "See You Next Time", kind: "custom", title: "See you next time!" },
    ],
  },
  {
    id: "tpl-bible-study",
    name: "Bible Study",
    description: "Scripture-focused midweek study with a discussion timer",
    themeId: "builtin-bible-study",
    slides: [
      { name: "Welcome", kind: "custom", title: "Bible Study" },
      { name: "Opening Prayer", kind: "custom", title: "Opening Prayer" },
      { name: "Scripture", kind: "bible" },
      { name: "Discussion", kind: "custom", timer: true },
      { name: "Closing Prayer", kind: "custom", title: "Closing Prayer" },
    ],
  },
];

function starterSlide(spec: PresentationTemplate["slides"][number], themeId: string): Slide {
  const base = presetToSlide({ ...DEFAULT_PRESET, name: spec.name });
  base.kind = spec.kind;
  base.name = spec.name;

  // Everything starts hidden; each starter only turns on what it uses.
  base.timer = { ...base.timer, visible: false };
  base.message = { ...base.message, visible: false };
  base.title = { ...base.title, visible: false };
  base.clock = { ...base.clock, visible: false };
  base.bible = { ...base.bible, enabled: false, visible: false };
  base.song = { ...base.song, visible: false };

  if (spec.title) {
    base.title = { ...base.title, visible: true, text: spec.title };
  }
  if (spec.message) {
    base.message = { ...base.message, visible: true, text: spec.message };
  }
  if (spec.timer) {
    base.timer = { ...base.timer, visible: true };
  }
  if (spec.kind === "bible") {
    base.bible = { ...base.bible, enabled: true, visible: true };
  }
  if (spec.kind === "song") {
    base.song = { ...base.song, visible: true };
  }

  const theme = BUILTIN_THEMES.find((t) => t.id === themeId);
  if (theme) {
    return { ...base, ...applyThemeToSlide(base, theme) } as Slide;
  }
  return base;
}

export function presentationFromTemplate(templateId: string): Presentation {
  const tpl = PRESENTATION_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return blankPresentation();
  const now = Date.now();
  return {
    id: uid(),
    name: tpl.name,
    slides: tpl.slides.map((spec) => starterSlide(spec, tpl.themeId)),
    favorite: false,
    themeId: tpl.themeId,
    createdAt: now,
    updatedAt: now,
  };
}
