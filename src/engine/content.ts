// Slide generators for content modules (Milestone F): bible passages and
// songs become sequences of slides. Generated slides start from a clean
// scene — everything hidden except what the content needs — unlike blank
// slides, which inherit the timer default scene.
import {
  DEFAULT_PRESET,
  type BibleVerse,
  type BibleConfig,
  type Preset,
} from "../timer/types";
import { syncObjectsForBible } from "./bibleScene";
import { parseReference } from "../timer/bible/reference";
import { uid, type Slide, type Song, type SongSection } from "./types";
import { presetToSlide } from "./migrate";

/** A clean scene slide: all scene elements hidden, no objects. */
export function cleanSlide(kind: Slide["kind"], name?: string): Slide {
  const slide = presetToSlide({ ...DEFAULT_PRESET, name: name ?? "Slide" });
  slide.id = uid();
  slide.kind = kind;
  slide.name = name;
  slide.timer = { ...slide.timer, visible: false };
  slide.message = { ...slide.message, visible: false };
  slide.title = { ...slide.title, visible: false };
  slide.clock = { ...slide.clock, enabled: false };
  slide.media = { ...slide.media, enabled: false };
  slide.song = { ...slide.song, visible: false };
  slide.bible = { ...slide.bible, enabled: false, visible: false };
  slide.objects = [];
  slide.transition = "fade";
  return slide;
}

function verseGroupReference(passageReference: string, group: BibleVerse[]): string {
  const parsed = parseReference(passageReference);
  if (!parsed || !group.length) return passageReference;
  const first = group[0].number;
  const last = group[group.length - 1].number;
  return first === last
    ? `${parsed.book} ${parsed.chapter}:${first}`
    : `${parsed.book} ${parsed.chapter}:${first}-${last}`;
}

/** Turn a fetched passage into one slide per verse group. Multi-verse
 *  sequencing is deck-level: each verse (or group of `versesPerSlide`)
 *  becomes its own slide, so live prev/next IS scripture navigation. */
export function bibleSlidesForPassage(
  passage: { reference: string; translation: string; verses: BibleVerse[] },
  versesPerSlide = 1,
  /** Carry over appearance (fonts, colors, box, position) from a configured
   *  bible element — e.g. the timer preset the user just styled. */
  template?: Partial<BibleConfig>,
): Slide[] {
  const per = Math.max(1, Math.min(5, versesPerSlide));
  const groups: BibleVerse[][] = [];
  for (let i = 0; i < passage.verses.length; i += per) {
    groups.push(passage.verses.slice(i, i + per));
  }
  return groups.map((group) => {
    const reference = verseGroupReference(passage.reference, group);
    const slide = cleanSlide("bible", reference);
    slide.bible = {
      ...slide.bible,
      ...(template
        ? {
            style: template.style ? JSON.parse(JSON.stringify(template.style)) : slide.bible.style,
            referenceStyle: template.referenceStyle
              ? JSON.parse(JSON.stringify(template.referenceStyle))
              : slide.bible.referenceStyle,
            showBackground: template.showBackground ?? slide.bible.showBackground,
            showReference: template.showReference ?? slide.bible.showReference,
            position: template.position ?? slide.bible.position,
            size: template.size ?? slide.bible.size,
          }
        : {}),
      reference,
      text: group.map((v) => `${v.number}. ${v.text}`).join("\n"),
      verses: group,
      currentVerseIndex: 0,
      versesPerSlide: per,
      translation: passage.translation,
      enabled: true,
      visible: true,
      ...(template
        ? {}
        : {
            showReference: true,
            position: { x: 0.5, y: 0.5 },
            size: { width: 0.8, height: 0.55 },
          }),
    };
    return slide;
  });
}

/** Full-fidelity generation: clone the timer preset's ENTIRE scene
 *  (background, objects, fonts, positions — "exactly as made in the timer")
 *  per verse group, overriding only the bible content. The synced verse and
 *  reference objects are re-synced per slide so each shows its own verses. */
export function bibleSlidesFromPreset(preset: Preset, versesPerSlide = 1): Slide[] {
  const per = Math.max(1, Math.min(5, versesPerSlide));
  const all = preset.bible.verses;
  const groups: BibleVerse[][] = [];
  for (let i = 0; i < all.length; i += per) {
    groups.push(all.slice(i, i + per));
  }
  return groups.map((group) => {
    const reference = verseGroupReference(preset.bible.reference, group);
    const base = presetToSlide(preset);
    base.id = uid();
    base.kind = "bible";
    base.name = reference;
    base.bible = {
      ...base.bible,
      reference,
      verses: group,
      currentVerseIndex: 0,
      versesPerSlide: per,
      enabled: true,
      visible: true,
    };
    // Re-sync the verse/reference objects to this slide's verse group. An
    // empty "changed" patch syncs text+visibility only — positions, sizes,
    // and any user customization carry over untouched.
    base.objects = syncObjectsForBible(base.objects, base.bible, {});
    return base;
  });
}

/** One slide for one song section: the song title small at the top, the
 *  section lyrics large and centered. */
export function songSlideForSection(song: Song, section: SongSection): Slide {
  const slide = cleanSlide("song", `${song.title} — ${section.label}`);
  slide.title = {
    ...slide.title,
    visible: true,
    text: song.title,
    position: { x: 0.5, y: 0.1 },
    size: { width: 0.8, height: 0.09 },
    style: {
      ...slide.title.style,
      // Font sizes in this renderer are relative units — effective px scale
      // with the element box's smaller dimension (fontSize/300). The caption
      // box is short (0.09 of canvas height ≈ 97px at 1080p), so the units
      // must stay in the same range as any other title: 14 units rendered at
      // a literally invisible 4.5px. 72 units ≈ 23px here — a caption size.
      fontSize: 72,
      color: "#ffffff",
      opacity: 0.75,
      bold: true,
      bevel: false,
      effect: "none",
      animation: false,
    },
  };
  slide.message = {
    ...slide.message,
    visible: true,
    text: section.text,
    position: { x: 0.5, y: 0.55 },
    size: { width: 0.86, height: 0.7 },
    style: {
      ...slide.message.style,
      fontSize: 26,
      lineHeight: 1.4,
    },
  };
  return slide;
}

/** One slide per section, in the song's section order. */
export function songSlides(song: Song): Slide[] {
  return song.sections
    .filter((s) => s.text.trim().length > 0)
    .map((section) => songSlideForSection(song, section));
}

export function blankSong(title = "Untitled song"): Song {
  const now = Date.now();
  return {
    id: uid(),
    title,
    sections: [
      { id: uid(), label: "Verse 1", text: "" },
      { id: uid(), label: "Chorus", text: "" },
    ],
    createdAt: now,
    updatedAt: now,
  };
}
