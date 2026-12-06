import type { BibleProvider, BibleResult } from "../types";
import type { BibleTranslation } from "../../types";

export const customProvider: BibleProvider = {
  id: "custom",
  name: "Custom text",
  requiresApiKey: false,

  async getTranslations(): Promise<BibleTranslation[]> {
    return [{ id: "custom", name: "Custom text", provider: "custom" }];
  },

  async fetchPassage(
    reference: string,
    translationId: string,
  ): Promise<BibleResult> {
    return { text: "", reference, translation: translationId, verses: [] };
  },
};
