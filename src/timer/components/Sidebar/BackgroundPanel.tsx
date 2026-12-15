import { useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Search, Star, Check } from "lucide-react";
import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import {
  BACKGROUND_CATEGORIES,
  PRESET_BACKGROUNDS,
  type BackgroundCategory,
  type PresetBackground,
} from "../../config/backgrounds";
import { Slider } from "../common/Slider";
import { Select } from "../common/Select";
import { Input } from "../common/Input";
import { pickMediaFile } from "../../utils/files";
import { Button } from "../common/Button";
import type { BackgroundConfig } from "../../types";
import { presentationFromPreset } from "../../../engine/migrate";
import { useEngineStore } from "../../../engine/store";
import { useAppStore as usePlayerStore } from "../../../store";

const originalBackgrounds = [
  { value: "aurora:aurora-1", label: "Aurora Blue" },
  { value: "aurora:aurora-2", label: "Aurora Green" },
  { value: "gradient:gradient-1", label: "Midnight" },
  { value: "gradient:gradient-2", label: "Royal" },
  { value: "gradient:gradient-3", label: "Forest" },
  { value: "gradient:gradient-4", label: "Autumn" },
  { value: "waves:waves-1", label: "Ocean Waves" },
  { value: "waves:waves-2", label: "Purple Waves" },
  { value: "solid:#0f172a", label: "Dark Slate" },
  { value: "solid:#1e1b4b", label: "Deep Indigo" },
  { value: "solid:#064e3b", label: "Deep Green" },
  { value: "solid:#7c2d12", label: "Burnt Orange" },
  { value: "solid:#881337", label: "Maroon" },
  { value: "solid:#000000", label: "Black" },
  { value: "solid:#ffffff", label: "White" },
];

export function BackgroundPanel() {
  const {
    presets,
    editor,
    settings,
    updateBackground,
    setDefaultBackground,
    toggleBackgroundFavorite,
    recordRecentBackground,
    applyBackgroundToAllPresets,
    undoBackground,
    redoBackground,
    backgroundUndoStack,
    backgroundRedoStack,
  } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const background = usePanelDraft(preset.background, updateBackground, true);
  const [search, setSearch] = useState("");
  const addPresentation = useEngineStore((s) => s.addPresentation);
  const setActivePresentation = useEngineStore((s) => s.setActivePresentation);
  const setModule = usePlayerStore((s) => s.setModule);
  const [sendName, setSendName] = useState("");
  const [category, setCategory] = useState<BackgroundCategory>("All");
  const favorites = settings.backgroundFavorites ?? [];
  const recents = settings.recentBackgroundIds ?? [];

  const visibleBackgrounds = useMemo(() => {
    const query = search.trim().toLowerCase();
    return PRESET_BACKGROUNDS.filter((item) => {
      const categoryMatches =
        category === "All" ||
        (category === "Favorites" && favorites.includes(item.id)) ||
        (category === "Recent" && recents.includes(item.id)) ||
        item.category === category;
      return categoryMatches && (!query || item.name.toLowerCase().includes(query));
    }).sort((a, b) => {
      if (category === "Recent") return recents.indexOf(a.id) - recents.indexOf(b.id);
      return a.sortOrder - b.sortOrder;
    });
  }, [category, favorites, recents, search]);

  const applyPresetBackground = (item: PresetBackground) => {
    background.update({
      type: "image",
      value: item.image,
      presetId: item.id,
      brightness: 1,
      blur: 0,
      opacity: 1,
      visible: true,
    });
    recordRecentBackground(item.id);
  };

  const handleFile = (dataUrl: string, type: "image" | "video") => {
    background.update({ type, value: dataUrl, presetId: undefined });
  };

  const applyToEveryPreset = () => {
    const current: BackgroundConfig = { ...background.draft };
    applyBackgroundToAllPresets(current);
    if (current.presetId) recordRecentBackground(current.presetId);
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl border border-border bg-surface-elevated p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Preset Backgrounds</h3>
            <p className="mt-1 text-xs text-muted-foreground">Built-in backgrounds available offline.</p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={background.draft.visible}
              onChange={(e) => background.update({ visible: e.target.checked })}
            />
            Show
          </label>
        </div>

        <div className="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search backgrounds"
            className="h-9 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {BACKGROUND_CATEGORIES.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                category === item
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {visibleBackgrounds.map((item) => {
            const selected = background.draft.presetId === item.id;
            const favorite = favorites.includes(item.id);
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => applyPresetBackground(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    applyPresetBackground(item);
                  }
                }}
                className={`group relative cursor-pointer overflow-hidden rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:shadow-lg ${
                  selected ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-accent/50"
                }`}
                title={`Apply ${item.name}`}
              >
                <img
                  src={item.thumbnail}
                  alt=""
                  loading="lazy"
                  className="aspect-video w-full object-cover"
                />
                <div className="flex items-center justify-between gap-1 bg-surface px-2 py-1.5">
                  <span className="truncate text-xs font-medium text-foreground">{item.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                </div>
                <button
                  type="button"
                  aria-label={`${favorite ? "Remove" : "Add"} ${item.name} ${favorite ? "from" : "to"} favorites`}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleBackgroundFavorite(item.id);
                  }}
                  className={`absolute right-1.5 top-1.5 rounded-full p-1.5 backdrop-blur transition-colors ${
                    favorite ? "bg-yellow-400 text-black" : "bg-black/35 text-white opacity-0 group-hover:opacity-100"
                  }`}
                >
                  <Star className="h-3.5 w-3.5" fill={favorite ? "currentColor" : "none"} />
                </button>
              </div>
            );
          })}
        </div>
        {visibleBackgrounds.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">No backgrounds match this filter.</p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!background.draft.presetId}
            onClick={() => setDefaultBackground(background.draft.presetId)}
          >
            Set as default
          </Button>
          <Button variant="secondary" size="sm" onClick={applyToEveryPreset}>
            Apply to all presets
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={backgroundUndoStack.length === 0}
            onClick={undoBackground}
          >
            Undo background
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={backgroundRedoStack.length === 0}
            onClick={redoBackground}
          >
            Redo background
          </Button>
        </div>
        {settings.defaultBackgroundId && (
          <p className="mt-2 text-xs text-muted-foreground">New presets use your selected default background.</p>
        )}
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Original Backgrounds</h3>
        <p className="text-xs text-muted-foreground">Your original gradients, auroras, waves, and solid colors.</p>
        <Select
          label="Choose original background"
          value={background.draft.presetId ? "" : `${background.draft.type}:${background.draft.value}`}
          onChange={(event) => {
            const [type, ...valueParts] = event.target.value.split(":");
            if (!type || valueParts.length === 0) return;
            background.update({ type: type as BackgroundConfig["type"], value: valueParts.join(":"), presetId: undefined });
          }}
          options={[
            { value: "", label: background.draft.presetId ? "Preset background selected" : "Choose a background" },
            ...originalBackgrounds,
          ]}
        />
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Background Adjustments</h3>
        <Slider
          label="Brightness"
          min={0}
          max={2}
          step={0.05}
          value={background.draft.brightness}
          onChange={(v) => background.update({ brightness: v })}
        />
        <Slider
          label="Blur"
          min={0}
          max={40}
          value={background.draft.blur}
          onChange={(v) => background.update({ blur: v })}
        />
        <Slider
          label="Opacity"
          min={0}
          max={1}
          step={0.01}
          value={background.draft.opacity}
          onChange={(v) => background.update({ opacity: v })}
        />
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Custom Background</h3>
        <p className="text-xs text-muted-foreground">Choose your own image or video background.</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            const file = await pickMediaFile();
            if (file) handleFile(convertFileSrc(file.path), file.type);
          }}
        >
          Choose file…
        </Button>
        <Input
          type="file"
          accept="image/*,video/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              handleFile(reader.result as string, file.type.startsWith("video/") ? "video" : "image");
            };
            reader.readAsDataURL(file);
          }}
        />
      </div>

      <div className="rounded-xl border border-border bg-surface-elevated p-4">
        <h3 className="text-sm font-semibold text-foreground">Send to Present</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Turn this canvas — background, timer, title, objects, exactly as
          designed here — into a new presentation in the Present module.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Input
            label="Presentation name"
            value={sendName}
            onChange={(e) => setSendName(e.target.value)}
            placeholder={preset.name || "e.g. Sabbath countdown"}
          />
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const name = sendName.trim() || preset.name || "Untitled Presentation";
              const presentation = presentationFromPreset({ ...preset, name });
              const id = addPresentation(presentation);
              setActivePresentation(id);
              setModule("present");
            }}
          >
            Create presentation
          </Button>
        </div>
      </div>
    </div>
  );
}
