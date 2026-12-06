import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import { FONT_OPTIONS } from "../../utils/fonts";
import { TextArea } from "../common/TextArea";
import { Input } from "../common/Input";
import { Slider } from "../common/Slider";
import { Select } from "../common/Select";
import { ShadowControls } from "../common/ShadowControls";

const alignOptions = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

const effectOptions = [
  { value: "none", label: "None" },
  { value: "shimmer", label: "Gold shimmer" },
  { value: "fly-left", label: "Fly in from left" },
  { value: "fly-right", label: "Fly in from right" },
  { value: "fly-top", label: "Fly in from top" },
  { value: "fly-bottom", label: "Fly in from bottom" },
  { value: "zoom", label: "Zoom in" },
  { value: "bounce", label: "Bounce in" },
];

export function TitlePanel() {
  const { presets, editor, updateTitle } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const title = usePanelDraft(preset.title, updateTitle, true);

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Title</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={title.draft.visible}
            onChange={(e) => title.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Show title</span>
        </label>
        <TextArea
          label="Title text"
          value={title.draft.text}
          onChange={(e) => title.update({ text: e.target.value })}
          rows={3}
        />
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Appearance</h3>
        <Select
          label="Font family"
          value={title.draft.style.fontFamily}
          onChange={(e) =>
            title.update({
              style: { ...title.draft.style, fontFamily: e.target.value },
            })
          }
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={title.draft.style.fontSize}
          onChange={(v) =>
            title.update({ style: { ...title.draft.style, fontSize: v } })
          }
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Gold color"
            type="color"
            value={title.draft.style.color}
            onChange={(e) =>
              title.update({
                style: { ...title.draft.style, color: e.target.value },
              })
            }
          />
          <Input
            label="Highlight"
            type="color"
            value={title.draft.style.highlight}
            onChange={(e) =>
              title.update({
                style: { ...title.draft.style, highlight: e.target.value },
              })
            }
          />
        </div>
        <Slider
          label="Opacity"
          min={0}
          max={1}
          step={0.01}
          value={title.draft.style.opacity}
          onChange={(v) =>
            title.update({ style: { ...title.draft.style, opacity: v } })
          }
        />
        <Select
          label="Alignment"
          value={title.draft.style.align}
          onChange={(e) =>
            title.update({
              style: { ...title.draft.style, align: e.target.value as any },
            })
          }
          options={alignOptions}
        />
        <Slider
          label="Line height"
          min={0.8}
          max={3}
          step={0.05}
          value={title.draft.style.lineHeight}
          onChange={(v) =>
            title.update({ style: { ...title.draft.style, lineHeight: v } })
          }
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={title.draft.style.bold}
            onChange={(e) =>
              title.update({
                style: { ...title.draft.style, bold: e.target.checked },
              })
            }
          />
          <span className="text-muted-foreground">Bold</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={title.draft.style.italic}
            onChange={(e) =>
              title.update({
                style: { ...title.draft.style, italic: e.target.checked },
              })
            }
          />
          <span className="text-muted-foreground">Italic</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={title.draft.style.bevel}
            onChange={(e) =>
              title.update({
                style: { ...title.draft.style, bevel: e.target.checked },
              })
            }
          />
          <span className="text-muted-foreground">3D gold</span>
        </label>
        <ShadowControls
          shadow={title.draft.style.shadow}
          onChange={(shadow) =>
            title.update({ style: { ...title.draft.style, shadow } })
          }
        />
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Effect</h3>
        <Select
          label="Intro effect"
          value={title.draft.style.effect}
          onChange={(e) =>
            title.update({
              style: { ...title.draft.style, effect: e.target.value as any },
            })
          }
          options={effectOptions}
        />
        <Slider
          label="Duration"
          min={0.2}
          max={3}
          step={0.1}
          value={title.draft.style.effectDuration}
          onChange={(v) =>
            title.update({
              style: { ...title.draft.style, effectDuration: v },
            })
          }
        />
        {title.draft.style.effect === "shimmer" && (
          <Slider
            label="Shimmer speed"
            min={0.5}
            max={10}
            step={0.1}
            value={title.draft.style.animationSpeed}
            onChange={(v) =>
              title.update({
                style: { ...title.draft.style, animationSpeed: v },
              })
            }
          />
        )}
      </div>
    </div>
  );
}
