import { open } from "@tauri-apps/plugin-dialog";
import { useEngineStore } from "../engine/store";
import type { Slide } from "../engine/types";
import type { SceneElementKey } from "./sceneUtils";
import type { TextBoxConfig, TimerMode } from "../timer/types";
import { BIBLE_VERSE_OBJECT_ID, BIBLE_REFERENCE_OBJECT_ID } from "../timer/types";
import type { BibleConfig } from "../timer/types";
import { useState } from "react";
import { useAppStore as useTimerStore } from "../timer/store";
import { FONT_OPTIONS } from "../timer/utils/fonts";
import {
  BIBLE_BOOKS,
  parseReference,
  buildReference,
  fetchBiblePassage,
} from "../timer/utils/bible";
import { getBibleApiKey } from "../timer/utils/keyring";
import { applyBiblePatch, navigateBiblePatch, extendBiblePatch } from "../engine/bibleScene";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="w-16 shrink-0">{label}</span>
      {children}
    </label>
  );
}

function Num({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <input
      type="number"
      value={Math.round(value * 1000) / 1000}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const v = parseFloat(e.target.value);
        if (!isNaN(v)) onChange(v);
      }}
      className="w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
    />
  );
}

function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={0.01}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full accent-accent"
    />
  );
}

function Color({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="color"
      value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#ffffff"}
      onChange={(e) => onChange(e.target.value)}
      className="h-6 w-10 cursor-pointer rounded border border-border bg-surface-elevated"
    />
  );
}

function Check({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      checked={value}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 accent-accent"
    />
  );
}

/** Right-hand property inspector. Edits write to the engine store through
 *  mutateSlide, so every change is undoable + autosaved. */
function ThemeSection({ presentationId, slide }: { presentationId: string; slide: Slide }) {
  const themes = useEngineStore((s) => s.themes);
  const applyTheme = useEngineStore((s) => s.applyTheme);
  const applyThemeToPresentation = useEngineStore((s) => s.applyThemeToPresentation);
  const saveSlideAsTheme = useEngineStore((s) => s.saveSlideAsTheme);
  const deleteTheme = useEngineStore((s) => s.deleteTheme);
  const [themeId, setThemeId] = useState("");
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");

  const theme = themes.find((t) => t.id === themeId);
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Theme
      </h3>
      <div className="flex items-center gap-1">
        <select
          value={themeId}
          onChange={(e) => setThemeId(e.target.value)}
          className="min-w-0 flex-1 rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground"
        >
          <option value="">Choose a theme…</option>
          {themes.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        {theme && (
          <button
            onClick={() => { deleteTheme(theme.id); setThemeId(""); }}
            title="Remove this theme"
            className="shrink-0 rounded border border-danger/40 px-1.5 py-1 text-[10px] text-danger transition hover:bg-danger/10"
          >
            ✕
          </button>
        )}
      </div>
      <div className="flex gap-1">
        <button
          disabled={!themeId}
          onClick={() => applyTheme(presentationId, slide.id, themeId)}
          className="flex-1 rounded-lg bg-accent px-2 py-1.5 text-xs font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
        >
          Apply to slide
        </button>
        <button
          disabled={!themeId}
          onClick={() => applyThemeToPresentation(presentationId, themeId)}
          className="flex-1 rounded-lg border border-border px-2 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-hover disabled:opacity-50"
        >
          Apply to all
        </button>
      </div>
      {saving ? (
        <div className="flex items-center gap-1">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && name.trim()) {
                saveSlideAsTheme(presentationId, slide.id, name.trim());
                setSaving(false); setName("");
              }
              if (e.key === "Escape") { setSaving(false); setName(""); }
            }}
            placeholder="Theme name…"
            className="min-w-0 flex-1 rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <button
            disabled={!name.trim()}
            onClick={() => {
              saveSlideAsTheme(presentationId, slide.id, name.trim());
              setSaving(false); setName("");
            }}
            className="shrink-0 rounded-lg bg-accent px-2 py-1 text-xs font-medium text-accent-foreground disabled:opacity-50"
          >
            Save
          </button>
        </div>
      ) : (
        <button
          onClick={() => setSaving(true)}
          className="rounded-lg border border-border px-2 py-1 text-xs text-muted-foreground transition hover:bg-surface-hover"
        >
          Save this slide's look as a theme
        </button>
      )}
      <span className="text-[10px] text-muted-foreground">
        Reskins fonts, colors, background — never your layout.
      </span>
    </div>
  );
}

export function Inspector({
  presentationId,
  slide,
  width = 256,
}: {
  presentationId: string;
  slide: Slide;
  width?: number;
}) {
  const selectedElement = useEngineStore((s) => s.selectedElement);
  const mutateSlide = useEngineStore((s) => s.mutateSlide);

  const patch = (key: SceneElementKey, fn: (sl: Slide) => Partial<Slide>) =>
    mutateSlide(presentationId, slide.id, fn);

  if (!selectedElement) {
    // slide-level properties
    return (
      <div className="flex shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-surface p-3"
        style={{ width }}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Slide
        </h3>
        <Row label="Name">
          <input
            value={slide.name ?? ""}
            placeholder="Untitled slide"
            onChange={(e) =>
              mutateSlide(presentationId, slide.id, () => ({ name: e.target.value }))
            }
            className="w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </Row>
        <Row label="Kind">
          <span className="text-xs text-foreground capitalize">{slide.kind}</span>
        </Row>
        <Row label="Transition">
          <select
            value={slide.transition ?? "fade"}
            onChange={(e) =>
              mutateSlide(presentationId, slide.id, () => ({
                transition: e.target.value as Slide["transition"],
              }))
            }
            className="w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground"
          >
            <option value="cut">Cut</option>
            <option value="fade">Fade</option>
            <option value="slide-left">Slide left</option>
            <option value="slide-up">Slide up</option>
          </select>
        </Row>
        <Row label="Auto-adv.">
          <Num
            value={slide.duration ?? 0}
            min={0}
            max={3600}
            step={1}
            onChange={(v) =>
              mutateSlide(presentationId, slide.id, () => ({
                duration: v > 0 ? v : undefined,
              }))
            }
          />
        </Row>
        <span className="-mt-2 text-[10px] text-muted-foreground">
          seconds, 0 = manual
        </span>
        <Row label="Notes">
          <textarea
            value={slide.notes ?? ""}
            rows={4}
            placeholder="Speaker notes…"
            onChange={(e) =>
              mutateSlide(presentationId, slide.id, () => ({ notes: e.target.value }))
            }
            className="w-full resize-y rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </Row>
        <div className="border-t border-border pt-2">
          <ThemeSection presentationId={presentationId} slide={slide} />
        </div>
        <h3 className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Elements
        </h3>
        {(["timer", "title", "message", "clock", "song", "bible"] as const).map((k) => {
          const c = slide[k] as unknown as { visible?: boolean; enabled?: boolean } | undefined;
          if (!c || typeof c !== "object" || !("visible" in c)) return null;
          return (
            <Row key={k} label={k === "bible" ? "Scripture" : k.charAt(0).toUpperCase() + k.slice(1)}>
              <Check
                value={c.visible !== false && (k !== "clock" || c.enabled !== false)}
                onChange={(v) =>
                  mutateSlide(presentationId, slide.id, (sl) =>
                    k === "bible"
                      ? applyBiblePatch(sl, { visible: v, enabled: v })
                      : (({
                          [k]: { ...(sl as never as Record<string, object>)[k], visible: v, ...(k === "clock" ? { enabled: v } : {}) },
                        }) as Partial<Slide>),
                  )
                }
              />
            </Row>
          );
        })}
        <p className="mt-2 text-[11px] text-muted-foreground">
          Select an element on the canvas to edit its properties. Double-click a text
          element to edit it in place; Delete hides the selected element.
        </p>
      </div>
    );
  }

  // ---- element-level properties ----
  const key = selectedElement as SceneElementKey;

  if (key.startsWith("object:")) {
    const id = key.slice(7);
    const obj = slide.objects.find((o) => o.id === id);
    if (!obj) return null;
    const patchObj = (partial: Partial<typeof obj>) =>
      patch(key, (sl) => ({
        objects: sl.objects.map((o) => (o.id === id ? ({ ...o, ...partial } as typeof o) : o)),
      }));
    const isText = !("value" in obj) && !("file" in obj);
    const isBibleObject = id === BIBLE_VERSE_OBJECT_ID || id === BIBLE_REFERENCE_OBJECT_ID;
    const label =
      id === BIBLE_VERSE_OBJECT_ID
        ? "Verse text"
        : id === BIBLE_REFERENCE_OBJECT_ID
          ? "Reference line"
          : "value" in obj
            ? "QR code"
            : "file" in obj
              ? "Logo"
              : "Text box";
    return (
      <div className="flex shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-surface p-3"
        style={{ width }}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </h3>
        <Row label="X"><Num value={obj.x} onChange={(v) => patchObj({ x: v })} /></Row>
        <Row label="Y"><Num value={obj.y} onChange={(v) => patchObj({ y: v })} /></Row>
        <Row label="Width"><Num value={obj.width} onChange={(v) => patchObj({ width: v })} /></Row>
        <Row label="Height"><Num value={obj.height} onChange={(v) => patchObj({ height: v })} /></Row>
        <Row label="Rotation"><Num value={obj.rotation} min={-360} max={360} step={1} onChange={(v) => patchObj({ rotation: v })} /></Row>
        <Row label="Opacity"><Slider value={obj.opacity} onChange={(v) => patchObj({ opacity: v })} /></Row>
        <Row label="Layer"><Num value={obj.layer} min={0} max={100} step={1} onChange={(v) => patchObj({ layer: v })} /></Row>
        <Row label="Visible"><Check value={obj.visible} onChange={(v) => patchObj({ visible: v })} /></Row>
        {isText && (
          <>
            <Row label="Text">
              <textarea
                value={(obj as TextBoxConfig).text}
                rows={3}
                onChange={(e) => patchObj({ text: e.target.value } as Partial<typeof obj>)}
                className="w-full resize-y rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </Row>
            <Row label="Font size">
              <Num
                value={(obj as TextBoxConfig).fontSize}
                min={4}
                max={400}
                step={1}
                onChange={(v) => patchObj({ fontSize: v } as Partial<typeof obj>)}
              />
            </Row>
            <Row label="Color">
              <Color
                value={(obj as TextBoxConfig).color}
                onChange={(v) => patchObj({ color: v } as Partial<typeof obj>)}
              />
            </Row>
          </>
        )}
        {isBibleObject ? (
          // Bible objects are structural: removing them would break the sync
          // that keeps the verse text in step with navigation, so hide instead.
          <button
            onClick={() => patchObj({ visible: false } as Partial<typeof obj>)}
            className="mt-1 rounded-lg border border-danger/40 px-2 py-1 text-xs text-danger transition hover:bg-danger/10"
          >
            Hide object
          </button>
        ) : (
          <button
            onClick={() =>
              patch(key, (sl) => ({ objects: sl.objects.filter((o) => o.id !== id) }))
            }
            className="mt-1 rounded-lg border border-danger/40 px-2 py-1 text-xs text-danger transition hover:bg-danger/10"
          >
            Delete object
          </button>
        )}
        {isBibleObject && (
          // Selecting the verse or reference object exposes the same passage
          // management as the Scripture element — pick any book/chapter/verse,
          // step through verses, and restyle each line independently.
          <>
            <div className="my-1 border-t border-border" />
            <BibleElementEditor
              cfg={slide.bible}
              slide={slide}
              presentationId={presentationId}
              mutate={(fn) => mutateSlide(presentationId, slide.id, fn)}
              patchCfg={(partial) => patch(key, (sl) => applyBiblePatch(sl, partial))}
              patchStyle={(partial) =>
                patch(key, (sl) =>
                  applyBiblePatch(sl, { style: { ...sl.bible.style, ...partial } }),
                )
              }
            />
          </>
        )}
      </div>
    );
  }

  // scene elements: timer / message / title / clock / media / song
  const cfg = slide[key as "timer" | "message" | "title" | "clock" | "media" | "song"] as any;
  if (!cfg) return null;
  const patchCfg = (partial: Record<string, unknown>) =>
    patch(key, (sl) =>
      key === "bible"
        ? applyBiblePatch(sl, partial)
        : ({ [key]: { ...(sl as any)[key], ...partial } } as Partial<Slide>),
    );
  const patchStyle = (partial: Record<string, unknown>) =>
    patch(key, (sl) =>
      key === "bible"
        ? applyBiblePatch(sl, { style: { ...sl.bible.style, ...partial } })
        : ({
            [key]: { ...(sl as any)[key], style: { ...(sl as any)[key].style, ...partial } },
          } as Partial<Slide>),
    );

  const label = key.charAt(0).toUpperCase() + key.slice(1);
  return (
    <div className="flex shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-surface p-3"
        style={{ width }}>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </h3>
      <Row label="Center X"><Num value={cfg.position.x} onChange={(v) => patchCfg({ position: { ...cfg.position, x: v } })} /></Row>
      <Row label="Center Y"><Num value={cfg.position.y} onChange={(v) => patchCfg({ position: { ...cfg.position, y: v } })} /></Row>
      <Row label="Width"><Num value={cfg.size.width} onChange={(v) => patchCfg({ size: { ...cfg.size, width: v } })} /></Row>
      <Row label="Height"><Num value={cfg.size.height} onChange={(v) => patchCfg({ size: { ...cfg.size, height: v } })} /></Row>
      {"visible" in cfg && (
        <Row label="Visible"><Check value={cfg.visible} onChange={(v) => patchCfg({ visible: v })} /></Row>
      )}
      {key !== "bible" && cfg.style?.fontSize != null && (
        <Row label="Font size">
          <Num value={cfg.style.fontSize} min={4} max={400} step={1} onChange={(v) => patchStyle({ fontSize: v })} />
        </Row>
      )}
      {key !== "bible" && cfg.style?.color != null && (
        <Row label="Color"><Color value={cfg.style.color} onChange={(v) => patchStyle({ color: v })} /></Row>
      )}
      {cfg.style?.opacity != null && (
        <Row label="Opacity"><Slider value={cfg.style.opacity} onChange={(v) => patchStyle({ opacity: v })} /></Row>
      )}
      {key === "media" && (
        <>
          <Row label="Source">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <span className="min-w-0 flex-1 truncate text-[11px] text-foreground" title={cfg.path ?? cfg.file ?? ""}>
                {cfg.fileType === "camera" ? (cfg.deviceLabel ?? "Camera") : (cfg.fileName ?? (cfg.path || cfg.file ? (cfg.path ?? cfg.file)!.split("/").pop() : "No media"))}
              </span>
              <button
                className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground hover:opacity-90"
                onClick={async () => {
                  const picked = await open({
                    multiple: false,
                    filters: [
                      { name: "Media", extensions: ["mp4", "mov", "webm", "mkv", "avi", "m4v", "png", "jpg", "jpeg", "webp", "gif", "mp3", "m4a", "wav", "flac", "aac"] },
                    ],
                  });
                  if (typeof picked === "string") {
                    const isVideo = /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(picked);
                    const isAudio = /\.(mp3|m4a|wav|flac|aac)$/i.test(picked);
                    patchCfg({
                      path: picked,
                      file: undefined,
                      fileType: isVideo ? "video" : isAudio ? "audio" : "image",
                      playing: isVideo || isAudio ? cfg.playing : false,
                    });
                  }
                }}
              >
                Choose…
              </button>
              {(cfg.path || cfg.file) && (
                <button
                  className="shrink-0 rounded bg-danger/20 px-1.5 py-0.5 text-[10px] font-medium text-danger hover:bg-danger/30"
                  onClick={() => patchCfg({ path: undefined, file: undefined, playing: false, fileType: undefined, deviceId: undefined, deviceLabel: undefined })}
                >
                  Clear
                </button>
              )}
            </div>
          </Row>
          <Row label="Autoplay"><Check value={cfg.autoplay} onChange={(v) => patchCfg({ autoplay: v })} /></Row>
          <Row label="Volume"><Slider value={cfg.volume} onChange={(v) => patchCfg({ volume: v })} /></Row>
          <Row label="Muted"><Check value={cfg.muted} onChange={(v) => patchCfg({ muted: v })} /></Row>
          <Row label="Loop"><Check value={cfg.loop} onChange={(v) => patchCfg({ loop: v })} /></Row>
          <Row label="Opacity"><Slider value={cfg.opacity} onChange={(v) => patchCfg({ opacity: v })} /></Row>
        </>
      )}
      {key === "clock" && (
        <Row label="Seconds">
          <Check value={!!cfg.showSeconds} onChange={(v) => patchCfg({ showSeconds: v })} />
        </Row>
      )}
      {key === "bible" && (
        <BibleElementEditor key={slide.id} cfg={cfg as BibleConfig} patchCfg={patchCfg} patchStyle={patchStyle} slide={slide} presentationId={presentationId} mutate={(fn) => patch("bible", fn)} />
      )}
      {key === "timer" && (
        <>
          <Row label="Mode">
            <select
              value={cfg.mode ?? "countdown"}
              onChange={(e) => patchCfg({ mode: e.target.value as TimerMode })}
              className="w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground"
            >
              <option value="countdown">Countdown</option>
              <option value="countup">Count up</option>
              <option value="break">Break timer</option>
            </select>
          </Row>
          {(cfg.mode ?? "countdown") !== "countup" && (
            <Row label="Duration">
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={600}
                  step={1}
                  value={Math.floor((cfg.duration ?? 0) / 60)}
                  onChange={(e) => {
                    const m = parseInt(e.target.value, 10);
                    if (isNaN(m)) return;
                    const sec = (cfg.duration ?? 0) % 60;
                    patchCfg({ duration: Math.max(0, m) * 60 + sec });
                  }}
                  className="w-full min-w-0 rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <span className="shrink-0 text-[10px] text-muted-foreground">min</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  step={1}
                  value={(cfg.duration ?? 0) % 60}
                  onChange={(e) => {
                    const sec = parseInt(e.target.value, 10);
                    if (isNaN(sec)) return;
                    const m = Math.floor((cfg.duration ?? 0) / 60);
                    patchCfg({ duration: m * 60 + Math.min(59, Math.max(0, sec)) });
                  }}
                  className="w-full min-w-0 rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <span className="shrink-0 text-[10px] text-muted-foreground">sec</span>
              </div>
            </Row>
          )}
        </>
      )}
      {(key === "message" || key === "title") && (
        <Row label="Text">
          <textarea
            value={cfg.text}
            rows={3}
            onChange={(e) => patchCfg({ text: e.target.value })}
            className="w-full resize-y rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </Row>
      )}
    </div>
  );
}

/** Scripture element editor: passage loading (book/chapter/verses + translation)
 *  plus INDEPENDENT font controls for the verse text and the reference line —
 *  they resize separately, per operator request. */
function BibleElementEditor({
  cfg,
  patchCfg,
  patchStyle,
  slide,
  mutate,
  presentationId,
}: {
  cfg: BibleConfig;
  patchCfg: (partial: Record<string, unknown>) => void;
  patchStyle: (partial: Record<string, unknown>) => void;
  slide: Slide;
  mutate: (fn: (sl: Slide) => Partial<Slide>) => void;
  presentationId: string;
}) {
  const bibleSettings = useTimerStore((s) => s.settings.bible);
  const parsed = parseReference(cfg.reference);
  const [book, setBook] = useState(parsed?.book ?? "John");
  const [chapter, setChapter] = useState(String(parsed?.chapter ?? 3));
  const [versesInput, setVersesInput] = useState(parsed?.verses ?? "16");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patchRefStyle = (partial: Record<string, unknown>) =>
    patchCfg({ referenceStyle: { ...cfg.referenceStyle, ...partial } });

  const [navigating, setNavigating] = useState(false);
  const syncLive = useEngineStore((s) => s.syncLiveSlideFromDeck);
  const navigateVerse = async (direction: "next" | "prev") => {
    // Fast path: the verse is already in the loaded passage.
    const local = navigateBiblePatch(slide, direction);
    if (local) {
      mutate((sl) => applyBiblePatch(sl, local));
      // Verse navigation is a presentation-time operation: if this slide is
      // the live output, the audience must see the new verse immediately —
      // no Apply press required.
      syncLive(presentationId, slide.id);
      return;
    }
    // Edge of the passage: extend into the chapter (chapter cache makes this
    // instant after the first fetch).
    setNavigating(true);
    const apiKey = await getBibleApiKey().catch(() => null);
    const patch = await extendBiblePatch(slide, direction, bibleSettings, apiKey || undefined);
    setNavigating(false);
    if (patch) {
      mutate((sl) => applyBiblePatch(sl, patch));
      syncLive(presentationId, slide.id);
    }
  };

  const inputCls =
    "w-full min-w-0 rounded border border-border bg-surface-elevated px-1.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  const load = async () => {
    setError(null);
    const ch = parseInt(chapter, 10);
    if (!book || isNaN(ch)) {
      setError("Pick a book and chapter.");
      return;
    }
    const reference = buildReference({ book, chapter: ch, verses: versesInput.trim() });
    if (!parseReference(reference)) {
      setError("Invalid reference.");
      return;
    }
    setLoading(true);
    const apiKey = await getBibleApiKey().catch(() => null);
    const result = await fetchBiblePassage(reference, cfg.translation, bibleSettings, apiKey || undefined);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (!result.verses.length) {
      setError("No verses found.");
      return;
    }
    patchCfg({
      reference: result.reference,
      verses: result.verses,
      text: result.text,
      currentVerseIndex: 0,
      enabled: true,
      visible: true,
    });
  };

  return (
    <>
      <h3 className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Passage
      </h3>
      <Row label="Book">
        <select value={book} onChange={(e) => setBook(e.target.value)} className={inputCls}>
          {BIBLE_BOOKS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Chap/verses">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <input
            type="number"
            min={1}
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            className={inputCls}
            title="Chapter"
          />
          <input
            value={versesInput}
            onChange={(e) => setVersesInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") load();
            }}
            placeholder="16 or 16-21"
            className={inputCls}
            title="Verses"
          />
        </div>
      </Row>
      <Row label="Translation">
        <select
          value={cfg.translation}
          onChange={(e) => patchCfg({ translation: e.target.value })}
          className={inputCls}
        >
          {bibleSettings.translations.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name || t.abbreviation || t.id}
            </option>
          ))}
        </select>
      </Row>
      <button
        onClick={load}
        disabled={loading}
        className="rounded-lg bg-accent px-2 py-1.5 text-xs font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
      >
        {loading ? "Loading…" : cfg.verses.length ? "Reload passage" : "Load passage"}
      </button>
      {error && <p className="text-[11px] text-danger">{error}</p>}
      {cfg.verses.length > 0 && (
        <>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigateVerse("prev")}
              disabled={navigating}
              className="flex-1 rounded-lg border border-border px-2 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-hover disabled:opacity-50"
            >
              ← Previous
            </button>
            <span className="min-w-0 flex-1 truncate text-center text-[11px] text-muted-foreground">
              verse {cfg.verses[cfg.currentVerseIndex]?.number ?? "—"}
            </span>
            <button
              onClick={() => navigateVerse("next")}
              disabled={navigating}
              className="flex-1 rounded-lg border border-border px-2 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-hover disabled:opacity-50"
            >
              Next →
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {cfg.verses.length} verse{cfg.verses.length === 1 ? "" : "s"} loaded — stepping past the
            edge extends into the chapter.
          </p>
        </>
      )}

      <h3 className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Verse text
      </h3>
      <Row label="Font">
        <select
          value={cfg.style.fontFamily}
          onChange={(e) => patchStyle({ fontFamily: e.target.value })}
          className={inputCls}
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Size">
        <Num value={cfg.style.fontSize} min={4} max={300} step={1} onChange={(v) => patchStyle({ fontSize: v })} />
      </Row>
      <Row label="Color">
        <Color value={cfg.style.color} onChange={(v) => patchStyle({ color: v })} />
      </Row>

      <h3 className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Reference line
      </h3>
      <Row label="Font">
        <select
          value={cfg.referenceStyle.fontFamily}
          onChange={(e) => patchRefStyle({ fontFamily: e.target.value })}
          className={inputCls}
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Size">
        <Num
          value={cfg.referenceStyle.fontSize}
          min={4}
          max={300}
          step={1}
          onChange={(v) => patchRefStyle({ fontSize: v })}
        />
      </Row>
      <Row label="Color">
        <Color value={cfg.referenceStyle.color} onChange={(v) => patchRefStyle({ color: v })} />
      </Row>
    </>
  );
}
