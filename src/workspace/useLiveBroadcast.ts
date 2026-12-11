// Operator-side effect: broadcasts immutable live snapshots to the audience
// window whenever the live state changes, and re-sends on audience-ready.
// Frozen output receives no further slide updates until unfrozen.
import { useEffect, useRef } from "react";
import { useEngineStore } from "../engine/store";
import { elapsedMilliseconds } from "../engine/timerRuntime";
import type { Slide } from "../engine/types";
import { broadcastLiveState, onAudienceReady, type LivePayload } from "./liveSync";
import { navigateBiblePatch, extendBiblePatch, applyBiblePatch } from "../engine/bibleScene";
import { parseReference } from "../timer/utils/bible";
import { useAppStore as useTimerStore } from "../timer/store";
import { getBibleApiKey } from "../timer/utils/keyring";
import type { BibleConfig } from "../timer/types";

/** Synthesize what the slide WOULD look like one verse ahead — purely
 *  in-memory, nothing is mutated or persisted. */
function versePreview(slide: Slide, patch: Partial<BibleConfig> | null): Slide | null {
  if (!patch) return null;
  const cloned = JSON.parse(JSON.stringify(slide)) as Slide;
  const preview = { ...cloned, ...applyBiblePatch(cloned, patch) } as Slide;
  const parsed = parseReference(preview.bible.reference);
  const verse = preview.bible.verses[preview.bible.currentVerseIndex];
  if (parsed && verse) {
    preview.name = `${parsed.book} ${parsed.chapter}:${verse.number}`;
  }
  return preview;
}

/** When the live slide is the deck's last AND a scripture slide whose next
 *  verse lies beyond the loaded passage, fetch that verse and re-broadcast
 *  with the Next preview filled in. Chapter caching makes this quick after
 *  the first touch. */
async function enhanceNextVerse(base: LivePayload): Promise<void> {
  if (base.nextSlide || !base.slide) return;
  const slide = base.slide;
  if (!slide.bible?.enabled || !slide.bible.verses?.length) return;
  const settings = useTimerStore.getState().settings.bible;
  const apiKey = await getBibleApiKey().catch(() => null);
  const patch = await extendBiblePatch(slide, "next", settings, apiKey || undefined);
  const preview = versePreview(slide, patch);
  if (!preview) return;
  // Re-read the live state: if the operator moved on while we were fetching,
  // the enhancement is stale and must not overwrite the newer broadcast.
  const current = buildPayload();
  if (!current || current.tick !== base.tick) return;
  current.nextSlide = preview;
  broadcastLiveState(current);
}

export function buildPayload(): LivePayload | null {
  const s = useEngineStore.getState();
  const pres = s.presentations.find((p) => p.id === s.live.presentationId);
  const slide = s.live.slide;
  const snap = slide ? (JSON.parse(JSON.stringify(slide)) as typeof slide) : null;
  if (snap) {
    // Effective media playback on the output: operator override wins,
    // otherwise the slide's own autoplay/playing config drives it.
    const playing = s.live.mediaPlaying ?? (snap.media.autoplay || snap.media.playing);
    snap.media = { ...snap.media, playing };
  }
  const timer = { ...s.live.timer };
  if (s.live.frozen && timer.state === "running") {
    timer.elapsedMs = elapsedMilliseconds(timer, Date.now());
    timer.runningSince = null;
    timer.state = "paused";
  }
  const nextDeck =
    pres && s.live.slideIndex + 1 < pres.slides.length
      ? pres.slides[s.live.slideIndex + 1]
      : null;
  let nextSnap = nextDeck ? (JSON.parse(JSON.stringify(nextDeck)) as Slide) : null;
  if (!nextSnap && snap && snap.bible?.enabled && snap.bible.verses?.length) {
    // End of the deck — but scripture doesn't end at the slide boundary.
    // When verse navigation can advance within the loaded passage, the Next
    // panel previews that verse instead of declaring the presentation over.
    nextSnap = versePreview(snap, navigateBiblePatch(snap, "next"));
  }
  return {
    isLive: s.live.isLive,
    slide: snap,
    nextSlide: nextSnap,
    presentationName: pres?.name ?? null,
    slideIndex: s.live.slideIndex,
    slideCount: pres?.slides.length ?? 0,
    blackout: s.live.blackout,
    clearAll: s.live.clearAll,
    tick: s.live.tick,
    timer,
    lyrics: (() => {
      if (!s.live.lyrics) return undefined;
      const l = JSON.parse(JSON.stringify(s.live.lyrics)) as NonNullable<typeof s.live.lyrics>;
      if (l.design?.startsWith("custom:")) {
        const cd = s.customDesigns.find((d) => d.id === l.design!.slice(7));
        if (cd) {
          l.designImage = cd.path;
          l.designDark = cd.textDark;
        }
      }
      return l;
    })(),
    source: s.live.source ? { ...s.live.source } : null,
    lyricsHidden: s.live.lyricsHidden ?? false,
    zoom: {
      mode: s.zoom.mode,
      source: s.zoom.source ? { ...s.zoom.source } : null,
      showLyrics: s.zoom.showLyrics,
      pip: s.zoom.pip ? { ...s.zoom.pip } : null,
    },
  };
}

export function useLiveBroadcast() {
  const live = useEngineStore((s) => s.live);
  const zoom = useEngineStore((s) => s.zoom);
  const wasFrozen = useRef(false);

  useEffect(() => {
    const freezeFrame = live.frozen && !wasFrozen.current;
    wasFrozen.current = live.frozen;
    if (live.frozen && !freezeFrame) return;
    const payload = buildPayload();
    if (payload) {
      broadcastLiveState(payload);
      enhanceNextVerse(payload).catch(() => {});
    }
  }, [live, zoom]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onAudienceReady(() => {
      const payload = buildPayload();
      if (payload) broadcastLiveState(payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, []);
}
