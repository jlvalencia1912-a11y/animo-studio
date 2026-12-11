// The output rendering core — pure function of the broadcast payload.
// Shared verbatim by the audience window and the Zoom output window, so
// MIRROR mode is exact by construction: same component, same payload.
import { AnimatePresence, motion } from "framer-motion";
import { PresentationView } from "../timer/components/PresentationView";
import { BackgroundRenderer } from "../timer/components/Canvas/BackgroundRenderer";
import { slideToPresentationState } from "./sceneUtils";
import { LyricOverlay } from "./LyricOverlay";
import { OverlaySourceLayer } from "./OverlaySourceLayer";
import { effectiveTimerState, liveTimerDisplaySeconds } from "../engine/timerRuntime";
import type { LivePayload } from "./liveSync";
import { ZoomPipLayer, type ZoomPip } from "./ZoomPipLayer";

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

export function OutputComposition({
  payload,
  stageW,
  stageH,
  now,
  pip,
  muteMedia,
}: {
  payload: LivePayload | null;
  stageW: number;
  stageH: number;
  now: number;
  /** Silence slide/pip video audio — previews and the zoom window must
   *  never double the audience's audio into the room. */
  muteMedia?: boolean;
  /** Zoom output only — the audience never passes this, so the PIP layer
   *  can never leak onto the congregation's screen. */
  pip?: ZoomPip | null;
}) {
  const slide = payload?.isLive ? payload.slide : null;
  const lyrics = payload?.lyrics;
  // The overlay shows whenever a live line exists — index one past the end
  // means the song faded out. Blackout/clear-all hide it like any content.
  const showLyrics = !!(
    payload?.isLive &&
    lyrics &&
    lyrics.index < lyrics.lines.length &&
    !payload?.lyricsHidden &&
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
    <>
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
              containerWidth={stageW}
              containerHeight={stageH}
              renderBackground
              mediaControls={false}
              muteMedia={muteMedia}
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
      {/* Layer 3: zoom picture-in-picture — below the lyrics so the lower
          third always reads clean, above everything else. Hidden during
          blackout like the rest of the content. */}
      {pip && !payload?.blackout && !payload?.clearAll && (
        <ZoomPipLayer pip={pip} payload={payload} stageW={stageW} stageH={stageH} now={now} muteMedia={muteMedia} />
      )}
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
            <LyricOverlay lyrics={lyrics} stageW={stageW} stageH={stageH} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
