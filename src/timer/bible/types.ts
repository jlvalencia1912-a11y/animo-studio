import type { BibleVerse, BibleTranslation } from "../types";

export interface BibleResult {
  text: string;
  reference: string;
  translation: string;
  verses: BibleVerse[];
  error?: string;
}

export interface BibleProviderContext {
  apiKey?: string;
  endpoint?: string;
  localJsonPath?: string;
}

export interface BibleProvider {
  id: string;
  name: string;
  requiresApiKey: boolean;
  getTranslations(ctx: BibleProviderContext): Promise<BibleTranslation[]>;
  fetchPassage(reference: string, translationId: string, ctx: BibleProviderContext): Promise<BibleResult>;
}
