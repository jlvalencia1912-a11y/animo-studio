// Songs pipeline tests — pin the generation contract for lyric slides:
// the original banner artwork (bottom strip + sphere badge images) with
// lyrics inside the strip and the song number inside the sphere.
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
 *  units as min(STAGE width, height) × (fontUnits/300) CSS px. */
function effectiveFontPx(canvasH: number, units: number): number {
  return canvasH * (units / 300);
}

describe("songSlides", () => {
  it("generates one slide per non-empty section, in order", () => {
    const slides = songSlides(makeSong());
    expect(slides).toHaveLength(3);
    expect(slides[0].name).toBe("Test Hymn — Title");
    expect(slides[1].name).toBe("Test Hymn — Verse 1");
    expect(slides[2].name).toBe("Test Hymn — Chorus");
  });

  it("puts the section text in the lyric object with line breaks intact", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const lyric = slide.objects[1] as TextBoxConfig;
    expect(lyric.text).toBe("Line one\nLine two");
  });

  it("renders the banner strip artwork bottom-anchored with the lyrics inside its band", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const strip = slide.objects[0];
    expect("file" in strip && strip.file).toBe("/lyrics/lyric-strip.png");
    // strip overscans slightly past both edges, bottom of screen
    expect(strip.width).toBeGreaterThanOrEqual(1.0);
    expect(strip.y + strip.height / 2).toBeCloseTo(1.0, 1);
    // lyrics sit inside the strip's vertical band
    const lyric = slide.objects[1] as TextBoxConfig;
    const stripTop = strip.y - strip.height / 2;
    expect(lyric.y).toBeGreaterThan(stripTop);
    expect(lyric.y).toBeLessThanOrEqual(1.0);
  });

  it("renders lyrics large enough to read from the back row", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[1]);
    const lyric = slide.objects[1] as TextBoxConfig;
    const px = effectiveFontPx(1080, lyric.fontSize);
    expect(px).toBeGreaterThanOrEqual(30);
    expect(px).toBeLessThanOrEqual(70); // readable, not overwhelming
  });

  it("styles the title section italic and larger; everything white", () => {
    const song = makeSong();
    const title = songSlideForSection(song, song.sections[0]).objects[1] as TextBoxConfig;
    const verse = songSlideForSection(song, song.sections[1]).objects[1] as TextBoxConfig;
    expect(title.italic).toBe(true);
    expect(title.color).toBe("#ffffff");
    expect(verse.color).toBe("#ffffff");
    expect(verse.italic).toBe(false);
    expect(title.fontSize).toBeGreaterThan(verse.fontSize);
  });

  it("adds the sphere badge artwork with number and label only for hymn-book songs", () => {
    const plain = songSlideForSection(makeSong(), makeSong().sections[1]);
    expect(plain.objects).toHaveLength(2); // strip + lyrics

    const numbered = songSlideForSection(numberedSong(), numberedSong().sections[1]);
    expect(numbered.objects).toHaveLength(5); // strip + lyrics + sphere + number + label
    const sphere = numbered.objects[2];
    const numberBox = numbered.objects[3] as TextBoxConfig;
    const label = numbered.objects[4] as TextBoxConfig;
    expect("file" in sphere && sphere.file).toBe("/lyrics/lyric-badge.png");
    expect(numberBox.text).toBe("132");
    expect(label.text).toBe("NEW SONG");
    // badge sits top-right, number and label centered on the sphere
    expect(sphere.x).toBeGreaterThan(0.85);
    expect(sphere.y).toBeLessThan(0.2);
    expect(numberBox.x).toBeCloseTo(sphere.x, 2);
    expect(label.x).toBeCloseTo(sphere.x, 2);
  });

  it("labels appendix songs as APPENDIX in the badge", () => {
    const song = numberedSong();
    song.book = "appendix";
    const slide = songSlideForSection(song, song.sections[1]);
    expect((slide.objects[4] as TextBoxConfig).text).toBe("APPENDIX");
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
