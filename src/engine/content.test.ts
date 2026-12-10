// Songs pipeline tests — the lyrics workflow was built but never exercised
// end-to-end; these tests pin the generation contract so it can't silently
// break (e.g. the invisible-title regression these tests were written with).
import { describe, it, expect } from "vitest";
import { songSlides, songSlideForSection, blankSong, cleanSlide } from "./content";
import type { Song } from "./types";

function makeSong(): Song {
  const song = blankSong("Test Hymn");
  song.sections = [
    { id: "s1", label: "Verse 1", text: "Line one\nLine two\nLine three" },
    { id: "s2", label: "Chorus", text: "Sing it out\nLoud and clear" },
    { id: "s3", label: "Verse 2", text: "" }, // empty — must not generate
    { id: "s4", label: "Verse 3", text: "Final verse line" },
  ];
  return song;
}

/** Mirror of the renderer's effective-font math: the overlay scales
 *  fontSize units as min(boxW, boxH) × (fontSize/300) CSS px. */
function effectiveFontPx(canvasHeight: number, boxHeightFrac: number, boxWidthFrac: number, fontUnits: number): number {
  const boxH = boxHeightFrac * canvasHeight;
  const boxW = boxWidthFrac * (canvasHeight * (16 / 9));
  return Math.min(boxH, boxW) * (fontUnits / 300);
}

describe("songSlides", () => {
  it("generates one slide per non-empty section, in order", () => {
    const slides = songSlides(makeSong());
    expect(slides).toHaveLength(3);
    expect(slides[0].name).toBe("Test Hymn — Verse 1");
    expect(slides[1].name).toBe("Test Hymn — Chorus");
    expect(slides[2].name).toBe("Test Hymn — Verse 3");
  });

  it("puts section lyrics in the message element with line breaks intact", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
    expect(slide.message.visible).toBe(true);
    expect(slide.message.text).toBe("Line one\nLine two\nLine three");
  });

  it("shows the song title as a visible caption", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
    expect(slide.title.visible).toBe(true);
    expect(slide.title.text).toBe("Test Hymn");
  });

  it("renders the title caption at a legible size — regression test for the 4.5px invisible-title bug", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
    const px = effectiveFontPx(1080, slide.title.size.height, slide.title.size.width, slide.title.style.fontSize);
    // A caption should be small but never invisible: ≥ 14px at 1080p.
    expect(px).toBeGreaterThanOrEqual(14);
  });

  it("renders lyrics large enough to read from the back row", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
    const px = effectiveFontPx(1080, slide.message.size.height, slide.message.size.width, slide.message.style.fontSize);
    expect(px).toBeGreaterThanOrEqual(28);
  });

  it("keeps every other scene element hidden — lyrics slides carry no timer/clock/bible noise", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
    expect(slide.timer.visible).toBe(false);
    expect(slide.clock.enabled).toBe(false);
    expect(slide.bible.visible).toBe(false);
    expect(slide.song.visible).toBe(false);
    expect(slide.media.enabled).toBe(false);
    expect(slide.objects).toHaveLength(0);
  });

  it("marks slides with the song kind and a fade transition", () => {
    const slide = songSlideForSection(makeSong(), makeSong().sections[0]);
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
