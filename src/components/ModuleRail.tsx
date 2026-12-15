import { MonitorPlay, Music, Timer, Settings, ListMusic, Share2, Clapperboard } from "lucide-react";
import { useAppStore } from "../store";

type ModuleId = "present" | "media" | "timer" | "songs" | "outputs" | "editor";

const MODULES: { id: ModuleId; label: string; icon: typeof Music }[] = [
  { id: "present", label: "Present", icon: MonitorPlay },
  { id: "media", label: "Media", icon: Music },
  { id: "songs", label: "Songs", icon: ListMusic },
  { id: "timer", label: "Timer", icon: Timer },
  { id: "outputs", label: "Outputs", icon: Share2 },
  { id: "editor", label: "Editor", icon: Clapperboard },
];

/** Narrow left rail for switching between application modules.
 *  Themes/Stage join this rail in later milestones. */
export function ModuleRail() {
  const module = useAppStore((s) => s.module);
  const setModule = useAppStore((s) => s.setModule);
  const setShowSettings = useAppStore((s) => s.setShowSettings);

  return (
    <nav
      aria-label="Modules"
      className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-3"
    >
      {MODULES.map(({ id, label, icon: Icon }) => {
        const active = module === id;
        return (
          <button
            key={id}
            onClick={() => setModule(id)}
            aria-current={active ? "page" : undefined}
            title={label}
            className={`flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition ${
              active
                ? "bg-accent/15 text-accent"
                : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            }`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        );
      })}
      <div className="flex-1" />
      <button
        onClick={() => setShowSettings(true)}
        title="Settings"
        className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
      >
        <Settings className="h-5 w-5" />
        Settings
      </button>
    </nav>
  );
}
