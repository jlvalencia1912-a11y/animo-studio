import { useAppStore } from "../../store";
import { TitlePanel } from "./TitlePanel";
import { BackgroundPanel } from "./BackgroundPanel";
import { ObjectsPanel } from "./ObjectsPanel";
import { SettingsPanel } from "./SettingsPanel";
import { BiblePanel } from "./BiblePanel";
import { Button } from "../common/Button";
import {
  Heading,
  Image as ImageIcon,
  Shapes,
  Settings,
  ChevronLeft,
  ChevronRight,
  BookOpen,
} from "lucide-react";

// Redundant panels removed: timer/message/media/new-song/live-visibility/presets
// are all covered natively in the Present workspace (timer objects, text,
// media import, the Songs module, live visibility control, and themes).
// What remains is what the countdown timer uniquely owns.
const tabs = [
  { id: "title", label: "Title", icon: Heading },
  { id: "background", label: "Background", icon: ImageIcon },
  { id: "bible", label: "Bible", icon: BookOpen },
  { id: "objects", label: "Objects", icon: Shapes },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

const VALID_TAB_IDS = new Set<string>(tabs.map((t) => t.id));

export function Sidebar() {
  const { settings, editor, setTab, updateSettings } = useAppStore();
  const open = settings.sidebarOpen;
  // Persisted editor state may still name a removed tab — coerce the
  // display to Title without disturbing the store.
  const activeTab = VALID_TAB_IDS.has(editor.tab) ? editor.tab : "title";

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
            const active = activeTab === tab.id;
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
                {tabs.find((t) => t.id === activeTab)?.label}
              </h2>
            </div>
            <div className="flex-1 overflow-y-auto">
              {activeTab === "title" && <TitlePanel />}
              {activeTab === "background" && <BackgroundPanel />}
              {activeTab === "objects" && <ObjectsPanel />}
              {activeTab === "settings" && <SettingsPanel />}
              {activeTab === "bible" && <BiblePanel />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
