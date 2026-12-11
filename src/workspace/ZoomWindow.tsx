// The independent Zoom output window — a clean composition surface with no
// chrome, driven by the same broadcast snapshots as the audience but
// composing its OWN output from the zoom config embedded in the payload:
//
//   MIRROR      — renders the payload exactly as the audience window does
//                 (same component, same data — exact by construction).
//   INDEPENDENT — the deck/scripture/timer stream still arrives, but the
//                 overlay source and lower-third visibility come from the
//                 zoom config, not the audience's. Audience changes that
//                 don't concern the zoom composition never restart anything
//                 here, because every layer keys off its own identity.
import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onLiveState, notifyAudienceReady, emitAudienceNav, type LivePayload } from "./liveSync";
import { OutputComposition } from "./OutputComposition";

export function ZoomWindow() {
  const [payload, setPayload] = useState<LivePayload | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [stage, setStage] = useState({ width: 0, height: 0, x: 0, y: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onLiveState((p) => setPayload(p)).then((fn) => {
      unlisten = fn;
    });
    notifyAudienceReady();
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, []);

  // Fill the window edge-to-edge — NO letterboxing. This window exists to be
  // a clean capture target, and black borders would end up in the Zoom feed.
  // The composition relayouts responsively to whatever size it is given, so
  // nothing stretches or distorts — only the aspect adapts.
  useEffect(() => {
    const update = () => {
      setStage({ width: window.innerWidth, height: window.innerHeight, x: 0, y: 0 });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Same key-forwarding contract as the audience window: this output often
  // has focus right after being arranged, and the clicker must never
  // dead-end here either.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        getCurrentWindow().setFullscreen(false).catch(() => {});
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        emitAudienceNav(e.key, e.code);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Independent composition: same payload, but the overlay source and the
  // lower-third visibility come from the zoom config. In mirror mode the
  // payload passes through untouched — an exact copy of the audience.
  const zoom = payload?.zoom;
  const independent = zoom?.mode === "independent";
  const composed: LivePayload | null = payload
    ? independent
      ? {
          ...payload,
          source: zoom!.source ? { ...zoom!.source } : null,
          // Independent lyrics control: the audience's remote hide/show
          // toggle does not apply here — only the zoom output's own flag.
          lyricsHidden: !zoom!.showLyrics,
        }
      : payload
    : null;

  return (
    <div ref={wrapRef} data-tauri-drag-region className="fixed inset-0 overflow-hidden bg-black">
      <div
        className="absolute"
        style={{ left: stage.x, top: stage.y, width: stage.width, height: stage.height }}
      >
        <OutputComposition
          payload={composed}
          stageW={stage.width}
          stageH={stage.height}
          now={now}
          pip={payload?.zoom?.pip ?? null}
        />
      </div>
    </div>
  );
}
