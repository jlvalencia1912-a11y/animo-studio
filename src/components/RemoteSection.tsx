// Remote Setup — configure what each clicker/keyboard button does and test
// it live. Clickers are just USB keyboards that send arbitrary keys, so
// nothing here assumes specific buttons: Capture listens for the actual
// press and stores whatever arrives; the test pad shows exactly what was
// detected and what action it currently maps to.
import { useEffect, useState } from "react";
import { Radio, RotateCcw, X } from "lucide-react";
import { useAppStore, DEFAULT_REMOTE, type RemoteMode } from "../store";

type Action = "next" | "prev" | "hide";

const ACTION_LABEL: Record<Action, string> = {
  next: "Next (line / slide)",
  prev: "Previous",
  hide: "Hide / show lower third",
};

const MODES: { id: RemoteMode; label: string; hint: string }[] = [
  { id: "auto", label: "Auto", hint: "Lyrics while visible, deck otherwise — recommended" },
  { id: "lyrics", label: "Lyrics", hint: "Buttons step lyric lines only, never the deck" },
  { id: "presentation", label: "Present", hint: "Buttons drive the deck; lyrics ride along" },
  { id: "media", label: "Media", hint: "Buttons control music playback (prev/next track)" },
];

function keyLabel(k: { key: string; code: string }): string {
  if (k.key === " ") return "Space";
  return k.key.length > 14 ? k.code || k.key : k.key;
}

export function RemoteSection() {
  const remote = useAppStore((s) => s.remote);
  const setRemoteMode = useAppStore((s) => s.setRemoteMode);
  const setRemoteKeys = useAppStore((s) => s.setRemoteKeys);
  const resetRemote = useAppStore((s) => s.resetRemote);

  const [capturing, setCapturing] = useState<Action | null>(null);
  const [lastKey, setLastKey] = useState<{ key: string; code: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Bare modifiers are never real buttons — some clickers leak them
      // (Logitech's F5/Esc button dead-ends as a lone Shift on macOS), and
      // capturing one would fire on every capital letter the operator types.
      const bareModifier = ["Shift", "Control", "Alt", "Meta"].includes(e.key);
      if (capturing && bareModifier) return;
      if (capturing) {
        // Assign — and stop the press from also navigating the live output.
        e.preventDefault();
        e.stopImmediatePropagation();
        const press = { key: e.key, code: e.code };
        const current =
          capturing === "next" ? remote.nextKeys : capturing === "prev" ? remote.prevKeys : remote.hideKeys;
        if (!current.some((k) => k.key === press.key || k.code === press.code)) {
          setRemoteKeys(capturing, [...current, press]);
        }
        setCapturing(null);
      } else {
        setLastKey({ key: e.key, code: e.code });
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [capturing, remote, setRemoteKeys]);

  const actionFor = (k: { key: string; code: string } | null): string => {
    if (!k) return "";
    const hit = (list: { key: string; code: string }[]) =>
      list.some((x) => x.key === k.key || (x.code !== "" && x.code === k.code));
    if (hit(remote.hideKeys)) return "→ hide / show lower third";
    if (hit(remote.nextKeys)) return "→ next";
    if (hit(remote.prevKeys)) return "→ previous";
    return "→ not mapped to anything";
  };

  const rows: { action: Action; keys: { key: string; code: string }[] }[] = [
    { action: "next", keys: remote.nextKeys },
    { action: "prev", keys: remote.prevKeys },
    { action: "hide", keys: remote.hideKeys },
  ];

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Radio className="h-4 w-4 text-muted-foreground" />
          Presentation remote
        </h3>
        <button
          onClick={resetRemote}
          className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition hover:text-foreground"
          title="Restore default arrow-key mappings"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset defaults
        </button>
      </div>

      {/* control mode */}
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setRemoteMode(m.id)}
            title={m.hint}
            className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
              remote.mode === m.id
                ? "border-accent bg-accent/15 text-accent"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="mb-3 text-[11px] text-muted-foreground">
        {MODES.find((m) => m.id === remote.mode)?.hint}
      </p>

      {/* test pad */}
      <div className="mb-3 rounded-lg border border-dashed border-border bg-surface-elevated p-3 text-center">
        {capturing ? (
          <p className="text-sm text-accent">
            Press the remote button for <strong>{ACTION_LABEL[capturing]}</strong>…
          </p>
        ) : lastKey ? (
          <p className="text-sm text-foreground">
            Detected{" "}
            <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-xs">
              {keyLabel(lastKey)}
            </code>{" "}
            <span className="text-muted-foreground">({lastKey.code || "no code"})</span>{" "}
            <span className="text-accent">{actionFor(lastKey)}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Press any button on your remote or keyboard — it shows up here
          </p>
        )}
      </div>

      {/* mappings */}
      <div className="flex flex-col gap-2">
        {rows.map(({ action, keys }) => (
          <div key={action} className="flex items-center gap-2">
            <span className="w-40 shrink-0 text-xs text-foreground">{ACTION_LABEL[action]}</span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {keys.length === 0 && (
                <span className="text-[11px] italic text-muted-foreground">no keys mapped</span>
              )}
              {keys.map((k, i) => (
                <span
                  key={`${k.key}-${k.code}-${i}`}
                  className="flex items-center gap-1 rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-foreground"
                >
                  {keyLabel(k)}
                  <button
                    onClick={() =>
                      setRemoteKeys(action, keys.filter((_, j) => j !== i))
                    }
                    className="text-muted-foreground hover:text-danger"
                    title="Remove this key"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
            <button
              onClick={() => setCapturing(capturing === action ? null : action)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                capturing === action
                  ? "bg-accent text-accent-foreground"
                  : "border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {capturing === action ? "Listening…" : "+ Capture"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
