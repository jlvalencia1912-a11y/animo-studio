import type { BibleProvider, BibleProviderContext, BibleResult } from "../types";
import type { BibleTranslation, BibleVerse } from "../../types";
import { BIBLE_BOOKS, parseReference, validateBibleReference } from "../reference";
import { readDir, readTextFile, exists } from "@tauri-apps/plugin-fs";
import { join, basename } from "@tauri-apps/api/path";

interface BooksIndex {
  id?: string;
  name?: string;
  abbreviation?: string;
  language?: string;
  books?: Array<{ name: string; file?: string } | string>;
}

interface ParsedBook {
  chapters: Record<number, BibleVerse[]>;
}

const MAX_BOOK_CACHE = 5;
const bookCache = new Map<string, ParsedBook>();

function cacheKey(translationId: string, book: string): string {
  return `${translationId}///${book}`;
}

function getCachedBook(translationId: string, book: string): ParsedBook | undefined {
  return bookCache.get(cacheKey(translationId, book));
}

function setCachedBook(translationId: string, book: string, parsed: ParsedBook) {
  const key = cacheKey(translationId, book);
  if (bookCache.has(key)) {
    bookCache.delete(key);
  } else if (bookCache.size >= MAX_BOOK_CACHE) {
    const oldest = bookCache.keys().next().value;
    if (oldest !== undefined) bookCache.delete(oldest);
  }
  bookCache.set(key, parsed);
}

function parseVerses(raw: unknown[]): BibleVerse[] {
  return raw.map((v, i) => {
    if (typeof v === "string") {
      return { number: i + 1, text: v.trim() };
    }
    if (v && typeof v === "object") {
      const obj = v as Record<string, unknown>;
      const number = typeof obj.number === "number" ? obj.number : i + 1;
      const text = typeof obj.text === "string" ? obj.text.trim() : String(obj.text ?? "");
      return { number, text };
    }
    return { number: i + 1, text: String(v ?? "") };
  });
}

function parseBookFile(content: string): ParsedBook {
  const data = JSON.parse(content);
  const chapters: Record<number, BibleVerse[]> = {};

  if (data && typeof data === "object" && !Array.isArray(data)) {
    if (Array.isArray(data.chapters)) {
      for (const ch of data.chapters) {
        const num = ch?.chapter ?? ch?.number;
        if (num !== undefined && Array.isArray(ch.verses ?? ch)) {
          chapters[Number(num)] = parseVerses(ch.verses ?? ch);
        }
      }
    } else if (data.chapters && typeof data.chapters === "object") {
      for (const [key, value] of Object.entries(data.chapters)) {
        if (Array.isArray(value)) {
          chapters[parseInt(key, 10)] = parseVerses(value);
        }
      }
    } else {
      for (const [key, value] of Object.entries(data)) {
        if (Array.isArray(value)) {
          chapters[parseInt(key, 10)] = parseVerses(value);
        }
      }
    }
  } else if (Array.isArray(data)) {
    for (const v of data) {
      if (v && typeof v === "object") {
        const chapter = typeof v.chapter === "number" ? v.chapter : 1;
        if (!chapters[chapter]) chapters[chapter] = [];
        chapters[chapter].push({
          number:
            typeof v.number === "number"
              ? v.number
              : chapters[chapter].length + 1,
          text: typeof v.text === "string" ? v.text.trim() : String(v.text ?? ""),
        });
      } else if (typeof v === "string") {
        const chapter = 1;
        if (!chapters[chapter]) chapters[chapter] = [];
        chapters[chapter].push({
          number: chapters[chapter].length + 1,
          text: v.trim(),
        });
      }
    }
  }

  for (const ch of Object.values(chapters)) {
    ch.sort((a, b) => a.number - b.number);
  }

  return { chapters };
}

async function readBooksJson(dir: string): Promise<BooksIndex | null> {
  try {
    const path = await join(dir, "Books.json");
    const text = await readTextFile(path);
    return JSON.parse(text) as BooksIndex;
  } catch {
    return null;
  }
}

async function safeReadDir(path: string): Promise<{ name: string; isDirectory: boolean; isFile: boolean }[]> {
  try {
    const entries = await readDir(path);
    return entries.map((e) => ({ name: e.name, isDirectory: e.isDirectory, isFile: e.isFile }));
  } catch {
    return [];
  }
}

async function isTranslationFolder(path: string): Promise<boolean> {
  const booksJson = await readBooksJson(path);
  if (booksJson) return true;
  const entries = await safeReadDir(path);
  return entries.some(
    (e) => e.isFile && e.name.toLowerCase().endsWith(".json") && BIBLE_BOOKS.includes(e.name.replace(/\.json$/i, "")),
  );
}

function fileNameForBook(booksIndex: BooksIndex | null, book: string): string {
  if (booksIndex?.books) {
    for (const b of booksIndex.books) {
      if (typeof b === "string") {
        if (b === book) return `${b}.json`;
      } else if (b.name === book) {
        return b.file ?? `${b.name}.json`;
      }
    }
  }
  return `${book}.json`;
}

export const localJsonProvider: BibleProvider = {
  id: "localJson",
  name: "Local JSON",
  requiresApiKey: false,

  async getTranslations(ctx: BibleProviderContext): Promise<BibleTranslation[]> {
    const root = ctx.localJsonPath;
    if (!root) return [];

    const translations: BibleTranslation[] = [];

    if (await isTranslationFolder(root)) {
      const index = await readBooksJson(root);
      const name = index?.name ?? (await basename(root));
      const id = index?.id ?? name;
      translations.push({
        id,
        name,
        abbreviation: index?.abbreviation,
        provider: "localJson",
        language: index?.language,
      });
      return translations;
    }

    const entries = await safeReadDir(root);
    for (const entry of entries) {
      if (!entry.isDirectory) continue;
      const dir = await join(root, entry.name);
      const index = await readBooksJson(dir);
      if (!index && !(await isTranslationFolder(dir))) continue;
      const name = index?.name ?? entry.name;
      const id = index?.id ?? entry.name;
      translations.push({
        id,
        name,
        abbreviation: index?.abbreviation,
        provider: "localJson",
        language: index?.language,
      });
    }

    return translations;
  },

  async fetchPassage(
    reference: string,
    translationId: string,
    ctx: BibleProviderContext,
  ): Promise<BibleResult> {
    if (!validateBibleReference(reference)) {
      return { text: "", reference, translation: translationId, verses: [], error: "Invalid reference format" };
    }

    const parsed = parseReference(reference);
    if (!parsed) {
      return { text: "", reference, translation: translationId, verses: [], error: "Invalid reference format" };
    }

    const root = ctx.localJsonPath;
    if (!root) {
      return { text: "", reference, translation: translationId, verses: [], error: "No local Bible library folder configured" };
    }

    let translationDir: string;
    const subDir = await join(root, translationId);
    if (await exists(subDir)) {
      translationDir = subDir;
    } else if (await isTranslationFolder(root)) {
      translationDir = root;
    } else {
      return { text: "", reference, translation: translationId, verses: [], error: `Translation ${translationId} not found` };
    }

    const booksIndex = await readBooksJson(translationDir);
    const bookFile = fileNameForBook(booksIndex, parsed.book);
    const bookPath = await join(translationDir, bookFile);

    if (!(await exists(bookPath))) {
      return { text: "", reference, translation: translationId, verses: [], error: `${parsed.book} not found` };
    }

    let parsedBook = getCachedBook(translationId, parsed.book);
    if (!parsedBook) {
      try {
        const content = await readTextFile(bookPath);
        parsedBook = parseBookFile(content);
        setCachedBook(translationId, parsed.book, parsedBook);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { text: "", reference, translation: translationId, verses: [], error: message };
      }
    }

    const chapterVerses = parsedBook.chapters[parsed.chapter];
    if (!chapterVerses || chapterVerses.length === 0) {
      return {
        text: "",
        reference,
        translation: translationId,
        verses: [],
        error: `${parsed.book} ${parsed.chapter} not found`,
      };
    }

    const text = chapterVerses.map((v) => `${v.number}. ${v.text}`).join("\n");
    return { text, reference, translation: translationId, verses: chapterVerses };
  },
};
