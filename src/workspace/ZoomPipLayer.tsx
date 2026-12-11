// The zoom output's picture-in-picture layer: a secondary source composited
// in a small box over the base composition. "deck" renders the live slide
// itself in miniature — camera-fullscreen-with-slides-in-the-corner (or the
// inverse: slides big, camera in the corner). Positioned by fractions of
// the stage so the same layout holds at any output size.
import { PresentationView } from "../timer/components/PresentationView";
import { slideToPresentationState } from "./sceneUtils";
import { OverlaySourceLayer } from "./OverlaySourceLayer";
import { effectiveTimerState, liveTimerDisplaySeconds } from "../engine/timerRuntime";
import type { LivePayload } from "./liveSync";

export interface ZoomPip {
  kind: "camera" | "video" | "image" | "deck";
  value: string;
  label: string;
  x: number;
  y: number;
  w: number;
}

export function ZoomPipLayer({
  pip,
  payload,
  stageW,
  stageH,
  now,
  muteMedia,
}: {
  pip: ZoomPip;
  payload: LivePayload | null;
  stageW: number;
  stageH: number;
  now: number;
  muteMedia?: boolean;
}) {
  const boxW = stageW * pip.w;
  const boxH = (boxW * 9) / 16;

  let content: React.ReactNode;
  if (pip.kind === "deck") {
    const slide = payload?.isLive ? payload.slide : null;
    if (slide && payload?.timer) {
      const state = slideToPresentationState(slide, {
        remainingSeconds: liveTimerDisplaySeconds(slide.timer, payload.timer, now),
        timerState: effectiveTimerState(slide.timer, payload.timer, now),
        now,
      });
      content = (
        <PresentationView
          state={state}
          containerWidth={boxW}
          containerHeight={boxH}
          renderBackground
          mediaControls={false}
          muteMedia={muteMedia}
        />
      );
    } else {
      content = (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <span className="text-white/40" style={{ fontSize: Math.max(10, boxW * 0.06) }}>
            No live slide
          </span>
        </div>
      );
    }
  } else {
    content = (
      <OverlaySourceLayer
        source={{ kind: pip.kind, value: pip.value, label: pip.label, muted: true }}
      />
    );
  }

  return (
    <div
      className="absolute overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/25"
      style={{
        left: `${pip.x * 100}%`,
        top: `${pip.y * 100}%`,
        width: boxW,
        height: boxH,
        pointerEvents: "none",
      }}
    >
      {content}
    </div>
  );
}
