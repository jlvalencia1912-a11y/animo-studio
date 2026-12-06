import { useRef, useState } from "react";
import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import { FONT_OPTIONS } from "../../utils/fonts";
import { TextArea } from "../common/TextArea";
import { Input } from "../common/Input";
import { Slider } from "../common/Slider";
import { Select } from "../common/Select";
import { Button } from "../common/Button";
import { ShadowControls } from "../common/ShadowControls";

const alignOptions = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

export function MessagePanel() {
  const { presets, editor, updateMessage } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const message = usePanelDraft(preset.message, updateMessage, true);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const [selectionColor, setSelectionColor] = useState("#facc15");

  const colorSelectedText = () => {
    const textArea = textAreaRef.current;
    if (!textArea) return;
    const { selectionStart, selectionEnd } = textArea;
    if (selectionStart === selectionEnd) return;
    const text = message.draft.text;
    const next = `${text.slice(0, selectionStart)}[color=${selectionColor}]${text.slice(selectionStart, selectionEnd)}[/color]${text.slice(selectionEnd)}`;
    message.update({ text: next });
    requestAnimationFrame(() => {
      textArea.focus();
      textArea.setSelectionRange(selectionStart, selectionEnd + 23);
    });
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Message</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={message.draft.visible}
            onChange={(e) => message.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Show message</span>
        </label>
        <TextArea
          ref={textAreaRef}
          label="Message text"
          value={message.draft.text}
          onChange={(e) => message.update({ text: e.target.value })}
          rows={5}
        />
        <div className="flex items-end gap-2">
          <Input
            label="Selected text color"
            type="color"
            value={selectionColor}
            onChange={(e) => setSelectionColor(e.target.value)}
            className="w-20"
          />
          <Button variant="secondary" size="sm" onClick={colorSelectedText}>
            Color selected text
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Select words in the message, choose a color, then click Color selected text.
        </p>
        <p className="text-xs text-muted-foreground">
          Placeholders:{" "}
          <code className="rounded bg-muted px-1 py-0.5">{"{time}"}</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5">{"{remaining}"}</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5">{"{date}"}</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5">{"{clock}"}</code>,{" "}
          <code className="rounded bg-muted px-1 py-0.5">{"{return}"}</code>
        </p>
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Appearance</h3>
        <Select
          label="Font family"
          value={message.draft.style.fontFamily}
          onChange={(e) =>
            message.update({
              style: { ...message.draft.style, fontFamily: e.target.value },
            })
          }
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={message.draft.style.fontSize}
          onChange={(v) =>
            message.update({ style: { ...message.draft.style, fontSize: v } })
          }
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Color"
            type="color"
            value={message.draft.style.color}
            onChange={(e) =>
              message.update({ style: { ...message.draft.style, color: e.target.value } })
            }
          />
          <Slider
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            value={message.draft.style.opacity}
            onChange={(v) =>
              message.update({ style: { ...message.draft.style, opacity: v } })
            }
          />
        </div>
        <Select
          label="Alignment"
          value={message.draft.style.align}
          onChange={(e) =>
            message.update({
              style: { ...message.draft.style, align: e.target.value as any },
            })
          }
          options={alignOptions}
        />
        <Slider
          label="Line height"
          min={0.8}
          max={3}
          step={0.05}
          value={message.draft.style.lineHeight}
          onChange={(v) =>
            message.update({ style: { ...message.draft.style, lineHeight: v } })
          }
        />
        <ShadowControls
          shadow={message.draft.style.shadow}
          onChange={(shadow) =>
            message.update({ style: { ...message.draft.style, shadow } })
          }
        />
      </div>
    </div>
  );
}
