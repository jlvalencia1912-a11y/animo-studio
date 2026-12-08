// Engine-side scripture scene helpers (Milestone F follow-up).
//
// The AnimoTimer bible experience is OBJECT-based: the verse text and the
// reference line are independent text box objects, continuously synced from
// the bible config (reference/verses/style). Generated scripture slides copy
// that scene verbatim, so the engine must replicate the same sync whenever
// the bible config changes — otherwise navigation and font edits would not
// reach the visible objects.
import type { BibleConfig, BibleSettings, BibleVerse, CanvasObject, TextBoxConfig } from "../timer/types";
import { BIBLE_VERSE_OBJECT_ID, BIBLE_REFERENCE_OBJECT_ID } from "../timer/types";
import {
  syncBibleVerseObject,
  syncBibleReferenceObject,
  fetchBiblePassage,
  preloadBibleChapter,
  parseReference,
} from "../timer/utils/bible";
import type { Slide } from "./types";

export function hasSyncedBibleObjects(slide: Slide): boolean {
  return slide.objects.some((o) => o.id === BIBLE_VERSE_OBJECT_ID);
}

/** Re-sync the verse/reference objects from the slide's bible config after a
 *  change. `changed` follows the timer semantics: text/visibility always
 *  re-sync; style/position/size only when those keys are part of the change. */
export function syncObjectsForBible(
  objects: CanvasObject[],
  bible: BibleConfig,
  changed: Partial<BibleConfig>,
): CanvasObject[] {
  return objects.map((obj) => {
    if (obj.id === BIBLE_VERSE_OBJECT_ID) {
      return syncBibleVerseObject(obj as TextBoxConfig, bible, changed) as CanvasObject;
    }
    if (obj.id === BIBLE_REFERENCE_OBJECT_ID) {
      return syncBibleReferenceObject(obj as TextBoxConfig, bible, changed) as CanvasObject;
    }
    return obj;
  });
}

/** Apply a bible config patch to a slide AND re-sync the visible objects in
 *  the same mutation — the engine equivalent of the timer's updateBible. */
export function applyBiblePatch(slide: Slide, patch: Partial<BibleConfig>): Partial<Slide> {
  const bible = { ...slide.bible, ...patch };
  return {
    bible,
    objects: syncObjectsForBible(slide.objects, bible, patch),
  };
}

function stepSize(bible: BibleConfig): number {
  return Math.max(1, Math.min(5, bible.versesPerSlide || 1));
}

/** Pure verse navigation within the loaded verses — mirrors the timer's
 *  navigateBibleVerse. Returns null when the edge of the loaded passage is
 *  reached (caller should try extendBiblePassage instead). */
export function navigateBiblePatch(
  slide: Slide,
  direction: "next" | "prev",
): Partial<BibleConfig> | null {
  const bible = slide.bible;
  if (!bible.verses.length) return null;
  const step = stepSize(bible);
  const delta = direction === "next" ? step : -step;
  const nextIndex = Math.max(0, Math.min(bible.verses.length - 1, bible.currentVerseIndex + delta));
  if (nextIndex === bible.currentVerseIndex) return null;
  return { currentVerseIndex: nextIndex };
}

/** Extend the passage one verse into the chapter (fetching the chapter into
 *  the cache when needed) — mirrors the timer's extendBiblePassage. */
export async function extendBiblePatch(
  slide: Slide,
  direction: "next" | "prev",
  settings: BibleSettings,
  apiKey?: string,
): Promise<Partial<BibleConfig> | null> {
  const bible = slide.bible;
  if (!bible.verses.length) return null;
  const currentVerse = bible.verses[bible.currentVerseIndex];
  if (!currentVerse) return null;
  const parsed = parseReference(bible.reference);
  if (!parsed) return null;

  const nextVerseNumber = direction === "next" ? currentVerse.number + 1 : currentVerse.number - 1;
  if (nextVerseNumber < 1) return null;

  await preloadBibleChapter(bible.reference, bible.translation, settings, apiKey);
  const reference = `${parsed.book} ${parsed.chapter}:${nextVerseNumber}`;
  const result = await fetchBiblePassage(reference, bible.translation, settings, apiKey);
  if (result.error || !result.verses.length) return null;

  const newVerse: BibleVerse = result.verses[0];
  // Already have this verse (chapter-cached passages can overlap) — just move.
  const existingIndex = bible.verses.findIndex((v) => v.number === newVerse.number);
  if (existingIndex >= 0) {
    return { currentVerseIndex: existingIndex };
  }
  if (direction === "next") {
    return {
      verses: [...bible.verses, newVerse],
      currentVerseIndex: bible.verses.length,
    };
  }
  return {
    verses: [newVerse, ...bible.verses],
    currentVerseIndex: 0,
  };
}
