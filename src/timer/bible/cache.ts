import { readTextFile, writeTextFile, exists, mkdir, remove } from "@tauri-apps/plugin-fs";
import { BaseDirectory } from "@tauri-apps/plugin-fs";
import type { BibleResult } from "./types";
import type { BibleVerse } from "../types";
import { parseReference } from "./reference";

const CACHE_DIR = "bible-cache";

interface CacheEntry {
  reference: string;
  translation: string;
  verses: BibleVerse[];
  cachedAt: number;
}

function cachePath(translationId: string, book: string, chapter: number): string {
  return `${CACHE_DIR}/${translationId}/${book}/${chapter}.json`;
}

export async function getCachedChapter(translationId: string, book: string, chapter: number): Promise<CacheEntry | null> {
  try {
    const path = cachePath(translationId, book, chapter);
    if (!(await exists(path, { baseDir: BaseDirectory.AppData }))) return null;
    const text = await readTextFile(path, { baseDir: BaseDirectory.AppData });
    return JSON.parse(text) as CacheEntry;
  } catch {
    return null;
  }
}

export async function saveCachedChapter(
  translationId: string,
  book: string,
  chapter: number,
  entry: CacheEntry,
): Promise<void> {
  try {
    const dir = `${CACHE_DIR}/${translationId}/${book}`;
    if (!(await exists(dir, { baseDir: BaseDirectory.AppData }))) {
      await mkdir(dir, { baseDir: BaseDirectory.AppData, recursive: true });
    }
    await writeTextFile(cachePath(translationId, book, chapter), JSON.stringify(entry, null, 2), {
      baseDir: BaseDirectory.AppData,
    });
  } catch {
    // ignore cache write failures
  }
}

export async function getCachedPassage(
  reference: string,
  translationId: string,
): Promise<BibleResult | null> {
  const parsed = parseReference(reference);
  if (!parsed) return null;
  const cached = await getCachedChapter(translationId, parsed.book, parsed.chapter);
  if (!cached) return null;
  const range = getVerseRange(parsed.verses);
  const verses = cached.verses.filter((v) => {
    if (!range) return true;
    return v.number >= range.start && v.number <= range.end;
  });
  if (!verses.length) return null;
  const text = verses.map((v) => `${v.number}. ${v.text}`).join("\n");
  return {
    text,
    reference,
    translation: translationId,
    verses,
  };
}

export async function clearBibleCache(): Promise<void> {
  try {
    if (await exists(CACHE_DIR, { baseDir: BaseDirectory.AppData })) {
      await remove(CACHE_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
    }
  } catch {
    // ignore
  }
}

function getVerseRange(verses: string): { start: number; end: number } | null {
  if (!verses) return null;
  const parts = verses.split("-").map((v) => parseInt(v, 10));
  const start = parts[0];
  if (isNaN(start)) return null;
  const end = parts[1];
  return { start, end: isNaN(end) ? start : end };
}
