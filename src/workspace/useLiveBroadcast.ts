// Operator-side effect: broadcasts immutable live snapshots to the audience
// window whenever the live state changes, and re-sends on audience-ready.
// Frozen output receives no further slide updates until unfrozen.
import { useEffect, useRef } from "react";
import { useEngineStore } from "../engine/store";
import { elapsedMilliseconds } from "../engine/timerRuntime";
import { broadcastLiveState, onAudienceReady, type LivePayload } from "./liveSync";

function buildPayload(): LivePayload | null {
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
  const nextSnap = nextDeck ? (JSON.parse(JSON.stringify(nextDeck)) as typeof nextDeck) : null;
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
  };
}

export function useLiveBroadcast() {
  const live = useEngineStore((s) => s.live);
  const wasFrozen = useRef(false);

  useEffect(() => {
    const freezeFrame = live.frozen && !wasFrozen.current;
    wasFrozen.current = live.frozen;
    if (live.frozen && !freezeFrame) return;
    const payload = buildPayload();
    if (payload) broadcastLiveState(payload);
  }, [live]);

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
