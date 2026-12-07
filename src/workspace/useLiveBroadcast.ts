// Operator-side effect: broadcasts immutable live snapshots to the audience
// window whenever the live state changes, and re-sends on audience-ready.
// Frozen output receives no further slide updates until unfrozen.
import { useEffect } from "react";
import { useEngineStore } from "../engine/store";
import { broadcastLiveState, onAudienceReady, type LivePayload } from "./liveSync";

function buildPayload(): LivePayload | null {
  const s = useEngineStore.getState();
  const pres = s.presentations.find((p) => p.id === s.live.presentationId);
  const slide = pres?.slides[s.live.slideIndex] ?? null;
  return {
    isLive: s.live.isLive,
    slide: slide ? JSON.parse(JSON.stringify(slide)) : null,
    slideIndex: s.live.slideIndex,
    slideCount: pres?.slides.length ?? 0,
    blackout: s.live.blackout,
    clearAll: s.live.clearAll,
    tick: s.live.tick,
  };
}

export function useLiveBroadcast() {
  const live = useEngineStore((s) => s.live);

  useEffect(() => {
    if (live.frozen) return; // frozen output: hold the last frame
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
