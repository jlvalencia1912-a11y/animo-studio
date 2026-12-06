import { useAppStore } from "../../store";
import { TimerPanel } from "./TimerPanel";
import { MessagePanel } from "./MessagePanel";
import { TitlePanel } from "./TitlePanel";
import { BackgroundPanel } from "./BackgroundPanel";
import { MediaPanel } from "./MediaPanel";
import { ObjectsPanel } from "./ObjectsPanel";
import { PresetsPanel } from "./PresetsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { BiblePanel } from "./BiblePanel";
import { SongsPanel } from "./SongsPanel";
import { LivePanel } from "./LivePanel";
import { Button } from "../common/Button";
import {
  Clock,
  Type,
  Heading,
  Image as ImageIcon,
  Monitor,
  Shapes,
  FolderOpen,
  Settings,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Music,
  Eye,
} from "lucide-react";

const tabs = [
  { id: "timer", label: "Timer", icon: Clock },
  { id: "message", label: "Message", icon: Type },
  { id: "title", label: "Title", icon: Heading },
  { id: "background", label: "Background", icon: ImageIcon },
  { id: "media", label: "Media", icon: Monitor },
  { id: "bible", label: "Bible", icon: BookOpen },
  { id: "songs", label: "Songs", icon: Music },
  { id: "objects", label: "Objects", icon: Shapes },
  { id: "live", label: "Live", icon: Eye },
  { id: "presets", label: "Presets", icon: FolderOpen },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

export function Sidebar() {
  const { settings, editor, setTab, updateSettings } = useAppStore();
  const open = settings.sidebarOpen;

  return (
    <div
      className={`flex shrink-0 flex-col border-r border-border bg-surface transition-all duration-300 ${
        open ? "w-80" : "w-14"
      }`}
    >
      <div className="flex h-14 items-center justify-between border-b border-border px-3">
        {open && (
          <span className="text-lg font-semibold tracking-tight text-foreground">
            Animo Studio
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => updateSettings({ sidebarOpen: !open })}
          className="px-2"
        >
          {open ? (
            <ChevronLeft className="h-5 w-5" />
          ) : (
            <ChevronRight className="h-5 w-5" />
          )}
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border py-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = editor.tab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setTab(tab.id as typeof editor.tab)}
                className={`flex h-10 w-10 flex-col items-center justify-center rounded-lg transition-colors ${
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                title={tab.label}
              >
                <Icon className="h-5 w-5" />
              </button>
            );
          })}
        </div>

        {open && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <h2 className="font-semibold text-foreground">
                {tabs.find((t) => t.id === editor.tab)?.label}
              </h2>
            </div>
            <div className="flex-1 overflow-y-auto">
              {editor.tab === "timer" && <TimerPanel />}
              {editor.tab === "message" && <MessagePanel />}
              {editor.tab === "title" && <TitlePanel />}
              {editor.tab === "background" && <BackgroundPanel />}
              {editor.tab === "media" && <MediaPanel />}
              {editor.tab === "objects" && <ObjectsPanel />}
              {editor.tab === "presets" && <PresetsPanel />}
              {editor.tab === "settings" && <SettingsPanel />}
              {editor.tab === "bible" && <BiblePanel />}
              {editor.tab === "songs" && <SongsPanel />}
              {editor.tab === "live" && <LivePanel />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
