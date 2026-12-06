import { useEffect, useState } from "react";
import { exists } from "@tauri-apps/plugin-fs";
import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import { Button } from "../common/Button";
import { Slider } from "../common/Slider";
import { pickMediaFile } from "../../utils/files";
import { formatTime } from "../../types";
import { Play, Pause } from "lucide-react";

export function MediaPanel() {
  const { presets, editor, updateMedia, publish } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  const [missingDismissed, setMissingDismissed] = useState(false);
  const [fileMissing, setFileMissing] = useState(false);

  const mediaPath = preset?.media.path;
  const presetId = preset?.id;

  useEffect(() => {
    setMissingDismissed(false);
    if (!mediaPath) {
      setFileMissing(false);
      return;
    }
    let cancelled = false;
    exists(mediaPath)
      .then((ok) => {
        if (!cancelled) setFileMissing(!ok);
      })
      .catch(() => {
        if (!cancelled) setFileMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaPath, presetId]);

  if (!preset) return null;

  const media = usePanelDraft(preset.media, updateMedia, true);

  const selectMedia = async () => {
    const file = await pickMediaFile();
    if (file) {
      media.update({
        file: undefined,
        path: file.path,
        fileType: file.type,
        startTime: 0,
        duration: 0,
        playing: false,
      });
    }
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Media Panel</h3>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={media.draft.enabled}
              onChange={(e) => media.update({ enabled: e.target.checked })}
            />
            Enabled
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={media.draft.visible}
            onChange={(e) => media.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Visible on presentation</span>
        </label>

        {media.draft.enabled && (
          <>
            {media.draft.path && fileMissing && !missingDismissed && (
              <div className="rounded-lg border border-yellow-500/50 bg-yellow-500/10 p-3 text-xs text-foreground">
                <p className="mb-2 font-medium">Video file not found:</p>
                <p className="mb-2 break-all text-muted-foreground">{media.draft.path}</p>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={selectMedia}>
                    Locate file
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      media.update({
                        enabled: false,
                        file: undefined,
                        path: undefined,
                        fileType: undefined,
                        playing: false,
                      })
                    }
                  >
                    Remove video
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setMissingDismissed(true)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={selectMedia}>
              Choose media…
            </Button>
            <input
              type="file"
              accept="image/*,video/*"
              className="text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-xs file:text-accent-foreground hover:file:bg-accent/90"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  media.update({
                    file: reader.result as string,
                    fileType: file.type.startsWith("video/") ? "video" : "image",
                    startTime: 0,
                    duration: 0,
                    playing: false,
                  });
                };
                reader.readAsDataURL(file);
              }}
            />
            {media.draft.fileType === "video" && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    media.update({ playing: !media.draft.playing });
                    publish();
                  }}
                >
                  {media.draft.playing ? (
                    <Pause className="mr-1 h-4 w-4" />
                  ) : (
                    <Play className="mr-1 h-4 w-4" />
                  )}
                  {media.draft.playing ? "Pause" : "Play"}
                </Button>
                <Slider
                  label={`Start time ${formatTime(media.draft.startTime)} / ${formatTime(media.draft.duration || 0)}`}
                  min={0}
                  max={Math.max(1, media.draft.duration || 1)}
                  step={1}
                  value={media.draft.startTime}
                  onChange={(v) => media.update({ startTime: v })}
                />
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={media.draft.autoplay}
                  onChange={(e) => media.update({ autoplay: e.target.checked })}
                />
                Autoplay
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={media.draft.loop}
                  onChange={(e) => media.update({ loop: e.target.checked })}
                />
                Loop
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={media.draft.muted}
                  onChange={(e) => media.update({ muted: e.target.checked })}
                />
                Muted
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={media.draft.lockedAspect}
                  onChange={(e) => media.update({ lockedAspect: e.target.checked })}
                />
                Lock aspect
              </label>
            </div>
            <Slider
              label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={media.draft.volume}
              onChange={(v) => media.update({ volume: v })}
            />
            <Slider
              label="Opacity"
              min={0}
              max={1}
              step={0.01}
              value={media.draft.opacity}
              onChange={(v) => media.update({ opacity: v })}
            />
            <Slider
              label="Corner radius"
              min={0}
              max={100}
              value={media.draft.borderRadius}
              onChange={(v) => media.update({ borderRadius: v })}
            />

            <div className="border-t border-border pt-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-foreground">Edge feather</h4>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={media.draft.feather.enabled}
                    onChange={(e) =>
                      media.update({ feather: { ...media.draft.feather, enabled: e.target.checked } })
                    }
                  />
                  On
                </label>
              </div>
              {media.draft.feather.enabled && (
                <div className="mt-3 flex flex-col gap-3">
                  <Slider
                    label={media.draft.feather.lock ? "All edges" : "Master"}
                    min={0}
                    max={100}
                    value={media.draft.feather.all}
                    onChange={(v) =>
                      media.update({
                        feather: {
                          ...media.draft.feather,
                          all: v,
                          top: v,
                          bottom: v,
                          left: v,
                          right: v,
                        },
                      })
                    }
                  />
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={media.draft.feather.lock}
                      onChange={(e) =>
                        media.update({
                          feather: { ...media.draft.feather, lock: e.target.checked },
                        })
                      }
                    />
                    Lock all edges
                  </label>
                  {!media.draft.feather.lock && (
                    <div className="grid grid-cols-2 gap-3">
                      <Slider
                        label="Top"
                        min={0}
                        max={100}
                        value={media.draft.feather.top}
                        onChange={(v) =>
                          media.update({
                            feather: { ...media.draft.feather, top: v },
                          })
                        }
                      />
                      <Slider
                        label="Bottom"
                        min={0}
                        max={100}
                        value={media.draft.feather.bottom}
                        onChange={(v) =>
                          media.update({
                            feather: { ...media.draft.feather, bottom: v },
                          })
                        }
                      />
                      <Slider
                        label="Left"
                        min={0}
                        max={100}
                        value={media.draft.feather.left}
                        onChange={(v) =>
                          media.update({
                            feather: { ...media.draft.feather, left: v },
                          })
                        }
                      />
                      <Slider
                        label="Right"
                        min={0}
                        max={100}
                        value={media.draft.feather.right}
                        onChange={(v) =>
                          media.update({
                            feather: { ...media.draft.feather, right: v },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                media.update({
                  enabled: false,
                  file: undefined,
                  path: undefined,
                  fileType: undefined,
                  playing: false,
                })
              }
            >
              Remove media
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
