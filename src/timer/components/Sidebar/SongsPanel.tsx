import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import { FONT_OPTIONS } from "../../utils/fonts";
import {
  NEW_SONG_SONG_COUNT,
  NEW_SONG_APPENDIX_COUNT,
  isValidNewSongNumber,
  formatSongNumber,
} from "../../utils/songs";
import { Input } from "../common/Input";
import { Select } from "../common/Select";
import { Slider } from "../common/Slider";

export function SongsPanel() {
  const { presets, editor, updateSong } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const song = usePanelDraft(preset.song, updateSong, true);

  const max = song.draft.isAppendix ? NEW_SONG_APPENDIX_COUNT : NEW_SONG_SONG_COUNT;
  const valid = isValidNewSongNumber(song.draft.number, song.draft.isAppendix);

  const updateStyle = (patch: Partial<typeof song.draft.style>) =>
    song.update({ style: { ...song.draft.style, ...patch } });

  const handleNumberChange = (value: string) => {
    const num = parseInt(value, 10);
    song.update({ number: isNaN(num) ? 0 : Math.max(0, num) });
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">New Song</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={song.draft.visible}
            onChange={(e) => song.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Show on presentation</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={song.draft.showBackground}
            onChange={(e) => song.update({ showBackground: e.target.checked })}
          />
          <span className="text-muted-foreground">Show background shape</span>
        </label>
        <Select
          label="Section"
          value={song.draft.isAppendix ? "appendix" : "songs"}
          onChange={(e) =>
            song.update({
              isAppendix: e.target.value === "appendix",
              number: 1,
            })
          }
          options={[
            { value: "songs", label: `Songs (1–${NEW_SONG_SONG_COUNT})` },
            { value: "appendix", label: `Appx (1–${NEW_SONG_APPENDIX_COUNT})` },
          ]}
        />
        <Input
          label="Number"
          type="number"
          min={1}
          max={max}
          value={song.draft.number || ""}
          onChange={(e) => handleNumberChange(e.target.value)}
          error={!valid && song.draft.number > 0 ? `Must be 1–${max}` : undefined}
        />
        <div className="rounded-lg border border-border bg-surface p-3 text-center text-foreground">
          {valid ? formatSongNumber(song.draft.number, song.draft.isAppendix) : "—"}
        </div>
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Appearance</h3>
        <Select
          label="Shape"
          value={song.draft.style.shape}
          onChange={(e) => updateStyle({ shape: e.target.value as typeof song.draft.style.shape })}
          options={[
            { value: "rectangle", label: "Rectangle" },
            { value: "rounded", label: "Rounded" },
            { value: "pill", label: "Pill" },
            { value: "circle", label: "Circle" },
            { value: "ring", label: "Ring" },
          ]}
        />
        <Select
          label="Font family"
          value={song.draft.style.fontFamily}
          onChange={(e) => updateStyle({ fontFamily: e.target.value })}
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={song.draft.style.fontSize}
          onChange={(v) => updateStyle({ fontSize: v })}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={song.draft.style.bold}
            onChange={(e) => updateStyle({ bold: e.target.checked })}
          />
          <span className="text-muted-foreground">Bold text</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Color"
            type="color"
            value={song.draft.style.color}
            onChange={(e) => updateStyle({ color: e.target.value })}
          />
          <Slider
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            value={song.draft.style.opacity}
            onChange={(v) => updateStyle({ opacity: v })}
          />
        </div>

        {song.draft.showBackground && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Background"
                type="color"
                value={song.draft.style.backgroundColor}
                onChange={(e) => updateStyle({ backgroundColor: e.target.value })}
              />
              <Slider
                label="Background opacity"
                min={0}
                max={1}
                step={0.01}
                value={song.draft.style.backgroundOpacity}
                onChange={(v) => updateStyle({ backgroundOpacity: v })}
              />
            </div>
            <Input
              label="Border color"
              type="color"
              value={song.draft.style.borderColor}
              onChange={(e) => updateStyle({ borderColor: e.target.value })}
            />
            <Slider
              label="Border width"
              min={0}
              max={20}
              value={song.draft.style.borderWidth}
              onChange={(v) => updateStyle({ borderWidth: v })}
            />
            {song.draft.style.shape === "rectangle" && (
              <Slider
                label="Corner radius"
                min={0}
                max={100}
                value={song.draft.style.borderRadius}
                onChange={(v) => updateStyle({ borderRadius: v })}
              />
            )}
          </>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={song.draft.style.shadow.enabled}
            onChange={(e) =>
              updateStyle({ shadow: { ...song.draft.style.shadow, enabled: e.target.checked } })
            }
          />
          <span className="text-muted-foreground">Enable shadow</span>
        </label>
        {song.draft.style.shadow.enabled && (
          <>
            <Slider
              label="Shadow blur"
              min={0}
              max={80}
              value={song.draft.style.shadow.blur}
              onChange={(v) => updateStyle({ shadow: { ...song.draft.style.shadow, blur: v } })}
            />
            <Input
              label="Shadow color"
              type="color"
              value={song.draft.style.shadow.color}
              onChange={(e) => updateStyle({ shadow: { ...song.draft.style.shadow, color: e.target.value } })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Slider
                label="Shadow X"
                min={-50}
                max={50}
                value={song.draft.style.shadow.x}
                onChange={(v) => updateStyle({ shadow: { ...song.draft.style.shadow, x: v } })}
              />
              <Slider
                label="Shadow Y"
                min={-50}
                max={50}
                value={song.draft.style.shadow.y}
                onChange={(v) => updateStyle({ shadow: { ...song.draft.style.shadow, y: v } })}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
