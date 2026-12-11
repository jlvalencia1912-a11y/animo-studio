import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onLiveState, notifyAudienceReady, emitAudienceNav, type LivePayload } from "./liveSync";
import { OutputComposition } from "./OutputComposition";

/** The audience output window. Renders ONLY the final presentation — no
 *  chrome, no controls, no editing affordances. Driven exclusively by
 *  broadcast snapshots from the operator. */
export function AudienceWindow() {
  const [payload, setPayload] = useState<LivePayload | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [stage, setStage] = useState({ width: 0, height: 0, x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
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

  // fit a 16:9 stage inside the window, centered on black
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      let sw = w;
      let sh = (sw * 9) / 16;
      if (sh > h) {
        sh = h;
        sw = (sh * 16) / 9;
      }
      setStage({ width: sw, height: sh, x: (w - sw) / 2, y: (h - sh) / 2 });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Escape always drops out of fullscreen — the output must never trap anyone.
  // Navigation keys are FORWARDED to the operator: this window often has focus
  // right after being opened, and the clicker must never dead-end here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        getCurrentWindow()
          .setFullscreen(false)
          .catch(() => {});
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        // Forward every other key raw — the operator's configured mappings
        // decide what it means, so any clicker button works from here.
        e.preventDefault();
        emitAudienceNav(e.key, e.code);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Hide the cursor only while fullscreen (a real output). Windowed = normal
  // pointer so the operator can resize/move it on a single screen.
  useEffect(() => {
    const check = () => {
      getCurrentWindow()
        .isFullscreen()
        .then(setIsFullscreen)
        .catch(() => {});
    };
    check();
    const t = setInterval(check, 500);
    return () => clearInterval(t);
  }, []);


  return (
    <div
      ref={wrapRef}
      className="fixed inset-0 overflow-hidden bg-black"
      style={{ cursor: isFullscreen ? "none" : "default" }}
    >
      <div
        className="absolute"
        style={{ left: stage.x, top: stage.y, width: stage.width, height: stage.height }}
      >
        <OutputComposition payload={payload} stageW={stage.width} stageH={stage.height} now={now} />
      </div>
    </div>
  );
}
