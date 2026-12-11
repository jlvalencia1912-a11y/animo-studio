import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PresentationView } from "../timer/components/PresentationView";
import { BackgroundRenderer } from "../timer/components/Canvas/BackgroundRenderer";
import { slideToPresentationState } from "./sceneUtils";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { onLiveState, notifyAudienceReady, emitAudienceNav, type LivePayload } from "./liveSync";
import { LyricOverlay } from "./LyricOverlay";
import { OverlaySourceLayer } from "./OverlaySourceLayer";
import { effectiveTimerState, liveTimerDisplaySeconds } from "../engine/timerRuntime";

type TransitionKind = "cut" | "fade" | "slide-left" | "slide-up";

function variantsFor(t: TransitionKind) {
  switch (t) {
    case "slide-left":
      return {
        initial: { x: "100%", opacity: 1 },
        animate: { x: 0, opacity: 1 },
        exit: { x: "-30%", opacity: 0 },
      };
    case "slide-up":
      return {
        initial: { y: "100%", opacity: 1 },
        animate: { y: 0, opacity: 1 },
        exit: { y: "-30%", opacity: 0 },
      };
    case "cut":
      return {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0 } },
      };
    case "fade":
    default:
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
  }
}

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
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        emitAudienceNav("next");
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        emitAudienceNav("prev");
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

  const slide = payload?.isLive ? payload.slide : null;
  const lyrics = payload?.lyrics;
  // The overlay shows whenever a live line exists — index one past the end
  // means the song faded out. Blackout/clear-all hide it like any content.
  const showLyrics = !!(
    payload?.isLive &&
    lyrics &&
    lyrics.index < lyrics.lines.length &&
    !payload?.blackout &&
    !payload?.clearAll
  );
  // Layer 2: the locked overlay source sits between the deck and the
  // lyrics. Keyed by its identity so a video/camera never restarts when
  // anything else in the payload changes — only when the source itself does.
  const source = payload?.isLive && !payload?.blackout && !payload?.clearAll ? payload?.source : null;
  const transition: TransitionKind = slide?.transition ?? "fade";
  const v = variantsFor(transition);
  const showContent = slide && !payload?.blackout && !payload?.clearAll;
  const showBackgroundOnly = slide && !payload?.blackout && payload?.clearAll;
  const timerRuntime = payload?.timer;
  const presentationState = slide && timerRuntime
    ? slideToPresentationState(slide, {
        remainingSeconds: liveTimerDisplaySeconds(slide.timer, timerRuntime, now),
        timerState: effectiveTimerState(slide.timer, timerRuntime, now),
        now,
      })
    : null;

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
        <AnimatePresence mode="popLayout">
          {showContent && (
            <motion.div
              key={slide.id}
              initial={v.initial}
              animate={v.animate}
              exit={v.exit}
              transition={{ duration: transition === "cut" ? 0 : 0.45, ease: "easeInOut" }}
              className="absolute inset-0"
            >
              <PresentationView
                state={presentationState!}
                containerWidth={stage.width}
                containerHeight={stage.height}
                renderBackground
                mediaControls={false}
              />
            </motion.div>
          )}
          {showBackgroundOnly && (
            <motion.div
              key={`bg-${slide.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="absolute inset-0"
            >
              <BackgroundRenderer background={slide.background} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* Layer 2: locked overlay source — covers the deck visually while
            the deck keeps running underneath (audio/context preserved), so
            removing the source is an instant cut back to FOLLOW PRESENT. */}
        <AnimatePresence>
          {source && (
            <motion.div
              key={`source-${source.kind}-${source.value}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: "easeInOut" }}
              className="absolute inset-0"
              style={{ pointerEvents: "none" }}
            >
              <OverlaySourceLayer source={source} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* Layer 4: the lyric overlay — independent of the slide beneath.
            Fades in when the song starts and out after the last line; line
            steps inside it are pure text swaps, so nothing underneath ever
            restarts. */}
        <AnimatePresence>
          {showLyrics && lyrics && (
            <motion.div
              key="lyric-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: "easeInOut" }}
              className="absolute inset-0"
              style={{ pointerEvents: "none" }}
            >
              <LyricOverlay lyrics={lyrics} stageW={stage.width} stageH={stage.height} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
