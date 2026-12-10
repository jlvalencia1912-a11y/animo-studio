// .pro hymn import: ProPresenter files → Songs library entries.
// Numbering comes from the filename (17.pro → song 17), the book from the
// parent folder ("Appendix" → appendix, anything else → New Song) — matching
// how the congregation's library is organized on disk.
import { parseProFile } from "./proImport";
import { uid, type Song } from "./types";

export interface ImportedSongResult {
  file: string;
  song?: Song;
  error?: string;
}

/** Convert a parsed .pro into a library Song. Each .pro slide becomes one
 *  section (labelled by its cue group), so generation reproduces the source
 *  slide-for-slide: title first, then lyric lines in order. */
export function proSongToSong(
  pro: ReturnType<typeof parseProFile>,
  number?: number,
  book?: "new-song" | "appendix",
): Song {
  const now = Date.now();
  const sections = pro.slides
    .filter((s) => s.lines.length > 0)
    .map((s) => ({
      id: uid(),
      label: s.group,
      text: s.lines.join("\n"),
    }));
  return {
    id: uid(),
    title: pro.title,
    number,
    book,
    sections,
    createdAt: now,
    updatedAt: now,
  };
}

export function numberFromFilename(path: string): number | undefined {
  const base = path.split(/[\\/]/).pop() ?? "";
  const m = /^(\d+)\.pro$/i.exec(base.trim());
  return m ? parseInt(m[1], 10) : undefined;
}

export function bookFromPath(path: string): "new-song" | "appendix" {
  return /appendix/i.test(path) ? "appendix" : "new-song";
}

/** Import one .pro file (bytes already read). Returns a result either way
 *  so batch imports can report skips instead of dying on the first one. */
export function importProBytes(file: string, data: Uint8Array): ImportedSongResult {
  try {
    const pro = parseProFile(data);
    const sections = pro.slides.filter((s) => s.lines.length > 0);
    if (pro.title === "Untitled" && sections.length === 0) {
      return {
        file,
        error: "Unsupported newer ProPresenter format — re-export from ProPresenter 7 or edit manually",
      };
    }
    if (!sections.length) {
      return { file, error: "No lyric text found in file" };
    }
    return { file, song: proSongToSong(pro, numberFromFilename(file), bookFromPath(file)) };
  } catch (e) {
    return { file, error: e instanceof Error ? e.message : "Parse failed" };
  }
}
