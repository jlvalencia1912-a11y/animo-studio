import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { MiniPlayer } from "./components/MiniPlayer";
import { VideoWindow } from "./components/VideoWindow";
import { BannerWindow } from "./components/BannerWindow";
import { Layout as TimerLayout } from "./timer/components/Layout";
import { AudienceWindow } from "./workspace/AudienceWindow";
import { StageWindow } from "./workspace/StageWindow";
import { ZoomWindow } from "./workspace/ZoomWindow";
import "./index.css";

const params = new URLSearchParams(window.location.search);
const isMini = params.get("mini") === "true";
const isVideo = params.get("video") === "true";
const isBanner = params.get("banner") === "true";
const isPresentation = params.get("presentation") === "true";
const isOutput = params.get("output") === "true";
const isStage = params.get("stage") === "true";
const isZoom = params.get("zoom") === "true";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isZoom ? (
      <ZoomWindow />
    ) : isStage ? (
      <StageWindow />
    ) : isOutput ? (
      <AudienceWindow />
    ) : isPresentation ? (
      <TimerLayout />
    ) : isVideo ? (
      <VideoWindow />
    ) : isBanner ? (
      <BannerWindow />
    ) : isMini ? (
      <MiniPlayer />
    ) : (
      <App />
    )}
  </React.StrictMode>,
);
