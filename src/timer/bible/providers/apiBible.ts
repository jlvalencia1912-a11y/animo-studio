import type { BibleProvider, BibleProviderContext, BibleResult } from "../types";
import type { BibleTranslation, BibleVerse } from "../../types";
import { toApiBiblePassageId } from "../reference";
import { setBibleDebug } from "../debug";

interface ApiBibleTranslation {
  id: string;
  name: string;
  abbreviation: string;
  language: { name: string; code: string };
}

interface ApiBiblePassageResponse {
  data: {
    id: string;
    orgId: string;
    bibleId: string;
    bookId: string;
    chapterId: string;
    content: string;
    reference: string;
    verseCount: number;
  };
}

function getEndpoint(ctx: BibleProviderContext): string {
  const base = ctx.endpoint?.replace(/\/$/, "") || "https://rest.api.bible/v1";
  // API.Bible requires the /v1 path prefix. Accept either the full base URL or the root domain.
  return base.endsWith("/v1") ? base : `${base}/v1`;
}

function updateKeyDebug(ctx: BibleProviderContext) {
  const preview = ctx.apiKey
    ? `${ctx.apiKey.slice(0, 4)}…${ctx.apiKey.slice(-4)}`
    : undefined;
  setBibleDebug({
    endpoint: getEndpoint(ctx),
    apiKeyStatus: ctx.apiKey ? "set" : "missing",
    apiKeyPreview: preview,
  });
}

async function apiFetch(url: string, ctx: BibleProviderContext): Promise<Response> {
  const endpoint = getEndpoint(ctx);
  const fullUrl = url.startsWith("http") ? url : `${endpoint}${url}`;
  console.log(`[API.Bible] ${ctx.apiKey ? "Authenticated" : "No API key"} request: ${fullUrl}`);
  setBibleDebug({ lastRequestUrl: fullUrl });
  const response = await fetch(fullUrl, {
    headers: ctx.apiKey ? { "api-key": ctx.apiKey } : {},
  });
  console.log(`[API.Bible] Response status: ${response.status}`);
  setBibleDebug({ lastResponseCode: response.status });
  return response;
}

function parseApiBibleVerses(content: string): BibleVerse[] {
  const verses: BibleVerse[] = [];
  if (!content) return verses;

  // API.Bible returns HTML with verse markers. Common forms include:
  // <sup class="v" id="BOOK.CHAPTER.VERSE">VERSE</sup>
  // <span class="v" id="BOOK.CHAPTER.VERSE">VERSE</span>
  // The class and id attributes may be in either order.
  const tagRegex = /<(sup|span)\b[^>]*class="v"[^>]*>([^<]*)<\/\1>/gi;
  const idRegex = /id="([^"]*)"/;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(content)) !== null) {
    const fullTag = match[0];
    const tagText = match[2].trim();
    let verseNumber = parseInt(tagText, 10);
    if (isNaN(verseNumber)) {
      // Try to extract verse number from the id attribute, e.g. GEN.1.1
      const idMatch = idRegex.exec(fullTag);
      if (idMatch) {
        const parts = idMatch[1].split(".");
        const last = parts[parts.length - 1];
        verseNumber = parseInt(last, 10);
      }
    }
    if (isNaN(verseNumber)) continue;

    const text = content
      .slice(lastIndex, match.index)
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    lastIndex = tagRegex.lastIndex;

    if (verses.length > 0) {
      verses[verses.length - 1].text += (verses[verses.length - 1].text ? " " : "") + text;
    }
    verses.push({ number: verseNumber, text: "" });
  }

  // Append remaining text after the last verse marker to the last verse
  const trailing = content
    .slice(lastIndex)
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (verses.length > 0) {
    verses[verses.length - 1].text += (verses[verses.length - 1].text ? " " : "") + trailing;
  }

  // Fallback: if the content has no verse markers but is non-empty, treat it as one verse
  const plainText = content.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  if (verses.length === 0 && plainText) {
    verses.push({ number: 1, text: plainText });
  }

  return verses;
}

export const apiBibleProvider: BibleProvider = {
  id: "apiBible",
  name: "API.Bible",
  requiresApiKey: true,

  async getTranslations(ctx: BibleProviderContext): Promise<BibleTranslation[]> {
    updateKeyDebug(ctx);
    if (!ctx.apiKey) {
      setBibleDebug({ connected: false, bibleCount: 0, lastApiError: "No API key provided" });
      return [];
    }
    try {
      const response = await apiFetch("/bibles", ctx);
      const body = await response.clone().text();
      console.log("[API.Bible] /bibles response body:", body.slice(0, 1000));
      setBibleDebug({ lastResponseBody: body });
      if (!response.ok) {
        setBibleDebug({ connected: false, bibleCount: 0, lastApiError: `HTTP ${response.status}` });
        return [];
      }
      const data = await response.json();
      const translations: ApiBibleTranslation[] = data.data || [];
      const mapped = translations.map((t) => ({
        id: t.id,
        name: t.name,
        abbreviation: t.abbreviation,
        provider: "apiBible",
        language: t.language?.name,
      }));
      setBibleDebug({
        connected: true,
        bibleCount: mapped.length,
        translationNames: mapped.map((t) => t.name),
      });
      return mapped;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[API.Bible] getTranslations error:", message);
      setBibleDebug({ connected: false, bibleCount: 0, lastApiError: message });
      return [];
    }
  },

  async fetchPassage(
    reference: string,
    translationId: string,
    ctx: BibleProviderContext,
  ): Promise<BibleResult> {
    updateKeyDebug(ctx);
    setBibleDebug({ currentBibleId: translationId });
    if (!ctx.apiKey) {
      return { text: "", reference, translation: translationId, verses: [], error: "API key is required" };
    }
    const passageId = toApiBiblePassageId(reference);
    if (!passageId) {
      return { text: "", reference, translation: translationId, verses: [], error: "Invalid reference format" };
    }
    try {
      const url = `/bibles/${translationId}/passages/${passageId}?include-chapter-numbers=false&include-verse-numbers=true`;
      const response = await apiFetch(url, ctx);
      const body = await response.clone().text();
      console.log("[API.Bible] passage response body:", body.slice(0, 1000));
      setBibleDebug({ lastResponseBody: body });
      if (!response.ok) {
        return { text: "", reference, translation: translationId, verses: [], error: `API error (${response.status})` };
      }
      const data: ApiBiblePassageResponse = await response.json();
      const content = data.data?.content || "";
      const verses = parseApiBibleVerses(content);
      console.log(`[API.Bible] Parsed ${verses.length} verses from passage response.`);
      const text = verses.map((v) => `${v.number}. ${v.text}`).join("\n");
      return {
        text,
        reference: data.data?.reference || reference,
        translation: translationId,
        verses,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[API.Bible] fetchPassage error:", message);
      setBibleDebug({ lastApiError: message });
      return {
        text: "",
        reference,
        translation: translationId,
        verses: [],
        error: message,
      };
    }
  },
};
