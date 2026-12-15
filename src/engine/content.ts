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
  type LogoConfig,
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

/** Same passage as ONE slide carrying every verse — live prev/next steps
 *  through the verses inside the slide (navigateBiblePatch), so a service
 *  deck stays one scripture slide instead of fragmenting into many. */
export function bibleSlideFromPreset(preset: Preset, versesPerSlide = 1): Slide {
  const per = Math.max(1, Math.min(5, versesPerSlide));
  const slide = presetToSlide(preset);
  slide.id = uid();
  slide.kind = "bible";
  slide.name = preset.bible.reference || "Scripture";
  slide.bible = {
    ...slide.bible,
    reference: preset.bible.reference,
    verses: preset.bible.verses,
    currentVerseIndex: 0,
    versesPerSlide: per,
    enabled: true,
    visible: true,
  };
  slide.objects = syncObjectsForBible(slide.objects, slide.bible, {});
  return slide;
}

/** Generated lyric-slide furniture: the original banner artwork split into
 *  two transparent PNGs bundled with the app — the bottom strip and the
 *  sphere badge — plus text boxes positioned inside them. The strip image
 *  is 1024x110 (aspect 9.31): at full width it renders 0.191 of screen
 *  height, matching the original system's lower-third proportions. */

function bannerImage(): LogoConfig {
  return {
    id: uid(),
    file: "/lyrics/lyric-strip.png",
    x: 0.5,
    y: 0.9088, // bottom-anchored — the art is pre-cropped to its content,
    // so exact fit is truly edge-to-edge with nothing clipped.
    width: 1.0,
    height: 0.1824, // exact aspect match with the 1004x103 art — no letterbox

    rotation: 0,
    opacity: 1,
    rounded: 0,
    visible: true,
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
    glow: { enabled: false, color: "#000000", intensity: 0 },
    layer: 0,
    locked: false,
  };
}

function badgeImage(): LogoConfig {
  return {
    id: uid(),
    file: "/lyrics/lyric-badge.png",
    x: 0.905,
    y: 0.115,
    width: 0.095, // 170x170 art: 0.095 of 1920 ≈ 182px → 0.169 of 1080 high
    height: 0.169,
    rotation: 0,
    opacity: 1,
    rounded: 0,
    visible: true,
    shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
    glow: { enabled: false, color: "#000000", intensity: 0 },
    layer: 1,
    locked: false,
  };
}

function lyricTextBox(text: string, isTitle: boolean): TextBoxConfig {
  return {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text,
    // Centered inside the banner strip's solid band (y ≈ 0.83–0.99).
    x: 0.47,
    y: 0.905,
    width: 0.72,
    height: 0.115,
    // Renderer font units scale as min(STAGE w,h) × (units/300): at 1080p,
    // 14 units ≈ 50px lyrics, 17 units ≈ 63px titles — sizes dialed in live.
    fontSize: isTitle ? 17 : 14,
    color: "#ffffff",
    bold: true,
    italic: isTitle,
    lineHeight: 1.25,
    backgroundOpacity: 0,
    borderWidth: 0,
    layer: 2,
    shadow: { enabled: true, color: "rgba(0,0,0,0.65)", blur: 6, x: 0, y: 2 },
  };
}

function badgeTextObjects(number: number, book: "new-song" | "appendix"): TextBoxConfig[] {
  const numberBox = {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text: String(number),
    x: 0.905,
    y: 0.095,
    width: 0.085,
    height: 0.075,
    fontSize: 14, // stage-relative: ≈ 50px digits inside the sphere at 1080p
    color: "#ffffff",
    bold: true,
    backgroundOpacity: 0,
    borderWidth: 0,
    layer: 3,
    shadow: { enabled: true, color: "rgba(0,0,0,0.5)", blur: 4, x: 0, y: 1 },
  } as TextBoxConfig;
  const labelBox = {
    ...DEFAULT_TEXT_BOX,
    id: uid(),
    text: book === "appendix" ? "APPENDIX" : "NEW SONG",
    x: 0.905,
    y: 0.152,
    width: 0.085,
    height: 0.038, // tall enough that the caption never clips (overflow hidden)
    fontSize: 5.5, // ≈ 20px — largest the sphere width fits for NEW SONG
    color: "#ffffff",
    bold: true,
    letterSpacing: 0.5,
    backgroundOpacity: 0,
    borderWidth: 0,
    layer: 4,
    shadow: { enabled: true, color: "rgba(0,0,0,0.5)", blur: 3, x: 0, y: 1 },
  } as TextBoxConfig;
  return [numberBox, labelBox];
}

export function songSlideForSection(song: Song, section: SongSection): Slide {
  const slide = cleanSlide("song", `${song.title} — ${section.label}`);
  const isTitle = /^title$/i.test(section.label.trim());
  if (song.background) slide.background = { ...song.background };
  slide.objects = [
    bannerImage(),
    lyricTextBox(section.text, isTitle),
    ...(song.number != null
      ? [badgeImage(), ...badgeTextObjects(song.number, song.book ?? "new-song")]
      : []),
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
