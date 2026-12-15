import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, X, PictureInPicture2 } from "lucide-react";
import { Logo } from "./components/Logo";
import { Sidebar } from "./components/Sidebar";
import { PlayerBar } from "./components/PlayerBar";
import { TrackList } from "./components/TrackList";
import { SettingsPanel } from "./components/SettingsPanel";
import { NewSongsDialog } from "./components/NewSongsDialog";
import { EqualizerPanel } from "./components/EqualizerPanel";
import { HistoryPanel } from "./components/HistoryPanel";
import { TagEditorDialog } from "./components/TagEditorDialog";
import { AddFromLinkDialog } from "./components/AddFromLinkDialog";
import { VideoOverlay } from "./components/VideoOverlay";
import { useAppStore } from "./store";
import { play, pause, seek, next, prev, initMediaPort } from "./lib/player";
import { handleRemoteKey } from "./workspace/remoteControl";
import { startBridge } from "./lib/bridge";
import { startFileDropListener } from "./lib/dnd";
import { stopRecording } from "./lib/recorder";
import { startVideoBridge } from "./lib/videoWindow";
import { startBannerBridge } from "./lib/bannerWindow";
import { openMiniPlayer } from "./lib/window";
import TimerApp from "./timer/TimerApp";
import { ModuleRail } from "./components/ModuleRail";
import { PresentHome } from "./modules/PresentHome";
import { SongsModule } from "./modules/SongsModule";
import { OutputsModule } from "./modules/OutputsModule";
import { VideoEditorModule } from "./modules/videoEditor/VideoEditorModule";
import { useCameraHub } from "./workspace/cameraHub";
import { useEngineStore } from "./engine/store";
import { useLiveBroadcast } from "./workspace/useLiveBroadcast";
import { onAudienceNav } from "./workspace/liveSync";

interface ScanProgressPayload {
  scanned: number;
  total: number;
  current: string;
}

/** Pulsing REC badge with elapsed time; click to stop and save. */
function RecordingBadge() {
  const startedAt = useAppStore((s) => s.recording?.startedAt);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  if (!startedAt) return null;
  const sec = Math.floor((now - startedAt) / 1000);
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return (
    <button
      onClick={() => stopRecording().catch(() => {})}
      role="status"
      title="Recording — click to stop and save"
      className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums text-danger transition hover:bg-danger/10"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
      REC {mm}:{ss}
    </button>
  );
}

/** Always-visible remote control mode — the operator must never wonder what
 *  the clicker is driving mid-service. Click cycles the modes; details and
 *  button mappings live in Settings → Presentation remote. */
function RemoteModeChip() {
  const mode = useAppStore((s) => s.remote.mode);
  const setRemoteMode = useAppStore((s) => s.setRemoteMode);
  const ORDER = ["auto", "lyrics", "presentation", "media"] as const;
  const LABEL: Record<(typeof ORDER)[number], string> = {
    auto: "Auto",
    lyrics: "Lyrics",
    presentation: "Present",
    media: "Media",
  };
  return (
    <button
      onClick={() => {
        const i = ORDER.indexOf(mode);
        setRemoteMode(ORDER[(i + 1) % ORDER.length]);
      }}
      title={`Remote mode: ${LABEL[mode]} — click to change. Mappings in Settings → Presentation remote`}
      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide transition ${
        mode === "auto"
          ? "border-border text-muted-foreground hover:text-foreground"
          : "border-accent bg-accent/15 text-accent"
      }`}
    >
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
      Remote: {LABEL[mode]}
    </button>
  );
}


export function App() {
  const {
    scanning,
    scanProgress,
    playbackError,
    setPlaybackError,
    settings,
    trackDrag,
    module,
  } = useAppStore();

  // Main window owns the audio engine; it bridges state/commands to the mini
  // player window and the system tray.
  useEffect(() => {
    startBridge();
  }, []);

  // The Bible rail module was removed (verses flow Timer → Present instead);
  // anyone with it persisted lands on Present rather than the media fallback.
  useEffect(() => {
    if ((module as string) === "bible") useAppStore.getState().setModule("present");
  }, [module]);

  // Keep the native close-to-tray behavior in sync with the setting
  useEffect(() => {
    invoke("set_close_to_tray", { enabled: settings.closeToTray }).catch(() => {});
  }, [settings.closeToTray]);

  // Own every camera once and forward frames to the output windows.
  useCameraHub();

  // The live broadcast must run no matter which module is open — it lived
  // in the workspace before, so switching to Songs silently froze the
  // audience output.
  useLiveBroadcast();

  // Keys forwarded from the audience window (it often has focus right after
  // opening — the clicker must work regardless).
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onAudienceNav((key, code) => {
      handleRemoteKey(key, code);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten?.();
  }, []);

  // Presentation-remote keys are global: arrows/PageUp/PageDown/space advance
  // the live output from ANY module — the operator may be looking at the
  // Songs library, not the workspace, when walking a song's lines.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const typing =
        !!t &&
        (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (typing) return;
      if (handleRemoteKey(e.key, e.code)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Scan progress events from Rust
  useEffect(() => {
    const un = listen<ScanProgressPayload>("amp:scan-progress", (e) => {
      useAppStore.getState().setScanProgress(e.payload);
    });
    return () => {
      un.then((f) => f());
    };
  }, []);

  // OS file drops (Tauri intercepts them; DOM drop events don't fire)
  useEffect(() => startFileDropListener(), []);

  // Video pop-up window bridge (state reports -> store)
  useEffect(() => startVideoBridge(), []);

  // Banner display window bridge
  useEffect(() => startBannerBridge(), []);

  // Embedded media server port (127.0.0.1) for audio/video streaming
  useEffect(() => {
    initMediaPort();
  }, []);

  // Light/dark theme
  const theme = useAppStore((s) => s.settings.theme);
  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  // Native menu bar actions (File/Playback)
  useEffect(() => {
    const un = listen<string>("amp:menu", (e) => {
      const s = useAppStore.getState();
      switch (e.payload) {
        case "add-files":
          s.setShowNewSongs(true);
          break;
        case "add-link":
          s.setShowLinkDialog(true);
          break;
        case "settings":
          s.setShowSettings(true);
          break;
        case "toggle-play":
          if (s.isPlaying) pause();
          else play();
          break;
        case "prev":
          prev();
          break;
        case "next":
          next();
          break;
      }
    });
    return () => {
      un.then((f) => f());
    };
  }, []);

  // Safety net: clear drop-zone highlight when any internal drag ends
  useEffect(() => {
    const clear = () => useAppStore.getState().setDropTarget(null);
    window.addEventListener("dragend", clear);
    return () => window.removeEventListener("dragend", clear);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (
        el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT" ||
        el.isContentEditable
      ) {
        return;
      }
      const s = useAppStore.getState();
      if (s.module !== "media") return;
      // The remote config is the single authority on its keys — when a
      // clicker button is mapped, the media shortcuts must not double-fire
      // (the directive's no-conflicting-listeners rule).
      const rc = s.remote;
      const claimed = [...rc.nextKeys, ...rc.prevKeys, ...rc.hideKeys].some(
        (k) => k.key === e.key || (k.code !== "" && k.code === e.code),
      );
      if (claimed) return;
      switch (e.code) {
        case "Space":
          e.preventDefault();
          if (s.isPlaying) pause();
          else play();
          break;
        case "ArrowRight":
          seek(s.position + 5);
          break;
        case "ArrowLeft":
          seek(Math.max(0, s.position - 5));
          break;
        case "ArrowUp":
          e.preventDefault();
          s.setVolume(Math.min(1, s.volume + 0.05));
          break;
        case "ArrowDown":
          e.preventDefault();
          s.setVolume(Math.max(0, s.volume - 0.05));
          break;
        case "KeyM":
          s.setMuted(!s.muted);
          break;
        case "Delete":
        case "Backspace": {
          if (!s.selectedTrackIds.length) break;
          e.preventDefault();
          if (s.view.kind === "playlist") {
            s.removeTracksFromPlaylist(s.view.id, s.selectedTrackIds);
            s.setSelectedTrackIds([]);
          } else if (
            s.view.kind === "section" &&
            s.view.id !== "recordings"
          ) {
            // Keep in library — just unassign this section
            s.unassignTracksFromSection(s.selectedTrackIds);
          } else {
            pause();
            s.removeTracks(s.selectedTrackIds);
          }
          break;
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-full flex-col">
      {/* Title bar area */}
      <header
        data-tauri-drag-region
        className="glass flex h-14 shrink-0 items-center justify-between border-b border-border px-4"
      >
        <Logo />
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <RecordingBadge />
          {scanning && scanProgress && (
            <span className="tabular-nums" role="status">
              Scanning… {scanProgress.scanned}
              {scanProgress.total > 0 ? ` / ${scanProgress.total}` : ""}
            </span>
          )}
          <RemoteModeChip />
          <button
            onClick={openMiniPlayer}
            aria-label="Open mini player"
            title="Mini player (always on top)"
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
          >
            <PictureInPicture2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Playback error banner */}
      {playbackError && (
        <div
          role="alert"
          className="flex shrink-0 items-center gap-2 border-b border-warning/30 bg-warning/10 px-5 py-2 text-sm text-warning"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate" title={playbackError}>
            {playbackError}
          </span>
          <button
            onClick={() => setPlaybackError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 transition hover:bg-warning/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <ModuleRail />
        {module === "timer" ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TimerApp />
          </div>
        ) : module === "present" ? (
          <PresentHome />
        ) : module === "songs" ? (
          <SongsModule />
        ) : module === "outputs" ? (
          <OutputsModule />
        ) : module === "editor" ? (
          <VideoEditorModule />
        ) : (
          <>
            <Sidebar />
            <main data-drop-view className="relative flex min-w-0 flex-1 flex-col">
              <TrackList />
              <VideoOverlay />
            </main>
          </>
        )}
      </div>

      {module === "media" && <PlayerBar />}

      {/* Track-drag ghost pill */}
      {trackDrag && (
        <div
          className="pointer-events-none fixed z-50 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground shadow-lg"
          style={{ left: trackDrag.x + 14, top: trackDrag.y + 14 }}
        >
          {trackDrag.ids.length} track{trackDrag.ids.length === 1 ? "" : "s"}
        </div>
      )}

      {/* Dialogs */}
      <SettingsPanel />
      <NewSongsDialog />
      <EqualizerPanel />
      <HistoryPanel />
      <TagEditorDialog />
      <AddFromLinkDialog />
    </div>
  );
}
