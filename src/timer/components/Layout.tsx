import { useEffect, useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Toolbar } from "./Toolbar";
import { PresentationCanvas } from "./Canvas";
import { PresentationView } from "./PresentationView";
import { useAppStore } from "../store";
import { useTimer } from "../hooks/useTimer";
import { playNotificationSound } from "../utils/audio";
import {
  broadcastPresentationState,
  onPresentationState,
  notifyPresentationReady,
  onPresentationReady,
} from "../utils/sync";
import {
  openPresentationWindow,
  closePresentationWindow,
} from "../utils/window";
import type { PresentationState } from "../types";
import { DEFAULT_PRESET } from "../types";

const isPresentationWindow = new URLSearchParams(window.location.search).get(
  "presentation",
) === "true";

function MainLayout() {
  const {
    settings,
    live,
    timerState,
  } = useAppStore();
  const playedFinish = useRef(false);

  useTimer();

  useEffect(() => {
    if (live) {
      broadcastPresentationState(live);
    }
  }, [live]);

  useEffect(() => {
    return onPresentationReady(() => {
      const state = useAppStore.getState();
      if (state.live) {
        broadcastPresentationState(state.live);
      }
    });
  }, []);

  useEffect(() => {
    if (timerState === "finished" && !playedFinish.current) {
      playNotificationSound(settings.audio.sound, settings.audio.volume);
      playedFinish.current = true;
    }
    if (timerState !== "finished") {
      playedFinish.current = false;
    }
  }, [timerState, settings.audio.sound, settings.audio.volume]);

  const { startTimer, pauseTimer, resumeTimer, resetTimer } = useAppStore();

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;
      if (isTyping) return;

      if (e.key === "Escape") {
        closePresentationWindow();
      }
      if ((e.key === "f" || e.key === "F") && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        openPresentationWindow();
      }
      if (e.key === " ") {
        e.preventDefault();
        if (timerState === "running") pauseTimer();
        else if (timerState === "paused") resumeTimer();
        else if (timerState === "finished") resetTimer();
        else startTimer();
      }
      if (e.key === "r" || e.key === "R") {
        resetTimer();
      }
    },
    [
      timerState,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
    ],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex h-full w-full overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col min-w-0">
        <Toolbar />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="aspect-video w-full max-w-6xl overflow-hidden rounded-2xl border border-border shadow-2xl">
            <PresentationCanvas />
          </div>
        </div>
      </div>
    </div>
  );
}

function PresentationWindow() {
  const [state, setState] = useState<PresentationState>({
    presetId: DEFAULT_PRESET.id,
    timer: DEFAULT_PRESET.timer,
    message: DEFAULT_PRESET.message,
    title: DEFAULT_PRESET.title,
    background: DEFAULT_PRESET.background,
    media: DEFAULT_PRESET.media,
    clock: DEFAULT_PRESET.clock,
    bible: DEFAULT_PRESET.bible,
    song: DEFAULT_PRESET.song,
    objects: [],
    remainingSeconds: DEFAULT_PRESET.timer.duration,
    timerState: "idle",
    now: Date.now(),
  });
  const [container, setContainer] = useState({ width: 0, height: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cursorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    notifyPresentationReady();
    return onPresentationState((incoming) => {
      setState(incoming);
    });
  }, []);

  useEffect(() => {
    const appWindow = getCurrentWindow();
    const refresh = () => {
      Promise.all([appWindow.isFullscreen(), appWindow.isMaximized()])
        .then(([isFullscreen, isMaximized]) => {
          setFullscreen(isFullscreen);
          setMaximized(isMaximized);
        })
        .catch(() => {});
    };
    refresh();
    let unlistenResize: (() => void) | undefined;
    let unlistenFullscreen: (() => void) | undefined;
    appWindow.onResized(refresh).then((fn) => {
      unlistenResize = fn;
    });
    listen<boolean>("animotimer:fullscreen", (event) => {
      setFullscreen(event.payload);
    }).then((fn) => {
      unlistenFullscreen = fn;
    });
    return () => {
      unlistenResize?.();
      unlistenFullscreen?.();
    };
  }, []);

  useEffect(() => {
    if (!wrapperRef.current) return;
    const el = wrapperRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setContainer({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const enterPresentationFullscreen = useCallback(async () => {
    const appWindow = getCurrentWindow();
    setFullscreen(true);
    setMaximized(false);
    await appWindow.setDecorations(false);
    await appWindow.setFullscreen(true);
  }, []);

  const restorePresentationWindow = useCallback(async () => {
    const appWindow = getCurrentWindow();
    await appWindow.setFullscreen(false);
    await appWindow.unmaximize();
    setFullscreen(false);
    setMaximized(false);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (fullscreen || maximized) {
          restorePresentationWindow();
        } else {
          closePresentationWindow();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fullscreen, maximized, restorePresentationWindow]);

  const stageWidth = Math.min(container.width, container.height * (16 / 9));
  const stageHeight = stageWidth * (9 / 16);

  useEffect(() => {
    const hideCursor = () => {
      document.body.style.cursor = "none";
    };
    const showCursor = () => {
      document.body.style.cursor = "auto";
      if (cursorTimer.current) clearTimeout(cursorTimer.current);
      cursorTimer.current = setTimeout(hideCursor, 2500);
    };

    showCursor();
    window.addEventListener("mousemove", showCursor);
    return () => {
      window.removeEventListener("mousemove", showCursor);
      document.body.style.cursor = "";
      if (cursorTimer.current) clearTimeout(cursorTimer.current);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {!fullscreen && !maximized && (
        <div
          data-tauri-drag-region
          className="absolute inset-x-0 top-0 z-20 flex h-9 select-none items-center justify-between bg-[#f3f3f3]/95 pl-3 text-xs text-black backdrop-blur"
          onDoubleClick={enterPresentationFullscreen}
        >
          <span>Animo Studio – Presentation</span>
          <div className="flex h-full" data-tauri-drag-region="false">
            <button
              type="button"
              aria-label="Minimize"
              className="flex w-11 items-center justify-center hover:bg-black/10"
              onClick={() => getCurrentWindow().minimize()}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Full screen"
              className="flex w-11 items-center justify-center hover:bg-black/10"
              onClick={enterPresentationFullscreen}
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label="Close"
              className="flex w-11 items-center justify-center hover:bg-red-600 hover:text-white"
              onClick={() => getCurrentWindow().close()}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      <div ref={wrapperRef} className="absolute inset-0 flex items-center justify-center overflow-hidden bg-black">
        <AnimatePresence mode="wait">
          <motion.div
            key={state.presetId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="relative z-10 overflow-hidden"
            style={{ width: stageWidth, height: stageHeight }}
          >
            <PresentationView
              state={state}
              containerWidth={stageWidth}
              containerHeight={stageHeight}
              renderBackground={true}
            />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Layout() {
  if (isPresentationWindow) {
    return <PresentationWindow />;
  }
  return <MainLayout />;
}
