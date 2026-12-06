import { Input } from "./Input";
import { Slider } from "./Slider";

export interface ShadowConfig {
  enabled: boolean;
  color: string;
  blur: number;
  x: number;
  y: number;
}

interface ShadowControlsProps {
  shadow: ShadowConfig;
  onChange: (shadow: ShadowConfig) => void;
}

export function ShadowControls({ shadow, onChange }: ShadowControlsProps) {
  const update = (patch: Partial<ShadowConfig>) => {
    onChange({ ...shadow, ...patch });
  };

  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={shadow.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
        />
        <span className="text-muted-foreground">Enable shadow</span>
      </label>
      {shadow.enabled && (
        <>
          <Slider
            label="Shadow blur"
            min={0}
            max={80}
            value={shadow.blur}
            onChange={(v) => update({ blur: v })}
          />
          <Input
            label="Shadow color"
            type="color"
            value={shadow.color}
            onChange={(e) => update({ color: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label="Shadow X"
              min={-50}
              max={50}
              value={shadow.x}
              onChange={(v) => update({ x: v })}
            />
            <Slider
              label="Shadow Y"
              min={-50}
              max={50}
              value={shadow.y}
              onChange={(v) => update({ y: v })}
            />
          </div>
        </>
      )}
    </>
  );
}
