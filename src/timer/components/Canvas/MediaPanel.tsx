import { useRef, useEffect, memo } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { MediaConfig } from "../../types";
import { getFeatherMaskStyle } from "../../utils/mask";

interface MediaPanelProps {
  media: MediaConfig;
  containerWidth: number;
  containerHeight: number;
  isPresentationMode: boolean;
  onUpdate: (updates: Partial<MediaConfig>) => void;
}

function MediaPanelInner({
  media,
  containerWidth,
  containerHeight,
  isPresentationMode,
  onUpdate,
}: MediaPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const src = media.path ? convertFileSrc(media.path) : media.file;

  const applyVideoSettings = () => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = media.volume;
    // The Live Presentation Window is the authoritative audio source while
    // presenting; the editor preview stays muted to prevent echo.
    video.muted = media.muted || isPresentationMode;
    video.currentTime = media.startTime;
    if (media.playing) {
      if (video.paused) video.play().catch(() => {});
    } else {
      if (!video.paused) video.pause();
    }
    if (video.duration && Number.isFinite(video.duration) && video.duration !== media.duration) {
      onUpdate({ duration: video.duration });
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (media.playing) {
      if (video.paused) video.play().catch(() => {});
    } else {
      if (!video.paused) video.pause();
    }
  }, [media.playing]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.currentTime !== media.startTime) {
      video.currentTime = media.startTime;
    }
  }, [media.startTime]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = media.volume;
    video.muted = media.muted || isPresentationMode;
  }, [media.volume, media.muted, isPresentationMode]);

  useEffect(() => {
    const prevent = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("dragstart", prevent, { capture: true });
    document.addEventListener("drag", prevent, { capture: true });
    document.addEventListener("dragend", prevent, { capture: true });
    document.addEventListener("drop", prevent, { capture: true });
    return () => {
      document.removeEventListener("dragstart", prevent, { capture: true });
      document.removeEventListener("drag", prevent, { capture: true });
      document.removeEventListener("dragend", prevent, { capture: true });
      document.removeEventListener("drop", prevent, { capture: true });
    };
  }, []);

  const width = media.size.width * containerWidth;
  const height = media.size.height * containerHeight;
  const left = (media.position.x - media.size.width / 2) * containerWidth;
  const top = (media.position.y - media.size.height / 2) * containerHeight;

  const startDrag = (e: React.MouseEvent) => {
    if (isPresentationMode || !wrapperRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = left;
    const initialY = top;

    const handleMove = (moveEvent: MouseEvent) => {
      if (!wrapperRef.current) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      wrapperRef.current.style.left = `${initialX + dx}px`;
      wrapperRef.current.style.top = `${initialY + dy}px`;
    };

    const handleUp = (upEvent: MouseEvent) => {
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleUp);
      const dx = upEvent.clientX - startX;
      const dy = upEvent.clientY - startY;
      const newLeft = initialX + dx;
      const newTop = initialY + dy;
      onUpdate({
        position: {
          x: (newLeft + width / 2) / containerWidth,
          y: (newTop + height / 2) / containerHeight,
        },
      });
    };

    document.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseup", handleUp);
  };

  const startResize = (dir: "se" | "sw" | "ne" | "nw") => (e: React.MouseEvent) => {
    if (isPresentationMode || !wrapperRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const initialX = left;
    const initialY = top;
    const initialWidth = width;
    const initialHeight = height;

    const handleMove = (moveEvent: MouseEvent) => {
      if (!wrapperRef.current) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      let newWidth = initialWidth;
      let newHeight = initialHeight;
      let newLeft = initialX;
      let newTop = initialY;

      if (dir.includes("e")) newWidth = Math.max(50, initialWidth + dx);
      if (dir.includes("w")) {
        newWidth = Math.max(50, initialWidth - dx);
        newLeft = initialX + (initialWidth - newWidth);
      }
      if (dir.includes("s")) newHeight = Math.max(50, initialHeight + dy);
      if (dir.includes("n")) {
        newHeight = Math.max(50, initialHeight - dy);
        newTop = initialY + (initialHeight - newHeight);
      }

      if (media.lockedAspect) {
        const aspect = initialWidth / initialHeight;
        if (dir.includes("e") || dir.includes("w")) {
          newHeight = newWidth / aspect;
        } else {
          newWidth = newHeight * aspect;
        }
      }

      wrapperRef.current.style.left = `${newLeft}px`;
      wrapperRef.current.style.top = `${newTop}px`;
      wrapperRef.current.style.width = `${newWidth}px`;
      wrapperRef.current.style.height = `${newHeight}px`;
    };

    const handleUp = (upEvent: MouseEvent) => {
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleUp);
      const dx = upEvent.clientX - startX;
      const dy = upEvent.clientY - startY;
      let newWidth = initialWidth;
      let newHeight = initialHeight;
      let newLeft = initialX;
      let newTop = initialY;

      if (dir.includes("e")) newWidth = Math.max(50, initialWidth + dx);
      if (dir.includes("w")) {
        newWidth = Math.max(50, initialWidth - dx);
        newLeft = initialX + (initialWidth - newWidth);
      }
      if (dir.includes("s")) newHeight = Math.max(50, initialHeight + dy);
      if (dir.includes("n")) {
        newHeight = Math.max(50, initialHeight - dy);
        newTop = initialY + (initialHeight - newHeight);
      }

      if (media.lockedAspect) {
        const aspect = initialWidth / initialHeight;
        if (dir.includes("e") || dir.includes("w")) {
          newHeight = newWidth / aspect;
        } else {
          newWidth = newHeight * aspect;
        }
      }

      onUpdate({
        position: {
          x: (newLeft + newWidth / 2) / containerWidth,
          y: (newTop + newHeight / 2) / containerHeight,
        },
        size: {
          width: newWidth / containerWidth,
          height: newHeight / containerHeight,
        },
      });
    };

    document.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseup", handleUp);
  };

  const handleStyle: React.CSSProperties = {
    position: "absolute",
    width: 10,
    height: 10,
    background: "#38bdf8",
    borderRadius: 2,
    zIndex: 30,
  };

  return (
    <div
      ref={wrapperRef}
      className="absolute flex items-center justify-center overflow-hidden"
      style={{
        left,
        top,
        width,
        height,
        borderRadius: media.borderRadius,
        outline: !isPresentationMode ? "1px dashed rgba(255,255,255,0.25)" : undefined,
        ...getFeatherMaskStyle(media.feather),
      }}
      onMouseDown={startDrag}
      onDragStart={(e) => e.preventDefault()}
    >
      {media.fileType === "video" ? (
        <video
          key={src}
          ref={videoRef}
          src={src}
          autoPlay={media.autoplay && media.muted}
          loop={media.loop}
          muted={media.muted || isPresentationMode}
          playsInline
          controls={!isPresentationMode}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onMouseDown={(e) => {
            if (!isPresentationMode) e.stopPropagation();
          }}
          onLoadedMetadata={applyVideoSettings}
          className="h-full w-full"
          style={{ objectFit: "contain", userSelect: "none", opacity: media.opacity, pointerEvents: isPresentationMode ? "none" : "auto" } as React.CSSProperties}
          onContextMenu={(e) => e.preventDefault()}
        />
      ) : (
        <img
          key={src}
          src={src}
          alt="Media"
          className="h-full w-full"
          style={{ objectFit: "contain", userSelect: "none", opacity: media.opacity }}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
        />
      )}
      {!isPresentationMode && (
        <div
          className="absolute inset-0 z-20"
          style={{ background: "transparent", cursor: "move" }}
          onMouseDown={startDrag}
          onDragStart={(e) => e.preventDefault()}
        />
      )}
      {!isPresentationMode && (
        <>
          <div
            style={{ ...handleStyle, right: -5, bottom: -5, cursor: "nwse-resize" }}
            onMouseDown={startResize("se")}
          />
          <div
            style={{ ...handleStyle, left: -5, bottom: -5, cursor: "nesw-resize" }}
            onMouseDown={startResize("sw")}
          />
          <div
            style={{ ...handleStyle, right: -5, top: -5, cursor: "nesw-resize" }}
            onMouseDown={startResize("ne")}
          />
          <div
            style={{ ...handleStyle, left: -5, top: -5, cursor: "nwse-resize" }}
            onMouseDown={startResize("nw")}
          />
        </>
      )}
    </div>
  );
}

export const MediaPanel = memo(MediaPanelInner);
