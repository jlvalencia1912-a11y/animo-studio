export interface BibleDebugInfo {
  endpoint?: string;
  apiKeyStatus?: "missing" | "set";
  apiKeyPreview?: string;
  connected?: boolean;
  bibleCount?: number;
  translationNames?: string[];
  currentBibleId?: string;
  lastRequestUrl?: string;
  lastResponseCode?: number;
  lastApiError?: string;
  lastResponseBody?: string;
}

let currentDebug: BibleDebugInfo = {};
const listeners = new Set<() => void>();

export function setBibleDebug(info: Partial<BibleDebugInfo>) {
  currentDebug = { ...currentDebug, ...info };
  listeners.forEach((cb) => cb());
}

export function getBibleDebug(): BibleDebugInfo {
  return { ...currentDebug };
}

export function subscribeBibleDebug(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
