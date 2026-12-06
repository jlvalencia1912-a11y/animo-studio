import { useAppStore } from "../../store";
import type { CanvasObject } from "../../types";

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-muted">
      <span className="text-sm text-foreground">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5"
      />
    </label>
  );
}

export function LivePanel() {
  const {
    presets,
    editor,
    updateTimer,
    updateMessage,
    updateBackground,
    updateMedia,
    updateClock,
    updateBible,
    updateSong,
    updateObject,
  } = useAppStore();

  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const logos = preset.objects.filter((o) => !("value" in o)) as CanvasObject[];
  const qrs = preset.objects.filter((o) => "value" in o) as CanvasObject[];

  const setGroupVisible = (objects: CanvasObject[], visible: boolean) => {
    for (const obj of objects) {
      updateObject(obj.id, { visible });
    }
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Live Visibility</h3>
        <p className="text-xs text-muted-foreground">
          These toggles update the edit preview immediately. Click Apply in the toolbar to send changes to the presentation window.
        </p>
        <ToggleRow
          label="Countdown timer"
          checked={preset.timer.visible}
          onChange={(v) => updateTimer({ visible: v })}
        />
        <ToggleRow
          label="Message"
          checked={preset.message.visible}
          onChange={(v) => updateMessage({ visible: v })}
        />
        <ToggleRow
          label="Clock"
          checked={preset.clock.visible}
          onChange={(v) => updateClock({ visible: v })}
        />
        <ToggleRow
          label="Background"
          checked={preset.background.visible}
          onChange={(v) => updateBackground({ visible: v })}
        />
        <ToggleRow
          label="Media panel"
          checked={preset.media.visible}
          onChange={(v) => updateMedia({ visible: v })}
        />
        <ToggleRow
          label="Bible verses"
          checked={preset.bible.visible}
          onChange={(v) => updateBible({ visible: v })}
        />
        <ToggleRow
          label="New Song display"
          checked={preset.song.visible}
          onChange={(v) => updateSong({ visible: v })}
        />
        {logos.length > 0 && (
          <ToggleRow
            label={`Logos (${logos.length})`}
            checked={logos.every((o) => o.visible)}
            onChange={(v) => setGroupVisible(logos, v)}
          />
        )}
        {qrs.length > 0 && (
          <ToggleRow
            label={`QR codes (${qrs.length})`}
            checked={qrs.every((o) => o.visible)}
            onChange={(v) => setGroupVisible(qrs, v)}
          />
        )}
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Presentation Workflow</h3>
        <p className="text-xs text-muted-foreground">
          Use the Apply button in the toolbar to publish all edits to the presentation window. Edits in the sidebar and canvas are previewed immediately in the edit window.
        </p>
      </div>
    </div>
  );
}
