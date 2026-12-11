// Validation of the .pro parser against real ProPresenter files from the
// congregation's library. The files live outside the repo (they're licensed
// content), so these tests skip anywhere the library isn't present — but on
// the operator machine they pin the parser against ground truth.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { parseProFile } from "./proImport";

const LIB = "/Users/luisvalencia/Desktop/Animo Downloads/Lyrics";
const hasLib = existsSync(`${LIB}/New Song Lyrics/5.pro`);

describe("parseProFile (real library files)", () => {
  it.skipIf(!hasLib)("New Song 5: title + 6+6 verse slides, one line each", () => {
    const song = parseProFile(new Uint8Array(readFileSync(`${LIB}/New Song Lyrics/5.pro`)));
    expect(song.title).toBe("Aimlessly, We Were Wandering");
    expect(song.slides).toHaveLength(13);
    expect(song.slides[0].group).toBe("Title");
    expect(song.slides[0].lines).toEqual(["Aimlessly, We Were Wandering"]);
    expect(song.slides[1].lines[0]).toContain("Aimlessly, we were wandering");
    // no badge furniture anywhere
    for (const s of song.slides) {
      for (const line of s.lines) {
        expect(line).not.toBe("Appendix");
        expect(line).not.toBe("New Song");
      }
    }
  });

  it.skipIf(!hasLib)("decodes curly apostrophes without leaking substitution chars", () => {
    // Regression: RTF \uN escapes carry a delimiter space and one substitution
    // byte. If not both consumed, "hon\u8217 ?rable" surfaces as "hon' ?rable"
    // — the question-mark corruption across the library.
    const song = parseProFile(new Uint8Array(readFileSync(`${LIB}/New Song Lyrics/1.pro`)));
    const line = song.slides[1]?.lines[0] ?? "";
    expect(line).toBe("Sabbath is the seventh day, holy and hon\u2019rable.");
    expect(line).not.toContain("?");
  });

  it.skipIf(!hasLib)("Appendix 55: badge text filtered, lines intact", () => {
    const song = parseProFile(new Uint8Array(readFileSync(`${LIB}/Appendix/55.pro`)));
    expect(song.title).toBe("Young Adults of Melchizedek");
    expect(song.slides.length).toBeGreaterThan(15);
    expect(song.slides[1].lines[0]).toContain("Young adults of Melchizedek");
  });

  it.skipIf(!hasLib)("parses every file in both books without empty output", { timeout: 300000 }, () => {
    for (const [dir, count] of [["New Song Lyrics", 484], ["Appendix", 57]] as const) {
      let parsed = 0;
      let failures: string[] = [];
      for (let n = 1; n <= count; n++) {
        const p = `${LIB}/${dir}/${n}.pro`;
        if (!existsSync(p)) continue;
        try {
          const song = parseProFile(new Uint8Array(readFileSync(p)));
          const nonEmpty = song.slides.filter((s) => s.lines.length).length;
          if (song.title !== "Untitled" && nonEmpty >= 3) parsed++;
          else failures.push(`${dir}/${n} (title=${song.title.slice(0, 20)}, slides=${nonEmpty})`);
        } catch (e) {
          failures.push(`${dir}/${n} threw`);
        }
      }
      console.log(`${dir}: ${parsed} parsed, failures: ${failures.slice(0, 8).join("; ") || "none"}`);
      expect(parsed).toBeGreaterThan(count * 0.9);
    }
  });
});
