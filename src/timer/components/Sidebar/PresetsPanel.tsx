import { useState } from "react";
import { useAppStore } from "../../store";
import { Button } from "../common/Button";
import { Input } from "../common/Input";
import type { Preset } from "../../types";
import {
  Copy,
  Download,
  Upload,
  Star,
  Trash2,
  Check,
  Search,
} from "lucide-react";

export function PresetsPanel() {
  const {
    presets,
    settings,
    editor,
    addPreset,
    updatePreset,
    deletePreset,
    duplicatePreset,
    setActivePreset,
    setDefaultPreset,
    importPresets,
  } = useAppStore();

  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");

  const filtered = presets
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(presets, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "animotimer-presets.animopreset";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".animopreset,.json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      try {
        const data = JSON.parse(text);
        const list = Array.isArray(data) ? data : [data];
        importPresets(list as Preset[]);
      } catch {
        alert("Invalid preset file");
      }
    };
    input.click();
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">Manage Presets</h3>
        <div className="flex gap-2">
          <Input
            placeholder="New preset name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1"
          />
          <Button
            variant="primary"
            size="sm"
            className="shrink-0"
            onClick={() => {
              if (!newName.trim()) return;
              addPreset(newName.trim());
              setNewName("");
            }}
          >
            Add
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search presets"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1"
          />
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={handleImport} className="flex-1">
            <Upload className="mr-1 h-4 w-4" /> Import
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExport} className="flex-1">
            <Download className="mr-1 h-4 w-4" /> Export
          </Button>
        </div>
      </div>

      <div className="flex max-h-[420px] flex-col gap-1 overflow-y-auto rounded-xl border border-border bg-surface-elevated p-2">
        {filtered.map((preset) => (
          <div
            key={preset.id}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
              editor.activePresetId === preset.id
                ? "bg-accent text-accent-foreground"
                : "hover:bg-muted"
            }`}
          >
            <button
              className="flex flex-1 items-center gap-2 text-left"
              onClick={() => setActivePreset(preset.id)}
            >
              <span className="truncate">{preset.name}</span>
            </button>
            <button
              onClick={() =>
                updatePreset(preset.id, { favorite: !preset.favorite })
              }
              className={preset.favorite ? "text-yellow-400" : "opacity-50 hover:opacity-100"}
              title="Favorite"
            >
              <Star className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDefaultPreset(preset.id)}
              className={settings.defaultPresetId === preset.id ? "text-success" : "opacity-50 hover:opacity-100"}
              title="Set default"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              onClick={() => duplicatePreset(preset.id)}
              className="opacity-60 hover:opacity-100"
              title="Duplicate"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              onClick={() => deletePreset(preset.id)}
              className="text-danger opacity-70 hover:opacity-100"
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
