import type { BibleProviderContext, BibleResult } from "./types";
import type { BibleVerse, BibleSettings } from "../types";
import { getBibleProvider } from "./providers";
import { getCachedChapter, saveCachedChapter } from "./cache";
import { buildReference, parseReference } from "./reference";

function getVerseRange(verses: string): { start: number; end: number } | null {
  if (!verses) return null;
  const parts = verses.split("-").map((v) => parseInt(v, 10));
  const start = parts[0];
  if (isNaN(start)) return null;
  const end = parts[1];
  return { start, end: isNaN(end) ? start : end };
}

function extractPassageFromChapter(
  reference: string,
  chapterVerses: BibleVerse[],
  translationId: string,
): BibleResult {
  const parsed = parseReference(reference);
  const range = parsed ? getVerseRange(parsed.verses) : null;
  const verses = range
    ? chapterVerses.filter((v) => v.number >= range.start && v.number <= range.end)
    : chapterVerses;
  const text = verses.map((v) => `${v.number}. ${v.text}`).join("\n");
  return { text, reference, translation: translationId, verses };
}

export async function fetchBiblePassage(
  reference: string,
  translationId: string,
  settings: BibleSettings,
  apiKey?: string,
): Promise<BibleResult> {
  const provider = getBibleProvider(settings.provider);
  if (!provider) {
    return { text: "", reference, translation: translationId, verses: [], error: "Bible provider not configured" };
  }
  if (provider.id === "custom") {
    return { text: "", reference, translation: translationId, verses: [] };
  }

  const ctx: BibleProviderContext = { apiKey, endpoint: settings.apiBibleEndpoint, localJsonPath: settings.localJsonPath };

  const parsed = parseReference(reference);
  if (!parsed) {
    return { text: "", reference, translation: translationId, verses: [], error: "Invalid reference format" };
  }

  const chapterRef = buildReference({ book: parsed.book, chapter: parsed.chapter, verses: "" });

  // Local JSON keeps its own in-memory book cache and should not be duplicated
  // to the app-data cache; always fetch the chapter from the provider.
  if (provider.id === "localJson") {
    const chapterResult = await provider.fetchPassage(chapterRef, translationId, ctx);
    if (chapterResult.error || !chapterResult.verses.length) {
      return chapterResult;
    }
    return extractPassageFromChapter(reference, chapterResult.verses, translationId);
  }

  // Try cache for the chapter first
  const cachedChapter = await getCachedChapter(translationId, parsed.book, parsed.chapter);
  if (cachedChapter) {
    return extractPassageFromChapter(reference, cachedChapter.verses, translationId);
  }

  // Fetch the whole chapter so navigation does not require additional API calls
  const chapterResult = await provider.fetchPassage(chapterRef, translationId, ctx);
  if (chapterResult.error || !chapterResult.verses.length) {
    return chapterResult;
  }

  await saveCachedChapter(translationId, parsed.book, parsed.chapter, {
    reference: chapterRef,
    translation: translationId,
    verses: chapterResult.verses,
    cachedAt: Date.now(),
  });

  return extractPassageFromChapter(reference, chapterResult.verses, translationId);
}

export async function preloadBibleChapter(
  reference: string,
  translationId: string,
  settings: BibleSettings,
  apiKey?: string,
): Promise<void> {
  const parsed = parseReference(reference);
  if (!parsed) return;
  const chapterRef = buildReference({ book: parsed.book, chapter: parsed.chapter, verses: "" });
  const provider = getBibleProvider(settings.provider);
  if (provider?.id !== "localJson") {
    const cached = await getCachedChapter(translationId, parsed.book, parsed.chapter);
    if (cached) return;
  }
  await fetchBiblePassage(chapterRef, translationId, settings, apiKey);
}

export async function loadBibleTranslations(settings: BibleSettings, apiKey?: string) {
  const provider = getBibleProvider(settings.provider);
  if (!provider) return [];
  const ctx: BibleProviderContext = { apiKey, endpoint: settings.apiBibleEndpoint, localJsonPath: settings.localJsonPath };
  return provider.getTranslations(ctx);
}
