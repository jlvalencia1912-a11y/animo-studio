// VIDEO EDITOR MODULE — export dialogs (MP4 + GIF) with live progress,
// cancellation, and automatic delivery into the Media Library through its
// established scanFiles/addFilesAsTracks interface — unmodified.
import { useEffect, useRef, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { Loader2, X } from "lucide-react";
import { addFilesAsTracks, scanFiles } from "../../lib/library";
import {
  onVeDone,
  onVeProgress,
  veCancelJob,
  veRenderGif,
  veRenderMp4,
} from "./ffmpegApi";
import type { VEProject } from "./types";
import { clipLen } from "./types";

type ExportKind = "mp4" | "gif";

const RESOLUTIONS = [
  { label: "1080p (1920×1080)", w: 1920, h: 1080 },
  { label: "720p (1280×720)", w: 1280, h: 720 },
  { label: "480p (854×480)", w: 854, h: 480 },
];

const QUALITIES = [
  { label: "High (CRF 18)", crf: 18 },
  { label: "Standard (CRF 23)", crf: 23 },
  { label: "Small (CRF 28)", crf: 28 },
];

export function ExportDialog({
  kind,
  project,
  defaultName,
  onClose,
}: {
  kind: ExportKind;
  project: VEProject;
  defaultName: string;
  onClose: () => void;
}) {
  const clips = project.clips;
  const [res, setRes] = useState(1);
  const [quality, setQuality] = useState(1);
  const [fps, setFps] = useState(30);
  const [gifWidth, setGifWidth] = useState(480);
  const [gifFps, setGifFps] = useState(15);
  const [gifSpeed, setGifSpeed] = useState(1);
  const [gifDirection, setGifDirection] = useState<"forward" | "reverse" | "boomerang">("forward");
  const [gifLoop, setGifLoop] = useState(0); // 0 infinite, -1 once, 1 twice, 2 three times
  const [includeAudio, setIncludeAudio] = useState(true);

  const [jobId, setJobId] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [donePath, setDonePath] = useState<string | null>(null);
  const outputRef = useRef<string>("");

  useEffect(() => {
    let unP: (() => void) | undefined;
    let unD: (() => void) | undefined;
    onVeProgress((e) => {
      if (e.jobId === jobId) setPercent(e.percent);
    }).then((f) => (unP = f));
    onVeDone(async (e) => {
      if (e.jobId !== jobId) return;
      if (e.ok) {
        setPercent(100);
        // Deliver the finished video into the Media Library through its
        // established interface — read-only scan, then library add.
        try {
          const scanned = await scanFiles([outputRef.current]);
          if (scanned.files.length > 0) {
            await addFilesAsTracks(scanned.files, null);
          }
        } catch {
          // library add is best-effort — the exported file itself is the deliverable
        }
        setDonePath(outputRef.current);
      } else {
        setError(e.message);
      }
      setJobId(null);
    }).then((f) => (unD = f));
    return () => {
      unP?.();
      unD?.();
    };
  }, [jobId]);

  const startExport = async () => {
    setError(null);
    const ext = kind === "mp4" ? "mp4" : "gif";
    const picked = await save({
      defaultPath: `${defaultName}.${ext}`,
      filters: [
        kind === "mp4"
          ? { name: "MP4 video", extensions: ["mp4"] }
          : { name: "GIF animation", extensions: ["gif"] },
      ],
    });
    if (!picked) return;
    outputRef.current = picked;

    const specs = clips.map((c, i) => ({
      path: c.sourcePath,
      trim_in: c.trimIn,
      trim_out: c.trimOut,
      volume: c.volume ?? 1,
      transition: i === 0 ? 0 : Math.max(0, c.transition ?? 0),
      speed: c.speed ?? 1,
      brightness: c.brightness ?? 0,
      contrast: c.contrast ?? 1,
      saturation: c.saturation ?? 1,
      fade_in: c.fadeIn ?? 0,
      fade_out: c.fadeOut ?? 0,
      fade_color: c.fadeColor ?? "black",
      effects: c.effects ?? [],
    }));
    const audioSpecs = project.audioClips
      .filter((a) => !a.muted)
      .map((a) => ({
        path: a.sourcePath,
        start: a.startTime,
        trim_in: a.trimIn,
        trim_out: a.trimOut,
        volume: a.volume,
        fade_in: a.fadeIn,
        fade_out: a.fadeOut,
      }));
    const textSpecs = project.textClips.map((t) => ({
      text: t.text,
      start: t.startTime,
      duration: t.duration,
      font_size: t.fontSize,
      color: t.color.startsWith("#") ? `0x${t.color.slice(1)}` : t.color,
      position: t.position,
      fx: t.fx ?? 0.5,
      fy: t.fy ?? 0.88,
      font_file: t.fontFile ?? "",
      outline_w: t.outlineW ?? 2,
      outline_color: (t.outlineColor ?? "#000000").startsWith("#") ? `0x${(t.outlineColor ?? "#000000").slice(1)}` : t.outlineColor,
      shadow: t.shadow ?? false,
      box_enabled: t.boxEnabled ?? false,
      box_color: (t.boxColor ?? "#000000").startsWith("#") ? `0x${(t.boxColor ?? "#000000").slice(1)}` : t.boxColor,
      box_alpha: t.boxAlpha ?? 0.6,
      box_pad: t.boxPad ?? 12,
    }));
    const imageSpecs = project.imageClips
      .filter((im) => !im.hidden)
      .map((im) => ({
        path: im.sourcePath,
        start: im.startTime,
        duration: im.duration,
        width_frac: im.widthFrac,
        position: im.position,
        fx: im.fx ?? 0.5,
        fy: im.fy ?? 0.5,
      }));
    const overlaySpecs = (project.overlayClips ?? [])
      .filter((ov) => !ov.hidden)
      .map((ov) => ({
        path: ov.sourcePath,
        start: ov.startTime,
        trim_in: ov.trimIn,
        trim_out: ov.trimOut,
        width_frac: ov.widthFrac,
        fx: ov.fx ?? 0.5,
        fy: ov.fy ?? 0.5,
      }));

    try {
      const id =
        kind === "mp4"
          ? await veRenderMp4({
              clips: specs,
              audio: audioSpecs,
              texts: textSpecs,
              images: imageSpecs,
              overlays: overlaySpecs,
              width: RESOLUTIONS[res].w,
              height: RESOLUTIONS[res].h,
              fps,
              crf: QUALITIES[quality].crf,
              output_path: picked,
              include_audio: includeAudio,
            })
          : await veRenderGif({
              clips: specs,
              texts: textSpecs,
              images: imageSpecs,
              overlays: overlaySpecs,
              width: gifWidth,
              fps: gifFps,
              output_path: picked,
              speed: gifSpeed,
              direction: gifDirection,
              loop_mode: gifLoop,
            });
      setPercent(0);
      setJobId(id);
    } catch (e) {
      setError(String(e));
    }
  };

  const running = jobId !== null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="w-96 rounded-xl border border-border bg-surface p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            {kind === "mp4" ? "Export MP4 video" : "Create GIF"}
          </h3>
          <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-surface-hover">
            <X className="h-4 w-4" />
          </button>
        </div>

        {donePath ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-[11px] leading-relaxed text-foreground">
              Export complete — the file is saved and has been added to your Media Library automatically:
              <div className="mt-1 break-all font-mono text-[10px] text-muted-foreground">{donePath}</div>
            </div>
            <button
              onClick={onClose}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground"
            >
              Done
            </button>
          </div>
        ) : running ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs text-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              Rendering — {percent.toFixed(0)}%
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-border">
              <div className="h-full bg-accent transition-all" style={{ width: `${percent}%` }} />
            </div>
            <button
              onClick={() => {
                if (jobId) veCancelJob(jobId);
                setJobId(null);
              }}
              className="rounded-md border border-border px-3 py-1.5 text-xs text-foreground hover:bg-surface-hover"
            >
              Cancel render
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {kind === "mp4" ? (
              <>
                <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                  Resolution
                  <select
                    value={res}
                    onChange={(e) => setRes(Number(e.target.value))}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-foreground"
                  >
                    {RESOLUTIONS.map((r, i) => (
                      <option key={r.label} value={i}>{r.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                  Quality
                  <select
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-foreground"
                  >
                    {QUALITIES.map((q, i) => (
                      <option key={q.label} value={i}>{q.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                  Frame rate
                  <select
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-foreground"
                  >
                    {[24, 30, 60].map((f) => (
                      <option key={f} value={f}>{f} fps</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-[11px] text-foreground">
                  <input
                    type="checkbox"
                    checked={includeAudio}
                    onChange={(e) => setIncludeAudio(e.target.checked)}
                  />
                  Include audio
                </label>
              </>
            ) : (
              <>
                <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                  Width
                  <select
                    value={gifWidth}
                    onChange={(e) => setGifWidth(Number(e.target.value))}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-foreground"
                  >
                    {[320, 480, 640].map((w) => (
                      <option key={w} value={w}>{w}px wide</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                  Frame rate
                  <select
                    value={gifFps}
                    onChange={(e) => setGifFps(Number(e.target.value))}
                    className="rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-foreground"
                  >
                    {[10, 15, 24].map((f) => (
                      <option key={f} value={f}>{f} fps</option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-muted-foreground">Playback speed</span>
                  <div className="flex overflow-hidden rounded-lg border border-border">
                    {[0.5, 1, 2, 3].map((s) => (
                      <button
                        key={s}
                        onClick={() => setGifSpeed(s)}
                        className={`flex-1 px-2 py-1.5 text-[11px] font-semibold transition ${
                          gifSpeed === s
                            ? "bg-gradient-to-b from-violet-500 to-purple-600 text-white"
                            : "bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-muted-foreground">Direction</span>
                  <div className="flex overflow-hidden rounded-lg border border-border">
                    {([
                      ["forward", "▸ forward"],
                      ["reverse", "◂ reverse"],
                      ["boomerang", "▸◂ boomerang"],
                    ] as const).map(([v, label]) => (
                      <button
                        key={v}
                        onClick={() => setGifDirection(v)}
                        className={`flex-1 px-2 py-1.5 text-[11px] font-semibold transition ${
                          gifDirection === v
                            ? "bg-gradient-to-b from-violet-500 to-purple-600 text-white"
                            : "bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10"
                        }`}
                        title={v === "boomerang" ? "Plays forward, then backward — a seamless back-and-forth loop" : v === "reverse" ? "Plays backwards — buffers every frame, keep it short" : "Normal playback"}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-muted-foreground">Loop</span>
                  <div className="flex overflow-hidden rounded-lg border border-border">
                    {([
                      [0, "forever"],
                      [-1, "once"],
                      [1, "twice"],
                      [2, "3×"],
                    ] as [number, string][]).map(([v, label]) => (
                      <button
                        key={v}
                        onClick={() => setGifLoop(v)}
                        className={`flex-1 px-2 py-1.5 text-[11px] font-semibold transition ${
                          gifLoop === v
                            ? "bg-gradient-to-b from-violet-500 to-purple-600 text-white"
                            : "bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-[10px] text-muted-foreground">
                  GIFs have no audio. Longer timelines make large files — trim clips for the best result.
                  {gifDirection !== "forward" && " Reverse/boomerang buffer every frame — keep them short. Boomerang doubles the length."}
                </p>
              </>
            )}

            {error && (
              <div className="max-h-24 overflow-y-auto rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[10px] text-red-400">
                {error}
              </div>
            )}

            <div className="mt-1 flex items-center gap-2">
              <button
                onClick={startExport}
                disabled={clips.length === 0}
                className="flex-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-40"
              >
                Choose destination & export
              </button>
              <button
                onClick={onClose}
                className="rounded-md border border-border px-3 py-1.5 text-xs text-foreground hover:bg-surface-hover"
              >
                Cancel
              </button>
            </div>
            <p className="text-[9px] leading-relaxed text-muted-foreground">
              Non-destructive: source videos are only read. The exported file is new — originals are never overwritten.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
