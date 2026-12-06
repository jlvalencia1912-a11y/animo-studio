import type { BibleProvider, BibleResult } from "../types";
import type { BibleTranslation, BibleVerse } from "../../types";
import { validateBibleReference } from "../reference";

const TRANSLATIONS: BibleTranslation[] = [
  { id: "web", name: "World English Bible", abbreviation: "WEB", provider: "bibleApiCom", language: "English" },
  { id: "kjv", name: "King James Version", abbreviation: "KJV", provider: "bibleApiCom", language: "English" },
  { id: "bbe", name: "Bible in Basic English", abbreviation: "BBE", provider: "bibleApiCom", language: "English" },
];

export const bibleApiComProvider: BibleProvider = {
  id: "bibleApiCom",
  name: "bible-api.com (Public Domain)",
  requiresApiKey: false,

  async getTranslations(): Promise<BibleTranslation[]> {
    return TRANSLATIONS;
  },

  async fetchPassage(
    reference: string,
    translationId: string,
  ): Promise<BibleResult> {
    if (!validateBibleReference(reference)) {
      return { text: "", reference, translation: translationId, verses: [], error: "Invalid reference format" };
    }

    const encoded = encodeURIComponent(reference.trim());
    try {
      const response = await fetch(`https://bible-api.com/${encoded}?translation=${translationId}`);
      if (!response.ok) {
        return { text: "", reference, translation: translationId, verses: [], error: `Reference not found (${response.status})` };
      }
      const data = await response.json();
      if (data.error) {
        return { text: "", reference, translation: translationId, verses: [], error: data.error };
      }
      const rawText = String(data.text || "").trim();
      const rawVerses: BibleVerse[] = Array.isArray(data.verses)
        ? data.verses.map((v: any) => ({
            number: Number(v.verse),
            text: String(v.text || "").trim(),
          }))
        : [];
      return {
        text: rawText,
        reference: String(data.reference || reference),
        translation: translationId,
        verses: rawVerses.length ? rawVerses : [{ number: 1, text: rawText }],
      };
    } catch (err) {
      return {
        text: "",
        reference,
        translation: translationId,
        verses: [],
        error: err instanceof Error ? err.message : "Network error",
      };
    }
  },
};
