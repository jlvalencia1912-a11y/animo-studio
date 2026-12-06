import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { MiniPlayer } from "./components/MiniPlayer";
import { VideoWindow } from "./components/VideoWindow";
import { BannerWindow } from "./components/BannerWindow";
import { Layout as TimerLayout } from "./timer/components/Layout";
import "./index.css";

const params = new URLSearchParams(window.location.search);
const isMini = params.get("mini") === "true";
const isVideo = params.get("video") === "true";
const isBanner = params.get("banner") === "true";
const isPresentation = params.get("presentation") === "true";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isPresentation ? (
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
