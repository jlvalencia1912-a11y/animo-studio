// Operator ↔ audience sync channel. The operator broadcasts immutable
// snapshots of the live payload; the audience window never reads the
// engine store directly, which is what guarantees edits don't leak onto
// the live output before Apply / slide change.
import { emitTo } from "@tauri-apps/api/event";
import { listen } from "@tauri-apps/api/event";
import type { Slide } from "../engine/types";
import type { LiveTimerRuntime } from "../engine/timerRuntime";

const CHANNEL = "animo:live-state";
const READY = "animo:audience-ready";
const LABEL = "audience";
const STAGE_LABEL = "stage";
const ZOOM_LABEL = "zoom";

export interface LivePayload {
  isLive: boolean;
  slide: Slide | null;
  /** The slide after the current one in the live presentation — the stage
   *  display's "next" preview. Null when live on the last slide or ad-hoc. */
  nextSlide: Slide | null;
  presentationName: string | null;
  slideIndex: number;
  slideCount: number;
  blackout: boolean;
  clearAll: boolean;
  tick: number;
  timer: LiveTimerRuntime;
  /** Independent lyric overlay state — rendered as its own layer above the
   *  slide, so stepping lines never touches the underlying content. */
  lyrics?: {
    songId?: string;
    title: string;
    number?: number;
    book?: "new-song" | "appendix";
    lines: { text: string; isTitle: boolean }[];
    index: number;
    design?: string;
    /** Resolved at broadcast time for custom artwork designs: the image file
     *  path and whether the artwork's text zone needs dark text. */
    designImage?: string;
    designDark?: boolean;
  };
  /** Locked overlay source — video/image/camera rendered under the lyrics
   *  instead of the deck. Null/absent = FOLLOW PRESENT. */
  source?: {
    kind: "video" | "image" | "camera";
    value: string;
    label: string;
    muted?: boolean;
  } | null;
  /** The lower third is toggled hidden by the remote — position preserved. */
  lyricsHidden?: boolean;
  /** Zoom output configuration — the zoom window composes its own output
   *  from this plus the shared payload. Mirror mode ignores most of it and
   *  renders the payload exactly as the audience does. */
  zoom?: {
    mode: "mirror" | "independent";
    source: { kind: "video" | "image" | "camera"; value: string; label: string; muted?: boolean } | null;
    showLyrics: boolean;
    pip: {
      kind: "camera" | "video" | "image" | "deck";
      value: string;
      label: string;
      x: number;
      y: number;
      w: number;
    } | null;
  };
}

export function broadcastLiveState(payload: LivePayload): void {
  // Audience + stage windows both consume the same snapshot; each ignores
  // what it doesn't need. Missing windows simply reject the emit — fine,
  // they request state when they appear.
  for (const label of [LABEL, STAGE_LABEL, ZOOM_LABEL]) {
    emitTo(label, CHANNEL, payload).catch(() => {});
  }
}

export function onLiveState(cb: (payload: LivePayload) => void): Promise<() => void> {
  return listen<LivePayload>(CHANNEL, (e) => cb(e.payload));
}

const NAV = "animo:audience-nav";

/** Audience → operator: keys pressed while the output window has focus get
 *  forwarded RAW (key + code) so the central remote handler can match them
 *  against the operator's configured mappings — the clicker must never
 *  dead-end in the output, whatever buttons it has. */
export function emitAudienceNav(key: string, code: string): void {
  emitTo("main", NAV, { key, code }).catch(() => {});
}

export function onAudienceNav(cb: (key: string, code: string) => void): Promise<() => void> {
  return listen<{ key: string; code: string }>(NAV, (e) => cb(e.payload.key, e.payload.code));
}

/** Audience → operator handshake: when the window opens it asks for state. */
export function notifyAudienceReady(): void {
  emitTo("main", READY, true).catch(() => {});
}

export function onAudienceReady(cb: () => void): Promise<() => void> {
  return listen(READY, () => cb());
}
