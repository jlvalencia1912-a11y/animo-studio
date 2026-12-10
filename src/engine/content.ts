// Slide generators for content modules (Milestone F): bible passages and
// songs become sequences of slides. Generated slides start from a clean
// scene — everything hidden except what the content needs — unlike blank
// slides, which inherit the timer default scene.
import {
  DEFAULT_PRESET,
  DEFAULT_TEXT_BOX,
  type BibleVerse,
  type BibleConfig,
  type Preset,
  type TextBoxConfig,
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

/** Object ids for generated lyric-slide furniture — stable within a slide
 *  so themed reskins and edits behave predictably. */
const LYRIC_BOX_LAYER = 1;

function lyricTextBox(text: string, isTitle: boolean): TextBoxConfig {
  return {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text,
    // Lower-third banner: the box itself carries the bar background, so the
    // text can never bleed outside the banner — they are the same object.
    x: 0.5,
    y: 0.855,
    width: 0.94,
    height: 0.15,
    // Renderer font units scale as min(boxW,boxH) × (units/300): at 1080p the
    // box is 162px tall, so 90 units ≈ 49px — projection-size lyrics.
    fontSize: 90,
    color: isTitle ? "#4be3b1" : "#ffffff",
    bold: true,
    italic: isTitle,
    lineHeight: 1.25,
    backgroundColor: "#123a6e",
    backgroundOpacity: 0.85,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "#3d7bc9",
    layer: LYRIC_BOX_LAYER,
    shadow: { enabled: true, color: "rgba(0,0,0,0.55)", blur: 8, x: 0, y: 2 },
  };
}

function badgeObjects(number: number, book: "new-song" | "appendix"): TextBoxConfig[] {
  // Circle geometry: at 1080p the badge is ~118px across — width/height
  // fractions differ because the canvas is 16:9.
  const circle = {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text: "",
    x: 0.918,
    y: 0.105,
    width: 0.0615,
    height: 0.109,
    backgroundColor: "#0b7f8c",
    backgroundOpacity: 0.95,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: "#ffffff",
    layer: 2,
    shadow: { enabled: true, color: "rgba(0,0,0,0.4)", blur: 6, x: 0, y: 2 },
  } as TextBoxConfig;
  const numberBox = {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text: String(number),
    x: 0.918,
    y: 0.098,
    width: 0.0615,
    height: 0.07,
    fontSize: 107, // ≈42px inside the 118px badge at 1080p
    color: "#ffffff",
    bold: true,
    backgroundOpacity: 0,
    borderWidth: 0,
    layer: 3,
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
  } as TextBoxConfig;
  const labelBox = {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text: book === "appendix" ? "APPENDIX" : "NEW SONG",
    x: 0.918,
    y: 0.152,
    width: 0.0615,
    height: 0.035,
    fontSize: 28, // ≈11px — the small caption inside the badge
    color: "#ffffff",
    bold: true,
    letterSpacing: 0.5,
    backgroundOpacity: 0,
    borderWidth: 0,
    layer: 4,
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
  } as TextBoxConfig;
  return [circle, numberBox, labelBox];
}

/** One slide for one song section: the lyric line(s) inside a lower-third
 *  banner — the banner IS the text box background, so lyrics can't bleed
 *  outside it — plus the circular song-number badge top-right when the song
 *  carries hymn-book numbering. Title sections render in the accent green
 *  of the source system; lyric sections in white. */
export function songSlideForSection(song: Song, section: SongSection): Slide {
  const slide = cleanSlide("song", `${song.title} — ${section.label}`);
  const isTitle = /^title$/i.test(section.label.trim());
  slide.objects = [
    lyricTextBox(section.text, isTitle),
    ...(song.number != null ? badgeObjects(song.number, song.book ?? "new-song") : []),
  ];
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
