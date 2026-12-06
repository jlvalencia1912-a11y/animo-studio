import { open } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { invoke } from "@tauri-apps/api/core";
import {
  BIBLE_VERSE_OBJECT_ID,
  BIBLE_REFERENCE_OBJECT_ID,
  DEFAULT_BIBLE_VERSE_OBJECT,
  DEFAULT_BIBLE_REFERENCE_OBJECT,
  type BibleConfig,
  type BibleVerse,
  type BibleTranslation,
  type CanvasObject,
  type TextBoxConfig,
} from "../types";
import type { BibleResult, BibleProvider, BibleProviderContext } from "../bible/types";
import {
  BIBLE_BOOKS,
  parseReference,
  buildReference,
  validateBibleReference,
  getLoadedVerseRange,
  toApiBiblePassageId,
  type ReferenceParts,
} from "../bible/reference";
import {
  fetchBiblePassage,
  preloadBibleChapter,
  loadBibleTranslations,
} from "../bible/service";
import {
  getCachedChapter,
  saveCachedChapter,
  clearBibleCache,
  getCachedPassage,
} from "../bible/cache";
import { getBibleProvider, bibleProviderList } from "../bible/providers";
import { setBibleDebug, getBibleDebug, subscribeBibleDebug, type BibleDebugInfo } from "../bible/debug";

export {
  BIBLE_BOOKS,
  parseReference,
  buildReference,
  validateBibleReference,
  getLoadedVerseRange,
  toApiBiblePassageId,
  fetchBiblePassage,
  preloadBibleChapter,
  loadBibleTranslations,
  getCachedChapter,
  saveCachedChapter,
  clearBibleCache,
  getCachedPassage,
  getBibleProvider,
  bibleProviderList,
  setBibleDebug,
  getBibleDebug,
  subscribeBibleDebug,
};
export type { BibleResult, BibleProviderContext, ReferenceParts };
export type { BibleTranslation, BibleProvider, BibleDebugInfo };

export function getBibleTranslationLabel(translation: { name?: string; abbreviation?: string; id: string }) {
  return translation.name || translation.abbreviation || translation.id;
}

export function getCurrentVerse(config: BibleConfig): BibleVerse | null {
  return config.verses[config.currentVerseIndex] || null;
}

export function getSlideVerses(config: BibleConfig): BibleVerse[] {
  if (!config.verses.length) return [];
  const count = Math.max(1, Math.min(5, config.versesPerSlide || 1));
  return config.verses.slice(config.currentVerseIndex, config.currentVerseIndex + count);
}

export function getCurrentReference(config: BibleConfig): string {
  const slide = getSlideVerses(config);
  if (!slide.length) return config.reference;
  const loadedRange = getLoadedVerseRange(config.reference);
  if (loadedRange) {
    const first = slide[0].number;
    const last = slide[slide.length - 1].number;
    if (first >= loadedRange.start && last <= loadedRange.end) {
      return config.reference;
    }
  }
  const parsed = parseReference(config.reference);
  if (!parsed) return config.reference;
  const first = slide[0].number;
  const last = slide[slide.length - 1].number;
  if (first === last) return `${parsed.book} ${parsed.chapter}:${first}`;
  return `${parsed.book} ${parsed.chapter}:${first}-${last}`;
}

export async function pickBibleFile(): Promise<string | null> {
  try {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Bible files",
          extensions: ["json", "txt"],
        },
      ],
    });
    if (!selected || typeof selected !== "string") return null;

    const bytes = await readFile(selected);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export async function pickBibleLibraryFolder(): Promise<string | null> {
  try {
    const selected = await open({ directory: true });
    if (Array.isArray(selected)) return selected[0] || null;
    return selected;
  } catch {
    return null;
  }
}

export async function allowBibleLibraryPath(path: string): Promise<void> {
  if (!path.trim()) return;
  try {
    await invoke("allow_bible_library_path", { path });
  } catch {
    // Ignore scope allow failures; reads may still work on some platforms.
  }
}

export function getBibleVerseText(bible: BibleConfig): string {
  const verses = getSlideVerses(bible);
  const verseText = verses.map((v) => v.text ?? "").join("\n");
  if (verseText.trim()) return verseText;
  return (bible.text || "").trim();
}

export function createBibleVerseObject(bible: BibleConfig): TextBoxConfig {
  return {
    ...DEFAULT_BIBLE_VERSE_OBJECT,
    text: getBibleVerseText(bible),
    visible: bible.enabled && bible.visible,
    fontFamily: bible.style.fontFamily,
    fontSize: bible.style.fontSize,
    color: bible.style.color,
    opacity: bible.style.opacity,
    align: bible.style.align,
    lineHeight: bible.style.lineHeight,
    bold: bible.style.bold,
    italic: bible.style.italic,
    underline: bible.style.underline,
    backgroundColor: bible.style.backgroundColor,
    backgroundOpacity: bible.showBackground ? bible.style.backgroundOpacity : 0,
    shadow: bible.style.shadow,
    x: bible.position.x,
    y: bible.position.y,
    width: bible.size.width,
    height: bible.size.height,
  };
}

export function createBibleReferenceObject(bible: BibleConfig): TextBoxConfig {
  return {
    ...DEFAULT_BIBLE_REFERENCE_OBJECT,
    text: getCurrentReference(bible) || bible.reference,
    visible: bible.enabled && bible.showReference,
    fontFamily: bible.referenceStyle.fontFamily,
    fontSize: bible.referenceStyle.fontSize,
    color: bible.referenceStyle.color,
    bold: bible.referenceStyle.bold,
    italic: bible.referenceStyle.italic,
    align: bible.referenceStyle.align,
  };
}

export function syncBibleVerseObject(
  obj: TextBoxConfig,
  bible: BibleConfig,
  changed: Partial<BibleConfig>,
): TextBoxConfig {
  const next: TextBoxConfig = {
    ...obj,
    text: getBibleVerseText(bible),
    visible: bible.enabled && bible.visible,
  };
  if ("style" in changed || "showBackground" in changed) {
    next.fontFamily = bible.style.fontFamily;
    next.fontSize = bible.style.fontSize;
    next.color = bible.style.color;
    next.opacity = bible.style.opacity;
    next.align = bible.style.align;
    next.lineHeight = bible.style.lineHeight;
    next.bold = bible.style.bold;
    next.italic = bible.style.italic;
    next.underline = bible.style.underline;
    next.backgroundColor = bible.style.backgroundColor;
    next.backgroundOpacity = bible.showBackground ? bible.style.backgroundOpacity : 0;
    next.shadow = bible.style.shadow;
  }
  if ("position" in changed) {
    next.x = bible.position.x;
    next.y = bible.position.y;
  }
  if ("size" in changed) {
    next.width = bible.size.width;
    next.height = bible.size.height;
  }
  return next;
}

export function syncBibleReferenceObject(
  obj: TextBoxConfig,
  bible: BibleConfig,
  changed: Partial<BibleConfig>,
): TextBoxConfig {
  const next: TextBoxConfig = {
    ...obj,
    text: getCurrentReference(bible) || bible.reference,
    visible: bible.enabled && bible.showReference,
  };
  if ("referenceStyle" in changed) {
    next.fontFamily = bible.referenceStyle.fontFamily;
    next.fontSize = bible.referenceStyle.fontSize;
    next.color = bible.referenceStyle.color;
    next.bold = bible.referenceStyle.bold;
    next.italic = bible.referenceStyle.italic;
    next.align = bible.referenceStyle.align;
  }
  return next;
}

export function ensureBibleObjects(objects: CanvasObject[], bible: BibleConfig): CanvasObject[] {
  const deduped = objects.map((obj) => {
    if ((obj.id === BIBLE_VERSE_OBJECT_ID || obj.id === BIBLE_REFERENCE_OBJECT_ID) && ("file" in obj || "value" in obj)) {
      return { ...obj, id: crypto.randomUUID() };
    }
    return obj;
  });
  const hasVerse = deduped.some((o) => o.id === BIBLE_VERSE_OBJECT_ID);
  const hasRef = deduped.some((o) => o.id === BIBLE_REFERENCE_OBJECT_ID);
  if (hasVerse && hasRef) return deduped;
  const additions: CanvasObject[] = [];
  if (!hasRef) additions.push(createBibleReferenceObject(bible));
  if (!hasVerse) additions.push(createBibleVerseObject(bible));
  return [...deduped, ...additions];
}

export function mapBibleObjectUpdateToBibleConfig(
  id: string,
  updates: Partial<TextBoxConfig>,
  bible: BibleConfig,
): Partial<BibleConfig> {
  const patch: Partial<BibleConfig> = {};
  if (id === BIBLE_VERSE_OBJECT_ID) {
    if ("x" in updates || "y" in updates) {
      patch.position = { ...bible.position, x: updates.x ?? bible.position.x, y: updates.y ?? bible.position.y };
    }
    if ("width" in updates || "height" in updates) {
      patch.size = { ...bible.size, width: updates.width ?? bible.size.width, height: updates.height ?? bible.size.height };
    }
    const style: Partial<BibleConfig["style"]> = {};
    const styleFields: (keyof BibleConfig["style"])[] = [
      "fontFamily",
      "fontSize",
      "color",
      "opacity",
      "align",
      "lineHeight",
      "bold",
      "italic",
      "underline",
      "backgroundColor",
      "backgroundOpacity",
      "shadow",
    ];
    for (const key of styleFields) {
      if (key in updates) (style as any)[key] = (updates as any)[key];
    }
    if ("backgroundOpacity" in updates) {
      patch.showBackground = (updates as any).backgroundOpacity > 0;
    }
    if (Object.keys(style).length > 0) {
      patch.style = { ...bible.style, ...style };
    }
    if ("visible" in updates) patch.visible = updates.visible;
  } else if (id === BIBLE_REFERENCE_OBJECT_ID) {
    if ("visible" in updates) patch.showReference = updates.visible;
    const refStyle: Partial<BibleConfig["referenceStyle"]> = {};
    const refStyleFields: (keyof BibleConfig["referenceStyle"])[] = [
      "fontFamily",
      "fontSize",
      "color",
      "bold",
      "italic",
      "align",
    ];
    for (const key of refStyleFields) {
      if (key in updates) (refStyle as any)[key] = (updates as any)[key];
    }
    if (Object.keys(refStyle).length > 0) {
      patch.referenceStyle = { ...bible.referenceStyle, ...refStyle };
    }
  }
  return patch;
}
