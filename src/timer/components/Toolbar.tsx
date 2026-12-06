import { useEffect, useState } from "react";
import { useAppStore } from "../store";
import { Button } from "./common/Button";
import { formatTime } from "../types";
import {
  isPresentationWindowOpen,
  openPresentationWindow,
  closePresentationWindow,
  togglePresentationFullscreen,
  setPresentationFullscreen,
  movePresentationToNextMonitor,
} from "../utils/window";
import { listen, TauriEvent } from "@tauri-apps/api/event";

import {
  Play,
  Pause,
  RotateCcw,
  Maximize,
  Minimize,
  Monitor,
  MonitorUp,
  Timer,
  X,
  Check,
} from "lucide-react";

export function Toolbar() {
  const {
    timerState,
    remainingSeconds,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    publish,
    setPresentationMode,
  } = useAppStore();

  const [presenting, setPresenting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const refreshState = async () => {
    const open = await isPresentationWindowOpen();
    setPresenting(open);
    setPresentationMode(open);
    if (open) {
      const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
      const win = await WebviewWindow.getByLabel("presentation");
      if (win) {
        setIsFullscreen(await win.isFullscreen());
      }
    }
  };

  useEffect(() => {
    refreshState();

    let unlistenCreated: (() => void) | undefined;
    let unlistenDestroyed: (() => void) | undefined;
    listen(TauriEvent.WINDOW_CREATED, (event) => {
      if (event.payload === "presentation") {
        setPresenting(true);
        setPresentationMode(true);
        setIsFullscreen(false);
      }
    })
      .then((fn) => {
        unlistenCreated = fn;
      })
      .catch((err) => console.error("Failed to listen for window created", err));
    listen(TauriEvent.WINDOW_DESTROYED, (event) => {
      if (event.payload === "presentation") {
        setPresenting(false);
        setPresentationMode(false);
        setIsFullscreen(false);
      }
    })
      .then((fn) => {
        unlistenDestroyed = fn;
      })
      .catch((err) => console.error("Failed to listen for window destroyed", err));

    return () => {
      unlistenCreated?.();
      unlistenDestroyed?.();
    };
  }, []);

  const handleStart = () => {
    if (timerState === "running") return;
    if (timerState === "paused") resumeTimer();
    else startTimer();
  };

  const handlePause = () => {
    if (timerState === "running") pauseTimer();
  };

  const handlePresent = async () => {
    console.log("Opening presentation window...");
    publish();
    try {
      await openPresentationWindow();
    } catch (err) {
      console.error("Failed to open presentation window:", err);
      alert(`Could not open presentation window: ${err}`);
    }
  };

  const handleExit = async () => {
    await closePresentationWindow();
    setPresenting(false);
    setPresentationMode(false);
    setIsFullscreen(false);
  };

  const handleFullscreen = async () => {
    const next = await togglePresentationFullscreen();
    setIsFullscreen(next);
  };

  const handleWindowed = async () => {
    await setPresentationFullscreen(false);
    setIsFullscreen(false);
  };

  const handleNextMonitor = async () => {
    await movePresentationToNextMonitor();
  };

  return (
    <div className="flex h-16 items-center justify-between border-b border-border bg-surface px-4">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 rounded-xl bg-surface-elevated px-4 py-2 text-2xl font-medium tabular-nums text-foreground">
          <Timer className="h-5 w-5 text-muted-foreground" />
          {formatTime(remainingSeconds)}
        </div>
        <div className="text-sm text-muted-foreground">
          {timerState === "idle" && "Ready"}
          {timerState === "running" && "Running"}
          {timerState === "paused" && "Paused"}
          {timerState === "finished" && "Finished"}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="md"
          onClick={handleStart}
          disabled={timerState === "running"}
        >
          <Play className="mr-1 h-4 w-4" />
          {timerState === "paused" ? "Resume" : "Start"}
        </Button>
        <Button
          variant="secondary"
          size="md"
          onClick={handlePause}
          disabled={timerState !== "running"}
        >
          <Pause className="mr-1 h-4 w-4" /> Pause
        </Button>
        <Button variant="secondary" size="md" onClick={resetTimer}>
          <RotateCcw className="mr-1 h-4 w-4" /> Reset
        </Button>

        <div className="mx-2 h-6 w-px bg-border" />

        <Button variant="primary" size="md" onClick={publish}>
          <Check className="mr-1 h-4 w-4" /> Apply
        </Button>

        <div className="mx-2 h-6 w-px bg-border" />

        {!presenting ? (
          <Button variant="primary" size="md" onClick={handlePresent}>
            <Monitor className="mr-1 h-4 w-4" /> Present
          </Button>
        ) : (
          <>
            <Button variant="secondary" size="md" onClick={handleFullscreen}>
              <Maximize className="mr-1 h-4 w-4" /> Full Screen
            </Button>
            {isFullscreen && (
              <Button variant="secondary" size="md" onClick={handleWindowed}>
                <Minimize className="mr-1 h-4 w-4" /> Windowed
              </Button>
            )}
            <Button variant="secondary" size="md" onClick={handleNextMonitor}>
              <MonitorUp className="mr-1 h-4 w-4" /> Next Display
            </Button>
            <Button variant="danger" size="md" onClick={handleExit}>
              <X className="mr-1 h-4 w-4" /> Exit
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
