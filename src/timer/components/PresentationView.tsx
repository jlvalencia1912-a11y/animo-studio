import { memo, useRef, useEffect } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { PresentationState } from "../types";
import { getFeatherMaskStyle } from "../utils/mask";
import { BackgroundRenderer } from "./Canvas/BackgroundRenderer";
import { TimerOverlay } from "./Canvas/TimerOverlay";
import { MessageOverlay } from "./Canvas/MessageOverlay";
import { TitleOverlay } from "./Canvas/TitleOverlay";
import { ClockOverlay } from "./Canvas/ClockOverlay";
import { ObjectOverlay } from "./Canvas/ObjectOverlay";
import { SongOverlay } from "./Canvas/SongOverlay";
import { BibleOverlay } from "./Canvas/BibleOverlay";
import { CameraVideo } from "./Canvas/CameraVideo";
import { BIBLE_VERSE_OBJECT_ID } from "../types";

interface PresentationViewProps {
  state: PresentationState;
  containerWidth: number;
  containerHeight: number;
  renderBackground?: boolean;
  /** Force-mute media audio. Editor surfaces (canvas, thumbnails) always
   *  pass this — the audience output is the one authoritative audio source,
   *  which is what prevents echo/double playback. */
  muteMedia?: boolean;
  /** Show native video controls. Never appropriate on audience output or
   *  editor surfaces — only the timer module's own presentation window
   *  historically used them. */
  mediaControls?: boolean;
}

function mediaSource(media: { path?: string; file?: string }): string | undefined {
  return media.path ? convertFileSrc(media.path) : media.file;
}

function PresentationViewInner({
  state,
  containerWidth,
  containerHeight,
  renderBackground = true,
  muteMedia = false,
  mediaControls = true,
}: PresentationViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!videoRef.current || state.media.fileType === "image") return;
    const video = videoRef.current;
    if (state.media.playing) {
      if (video.paused) video.play().catch(() => {});
    } else {
      if (!video.paused) video.pause();
    }
  }, [state.media.playing, state.media.fileType]);

  useEffect(() => {
    if (!videoRef.current || state.media.fileType === "image") return;
    const video = videoRef.current;
    if (video.currentTime !== state.media.startTime) {
      video.currentTime = state.media.startTime;
    }
  }, [state.media.startTime, state.media.fileType]);

  useEffect(() => {
    if (!videoRef.current || state.media.fileType === "image") return;
    videoRef.current.volume = state.media.volume;
    videoRef.current.muted = muteMedia || state.media.muted;
  }, [state.media.volume, state.media.muted, state.media.fileType, muteMedia]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {renderBackground && <BackgroundRenderer background={state.background} />}
      {state.timer.visible && (
        <div
          className="absolute"
          style={{
            left: (state.timer.position.x - state.timer.size.width / 2) * containerWidth,
            top: (state.timer.position.y - state.timer.size.height / 2) * containerHeight,
            width: state.timer.size.width * containerWidth,
            height: state.timer.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <TimerOverlay
            config={state.timer}
            remainingSeconds={state.remainingSeconds}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {state.message.visible && (
        <div
          className="absolute"
          style={{
            left: (state.message.position.x - state.message.size.width / 2) * containerWidth,
            top: (state.message.position.y - state.message.size.height / 2) * containerHeight,
            width: state.message.size.width * containerWidth,
            height: state.message.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <MessageOverlay
            config={state.message}
            remainingSeconds={state.remainingSeconds}
            now={state.now}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {state.title.visible && (
        <div
          className="absolute"
          style={{
            left: (state.title.position.x - state.title.size.width / 2) * containerWidth,
            top: (state.title.position.y - state.title.size.height / 2) * containerHeight,
            width: state.title.size.width * containerWidth,
            height: state.title.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <TitleOverlay
            config={state.title}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {state.clock.enabled && state.clock.visible && (
        <div
          className="absolute"
          style={{
            left: (state.clock.position.x - state.clock.size.width / 2) * containerWidth,
            top: (state.clock.position.y - state.clock.size.height / 2) * containerHeight,
            width: state.clock.size.width * containerWidth,
            height: state.clock.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <ClockOverlay
            config={state.clock}
            now={state.now}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {state.media.enabled && state.media.visible && (mediaSource(state.media) || (state.media.fileType === "camera" && state.media.deviceId)) && (
        <div
          className="absolute flex items-center justify-center overflow-hidden"
          style={{
            left: (state.media.position.x - state.media.size.width / 2) * containerWidth,
            top: (state.media.position.y - state.media.size.height / 2) * containerHeight,
            width: state.media.size.width * containerWidth,
            height: state.media.size.height * containerHeight,
            borderRadius: state.media.borderRadius,
            ...getFeatherMaskStyle(state.media.feather),
          }}
        >
          {state.media.fileType === "audio" ? (
            <>
              <div className="absolute inset-0 flex items-center justify-center text-white/40">
                <svg width="40%" height="40%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
              </div>
            <video
              key={mediaSource(state.media)}
              ref={videoRef}
              src={mediaSource(state.media)}
              autoPlay={state.media.autoplay && (muteMedia || state.media.muted)}
              loop={state.media.loop}
              muted={muteMedia || state.media.muted}
              playsInline
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  videoRef.current.volume = state.media.volume;
                  videoRef.current.muted = muteMedia || state.media.muted;
                  videoRef.current.currentTime = state.media.startTime;
                  if (state.media.playing) {
                    videoRef.current.play().catch(() => {});
                  } else {
                    videoRef.current.pause();
                  }
                }
              }}
              className="h-full w-full opacity-0"
            />
            </>
          ) : state.media.fileType === "video" ? (
            <video
              key={mediaSource(state.media)}
              ref={videoRef}
              src={mediaSource(state.media)}
              autoPlay={state.media.autoplay && (muteMedia || state.media.muted)}
              loop={state.media.loop}
              muted={muteMedia || state.media.muted}
              controls={mediaControls}
              playsInline
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  videoRef.current.volume = state.media.volume;
                  videoRef.current.muted = muteMedia || state.media.muted;
                  videoRef.current.currentTime = state.media.startTime;
                  if (state.media.playing) {
                    videoRef.current.play().catch(() => {});
                  } else {
                    videoRef.current.pause();
                  }
                }
              }}
              onPlay={() => {
                if (videoRef.current && !state.media.playing) {
                  // keep in sync with native controls
                  videoRef.current.pause();
                }
              }}
              onTimeUpdate={() => {
                if (videoRef.current && videoRef.current.duration) {
                  // duration is not synced back to avoid cross-window state churn
                }
              }}
              className="h-full w-full"
              style={{ objectFit: "contain", opacity: state.media.opacity }}
            />
          ) : state.media.fileType === "camera" && state.media.deviceId ? (
            <CameraVideo
              key={state.media.deviceId}
              deviceId={state.media.deviceId}
              deviceLabel={state.media.deviceLabel}
              objectFit="cover"
              opacity={state.media.opacity}
            />
          ) : (
            <img
              key={mediaSource(state.media)}
              src={mediaSource(state.media)}
              alt="Media"
              className="h-full w-full"
              style={{ objectFit: "contain", opacity: state.media.opacity }}
            />
          )}
        </div>
      )}
      {state.song.visible && (
        <div
          className="absolute"
          style={{
            left: (state.song.position.x - state.song.size.width / 2) * containerWidth,
            top: (state.song.position.y - state.song.size.height / 2) * containerHeight,
            width: state.song.size.width * containerWidth,
            height: state.song.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <SongOverlay
            config={state.song}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {/* The overlay is the FALLBACK renderer: when the slide carries synced
          bible objects (scene copies from the timer), those objects are the
          visual truth and the overlay must not double-render the passage. */}
      {state.bible.enabled &&
        state.bible.visible &&
        !state.objects.some((o) => o.id === BIBLE_VERSE_OBJECT_ID) && (
        <div
          className="absolute"
          style={{
            left: (state.bible.position.x - state.bible.size.width / 2) * containerWidth,
            top: (state.bible.position.y - state.bible.size.height / 2) * containerHeight,
            width: state.bible.size.width * containerWidth,
            height: state.bible.size.height * containerHeight,
            overflow: "visible",
          }}
        >
          <BibleOverlay
            config={state.bible}
            containerWidth={containerWidth}
            containerHeight={containerHeight}
          />
        </div>
      )}
      {[...state.objects]
        // Layer order is meaningful: higher layer renders on top. Sorting
        // here (rather than trusting array order) makes the inspector's
        // Layer control authoritative and prevents a high-layer object —
        // the historical "Logo at layer 4" bug — from silently covering
        // content it shouldn't.
        .sort((a, b) => a.layer - b.layer)
        .map((object) => (
        <ObjectOverlay
          key={object.id}
          object={object}
          selected={false}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          preview={false}
          editable={false}
        />
        ))}
    </div>
  );
}

export const PresentationView = memo(PresentationViewInner);
