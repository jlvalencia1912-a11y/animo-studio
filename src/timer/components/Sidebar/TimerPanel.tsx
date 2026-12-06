import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import {
  secondsToTimeInput,
  formatReturnTime,
  calculateDurationFromReturnTime,
} from "../../utils/time";
import { FONT_OPTIONS } from "../../utils/fonts";
import { Button } from "../common/Button";
import { Input } from "../common/Input";
import { Slider } from "../common/Slider";
import { Select } from "../common/Select";
import { ShadowControls } from "../common/ShadowControls";
import { Clock } from "lucide-react";
import type { TimerConfig } from "../../types";

export function TimerPanel() {
  const { presets, editor, updateTimer, updateClock, remainingSeconds } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const timer = usePanelDraft(preset.timer, updateTimer, true);
  const clock = usePanelDraft(preset.clock, updateClock, true);

  const adjustDuration = (seconds: number) => {
    const next = Math.max(0, timer.draft.duration + seconds);
    timer.update({ duration: next, returnTime: formatReturnTime(next) });
  };

  const handleDurationInput = (value: string) => {
    const parts = value.split(":").map((p) => parseInt(p, 10));
    let seconds = 0;
    if (parts.length === 3) seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) seconds = parts[0] * 60 + parts[1];
    else seconds = parts[0] || 0;
    timer.update({ duration: seconds, returnTime: formatReturnTime(seconds) });
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Countdown Timer</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={timer.draft.visible}
            onChange={(e) => timer.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Show countdown timer</span>
        </label>
        <Input
          label="Countdown duration"
          value={secondsToTimeInput(timer.draft.duration)}
          onChange={(e) => handleDurationInput(e.target.value)}
        />
        <div className="grid grid-cols-4 gap-2">
          {[30, 60, 300, 600].map((sec) => (
            <Button
              key={sec}
              variant="secondary"
              size="sm"
              onClick={() => adjustDuration(sec)}
              className="text-xs"
            >
              +{sec / 60 || sec}s
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[-30, -60, -300, -600].map((sec) => (
            <Button
              key={sec}
              variant="ghost"
              size="sm"
              onClick={() => adjustDuration(sec)}
              className="text-xs"
            >
              {sec / 60 || sec}s
            </Button>
          ))}
        </div>
        <Input
          label="Return time"
          value={timer.draft.returnTime || formatReturnTime(timer.draft.duration)}
          onChange={(e) => {
            const value = e.target.value;
            const duration = calculateDurationFromReturnTime(value);
            timer.update({ returnTime: value, duration });
          }}
        />
        <div className="text-xs text-muted-foreground">
          Remaining live:{" "}
          <span className="font-mono text-foreground">{secondsToTimeInput(remainingSeconds)}</span>
        </div>
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Timer Appearance</h3>
        <Select
          label="Font family"
          value={timer.draft.style.fontFamily}
          onChange={(e) =>
            timer.update({
              style: { ...timer.draft.style, fontFamily: e.target.value },
            })
          }
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={timer.draft.style.fontSize}
          onChange={(v) =>
            timer.update({ style: { ...timer.draft.style, fontSize: v } })
          }
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Color"
            type="color"
            value={timer.draft.style.color}
            onChange={(e) =>
              timer.update({ style: { ...timer.draft.style, color: e.target.value } })
            }
          />
          <Slider
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            value={timer.draft.style.opacity}
            onChange={(v) =>
              timer.update({ style: { ...timer.draft.style, opacity: v } })
            }
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={timer.draft.style.shadow.enabled}
            onChange={(e) =>
              timer.update({
                style: {
                  ...timer.draft.style,
                  shadow: { ...timer.draft.style.shadow, enabled: e.target.checked },
                },
              })
            }
          />
          <span className="text-muted-foreground">Enable shadow</span>
        </label>
        {timer.draft.style.shadow.enabled && (
          <>
            <Slider
              label="Shadow blur"
              min={0}
              max={80}
              value={timer.draft.style.shadow.blur}
              onChange={(v) =>
                timer.update({
                  style: {
                    ...timer.draft.style,
                    shadow: { ...timer.draft.style.shadow, blur: v },
                  },
                })
              }
            />
            <div className="grid grid-cols-2 gap-3">
              <Slider
                label="X"
                min={-50}
                max={50}
                value={timer.draft.style.shadow.x}
                onChange={(v) =>
                  timer.update({
                    style: {
                      ...timer.draft.style,
                      shadow: { ...timer.draft.style.shadow, x: v },
                    },
                  })
                }
              />
              <Slider
                label="Y"
                min={-50}
                max={50}
                value={timer.draft.style.shadow.y}
                onChange={(v) =>
                  timer.update({
                    style: {
                      ...timer.draft.style,
                      shadow: { ...timer.draft.style.shadow, y: v },
                    },
                  })
                }
              />
            </div>
          </>
        )}
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Timer Animation</h3>
        <Select
          label="Finish animation"
          value={timer.draft.finishAnimation}
          onChange={(e) =>
            timer.update({
              finishAnimation: e.target.value as TimerConfig["finishAnimation"],
            })
          }
          options={[
            { value: "pulse", label: "Pulse" },
            { value: "flash", label: "Flash" },
            { value: "shake", label: "Shake" },
            { value: "bounce", label: "Bounce" },
            { value: "none", label: "None" },
          ]}
        />
        <Select
          label="Countdown animation"
          value={timer.draft.countdownAnimation}
          onChange={(e) =>
            timer.update({
              countdownAnimation: e.target.value as TimerConfig["countdownAnimation"],
            })
          }
          options={[
            { value: "none", label: "None" },
            { value: "tick", label: "Tick" },
            { value: "pulse", label: "Pulse" },
            { value: "color", label: "Color" },
          ]}
        />
        <Slider
          label="Countdown threshold (seconds)"
          min={1}
          max={60}
          step={1}
          value={timer.draft.countdownAnimationThreshold}
          onChange={(v) => timer.update({ countdownAnimationThreshold: v })}
        />
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            <Clock className="mr-1 inline h-4 w-4" /> Clock
          </h3>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={clock.draft.enabled}
              onChange={(e) => clock.update({ enabled: e.target.checked })}
            />
            Enabled
          </label>
        </div>

        {clock.draft.enabled && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Format"
                value={clock.draft.format}
                onChange={(e) =>
                  clock.update({ format: e.target.value as "12h" | "24h" })
                }
                options={[
                  { value: "12h", label: "12-hour" },
                  { value: "24h", label: "24-hour" },
                ]}
              />
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-muted-foreground font-medium">Show seconds</span>
                <input
                  type="checkbox"
                  checked={clock.draft.showSeconds}
                  onChange={(e) => clock.update({ showSeconds: e.target.checked })}
                  className="h-5 w-5"
                />
              </label>
            </div>
            <Select
              label="Font family"
              value={clock.draft.style.fontFamily}
              onChange={(e) =>
                clock.update({
                  style: { ...clock.draft.style, fontFamily: e.target.value },
                })
              }
              options={FONT_OPTIONS}
            />
            <Slider
              label="Font size"
              min={5}
              max={300}
              value={clock.draft.style.fontSize}
              onChange={(v) =>
                clock.update({ style: { ...clock.draft.style, fontSize: v } })
              }
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Color"
                type="color"
                value={clock.draft.style.color}
                onChange={(e) =>
                  clock.update({ style: { ...clock.draft.style, color: e.target.value } })
                }
              />
              <Slider
                label="Opacity"
                min={0}
                max={1}
                step={0.01}
                value={clock.draft.style.opacity}
                onChange={(v) =>
                  clock.update({ style: { ...clock.draft.style, opacity: v } })
                }
              />
            </div>
            <ShadowControls
              shadow={clock.draft.style.shadow}
              onChange={(shadow) =>
                clock.update({ style: { ...clock.draft.style, shadow } })
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
