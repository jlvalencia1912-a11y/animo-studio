import type { BibleProvider } from "../types";
import { apiBibleProvider } from "./apiBible";
import { bibleApiComProvider } from "./bibleApiCom";
import { localJsonProvider } from "./localJson";
import { customProvider } from "./custom";

export const bibleProviders: Record<string, BibleProvider> = {
  apiBible: apiBibleProvider,
  bibleApiCom: bibleApiComProvider,
  localJson: localJsonProvider,
  custom: customProvider,
};

export function getBibleProvider(id: string): BibleProvider | null {
  return bibleProviders[id] || null;
}

export const bibleProviderList = Object.values(bibleProviders);
