// Songs pipeline tests — pin the generation contract for lyric slides:
// lower-third banner with the lyrics inside it, circular number badge,
// title-first styling.
import { describe, it, expect } from "vitest";
import { songSlides, songSlideForSection, blankSong, cleanSlide } from "./content";
import type { Song } from "./types";
import type { TextBoxConfig } from "../timer/types";

function makeSong(): Song {
  const song = blankSong("Test Hymn");
  song.sections = [
    { id: "s1", label: "Title", text: "Test Hymn" },
    { id: "s2", label: "Verse 1", text: "Line one\nLine two" },
    { id: "s3", label: "Verse 1", text: "" }, // empty — must not generate
    { id: "s4", label: "Chorus", text: "Final chorus line" },
  ];
  return song;
}

function numberedSong(): Song {
  const song = makeSong();
  song.number = 132;
  song.book = "new-song";
  return song;
}

/** Mirror of the renderer's effective-font math: overlays scale fontSize
 *  units as min(boxW, boxH) × (fontUnits/300) CSS px. */
function effectiveFontPx(canvasH: number, box: { width: number; height: number }, units: number): number {
  const boxH = box.height * canvasH;
  const boxW = box.width * canvasH * (16 / 9);
  return Math.min(boxH, boxW) * (units / 300);
}

describe("songSlides", () => {
  it("generates one slide per non-empty section, in order", () => {
    const slides = songSlides(makeSong());
    expect(slides).toHaveLength(3);
    expect(slides[0].name).toBe("Test Hymn — Title");
    expect(slides[1].name).toBe("Test Hymn — Verse 1");
    expect(slides[2].name).toBe("Test Hymn — Chorus");
  });

  it("puts the section text in the lyric banner object with line breaks intact", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const lyric = slide.objects[0] as TextBoxConfig;
    expect(lyric.text).toBe("Line one\nLine two");
  });

  it("the banner is the lyric box background — text cannot bleed outside it", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const lyric = slide.objects[0] as TextBoxConfig;
    // the containment guarantee: the bar is a property of the text box
    // itself, so the visuals grow with the text by construction
    expect(lyric.backgroundOpacity).toBeGreaterThan(0.5);
    expect(lyric.width).toBeGreaterThanOrEqual(0.9); // lower-third strip span
    expect(lyric.y).toBeGreaterThan(0.7); // bottom of screen
  });

  it("renders lyrics large enough to read from the back row", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const lyric = slide.objects[0] as TextBoxConfig;
    const px = effectiveFontPx(1080, lyric, lyric.fontSize);
    expect(px).toBeGreaterThanOrEqual(30);
  });

  it("styles the title section in accent italic; verses in white", () => {
    const song = makeSong();
    const title = songSlideForSection(song, song.sections[0]).objects[0] as TextBoxConfig;
    const verse = songSlideForSection(song, song.sections[1]).objects[0] as TextBoxConfig;
    expect(title.italic).toBe(true);
    expect(title.color).not.toBe(verse.color);
    expect(verse.italic).toBe(false);
  });

  it("adds the circular number badge only for hymn-book songs", () => {
    const plain = songSlideForSection(makeSong(), makeSong().sections[1]);
    expect(plain.objects).toHaveLength(1); // banner only

    const numbered = songSlideForSection(numberedSong(), numberedSong().sections[1]);
    expect(numbered.objects).toHaveLength(4); // banner + circle + number + label
    const circle = numbered.objects[1] as TextBoxConfig;
    const numberBox = numbered.objects[2] as TextBoxConfig;
    const label = numbered.objects[3] as TextBoxConfig;
    expect(circle.borderRadius).toBeGreaterThanOrEqual(999); // circular
    expect(numberBox.text).toBe("132");
    expect(label.text).toBe("NEW SONG");
    // badge sits top-right
    expect(circle.x).toBeGreaterThan(0.85);
    expect(circle.y).toBeLessThan(0.2);
  });

  it("labels appendix songs as APPENDIX in the badge", () => {
    const song = numberedSong();
    song.book = "appendix";
    const slide = songSlideForSection(song, song.sections[1]);
    expect((slide.objects[3] as TextBoxConfig).text).toBe("APPENDIX");
  });

  it("keeps the scene elements hidden — lyric slides render through objects", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    expect(slide.timer.visible).toBe(false);
    expect(slide.clock.enabled).toBe(false);
    expect(slide.bible.visible).toBe(false);
    expect(slide.message.visible).toBe(false);
    expect(slide.title.visible).toBe(false);
  });

  it("marks slides with the song kind and a fade transition", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    expect(slide.kind).toBe("song");
    expect(slide.transition).toBe("fade");
  });
});

describe("blankSong", () => {
  it("starts with a verse and a chorus so the structure is discoverable", () => {
    const song = blankSong();
    expect(song.sections.map((s) => s.label)).toEqual(["Verse 1", "Chorus"]);
  });
});

describe("cleanSlide", () => {
  it("hides all scene elements and clears objects", () => {
    const slide = cleanSlide("custom");
    expect(slide.timer.visible).toBe(false);
    expect(slide.title.visible).toBe(false);
    expect(slide.message.visible).toBe(false);
    expect(slide.objects).toEqual([]);
  });
});
