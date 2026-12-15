// VIDEO EDITOR MODULE — contextual editing toolbar. Studio-style control
// bar: grouped sections with dividers, labeled sliders with live values,
// effect chips, opt-in fades. Shows exactly the controls relevant to the
// selected item — nothing else.
import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, Gauge, Palette, Plus, Scissors, Sparkles, Sunrise, Trash2, Type, Volume2, VolumeX, X, Zap } from "lucide-react";
import { veListFonts, type VeFont } from "./ffmpegApi";
import { useEditorStore } from "./editorStore";
import type { VEEffect, VEProject } from "./types";
import { clipLen, fmtTime, maxTransition } from "./types";

const MIN_CLIP_LEN = 0.2;

const num = (v: string, fallback: number) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

// ---------------------------------------------------------------------------
// design system — studio control primitives
// ---------------------------------------------------------------------------

/** Vertical control group: tiny uppercase label above, control below.
 *  `tone` gives each editing domain its own color identity. */
function Group({ label, children, title, icon, tone = "text-muted-foreground/60" }: {
  label: string; children: React.ReactNode; title?: string;
  icon?: React.ReactNode; tone?: string;
}) {
  return (
    <div className="flex flex-col gap-1" title={title}>
      <span className={`flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.14em] ${tone}`}>
        {icon}
        {label}
      </span>
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}

function VDivider() {
  return <div className="h-8 w-px shrink-0 bg-white/10" />;
}

/** Modern slider — purple fill tracks the value, white knob. */
function SliderCtl({
  value, min, max, onChange, format, width = 72, color = "167 139 250",
}: {
  value: number; min: number; max: number; onChange: (v: number) => void;
  format: (v: number) => string; width?: number; color?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="ve-slider"
        style={{
          width,
          background: `linear-gradient(to right, rgb(${color}) 0%, rgb(${color}) ${pct}%, rgba(128,128,128,0.25) ${pct}%, rgba(128,128,128,0.25) 100%)`,
        }}
      />
      <span
        className="min-w-9 rounded-md px-1 py-0.5 text-center font-mono text-[9px] font-semibold tabular-nums"
        style={{ background: `rgb(${color} / 0.15)`, color: `rgb(${color})` }}
      >
        {format(value)}
      </span>
    </div>
  );
}

const numCls =
  "w-16 rounded-lg border border-black/10 bg-black/[0.04] px-1.5 py-1 font-mono text-[10px] font-semibold tabular-nums text-foreground shadow-inner outline-none transition focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/20 dark:border-white/10 dark:bg-white/5";
const selCls =
  "rounded-lg border border-black/10 bg-black/[0.04] px-1.5 py-1 text-[10px] font-semibold text-foreground shadow-inner outline-none transition focus:border-sky-400/60 disabled:opacity-40 dark:border-white/10 dark:bg-white/5";
const actBtn =
  "flex items-center gap-1.5 rounded-xl border border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-[10px] font-semibold text-foreground/80 shadow-sm transition hover:-translate-y-px hover:bg-black/[0.08] hover:text-foreground hover:shadow active:translate-y-0 active:scale-[0.97] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10";
const delBtn =
  "flex items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-red-400 shadow-sm transition hover:-translate-y-px hover:border-red-400/50 hover:bg-red-500/20 hover:shadow active:translate-y-0 active:scale-[0.97]";

const sliderCss = `
.ve-slider { -webkit-appearance: none; appearance: none; height: 5px; border-radius: 9999px; outline: none; cursor: pointer; }
.ve-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 12px; height: 12px; border-radius: 9999px; background: #fff; border: none; box-shadow: 0 1px 5px rgba(0,0,0,0.6); transition: transform 0.12s ease; }
.ve-slider::-webkit-slider-thumb:hover { transform: scale(1.35); }
.ve-slider:active::-webkit-slider-thumb { transform: scale(1.15); }
.ve-slider::-moz-range-thumb { width: 12px; height: 12px; border-radius: 9999px; background: #fff; border: none; box-shadow: 0 1px 5px rgba(0,0,0,0.6); }
.ve-num-hide-arrows::-webkit-inner-spin-button { display: none; }
`;

const barCls =
  "flex shrink-0 flex-wrap items-end gap-x-4 gap-y-2 border-b border-white/10 bg-surface/80 px-3.5 py-2.5 backdrop-blur-xl";

export function Inspector({ project }: { project: VEProject }) {
  const selected = useEditorStore((s) => s.selected);
  const updateClip = useEditorStore((s) => s.updateClip);
  const splitClip = useEditorStore((s) => s.splitClip);
  const duplicateClip = useEditorStore((s) => s.duplicateClip);
  const removeClip = useEditorStore((s) => s.removeClip);
  const updateAudioClip = useEditorStore((s) => s.updateAudioClip);
  const removeAudioClip = useEditorStore((s) => s.removeAudioClip);
  const updateTextClip = useEditorStore((s) => s.updateTextClip);
  const removeTextClip = useEditorStore((s) => s.removeTextClip);
  const addTextClip = useEditorStore((s) => s.addTextClip);
  const updateImageClip = useEditorStore((s) => s.updateImageClip);
  const removeImageClip = useEditorStore((s) => s.removeImageClip);
  const updateOverlayClip = useEditorStore((s) => s.updateOverlayClip);
  const removeOverlayClip = useEditorStore((s) => s.removeOverlayClip);

  const [fonts, setFonts] = useState<VeFont[]>([]);
  useEffect(() => {
    let live = true;
    veListFonts().then((f) => {
      if (live) setFonts(f);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // ------- nothing selected: track-level actions -------
  if (!selected) {
    return (
      <div className={`${barCls} items-center`}>
        <style>{sliderCss}</style>
        <span className="text-[10px] text-muted-foreground">select a clip to edit it — or</span>
        <button
          onClick={() =>
            addTextClip({
              text: "New title",
              startTime: useEditorStore.getState().playhead,
              duration: 3,
              fontSize: 64,
              color: "#ffffff",
              position: "bottom",
              fx: 0.5,
              fy: 0.82,
              fontFile: "",
              fontName: "Default",
              outlineW: 2,
              outlineColor: "#000000",
              shadow: false,
              boxEnabled: false,
              boxColor: "#000000",
              boxAlpha: 0.6,
              boxPad: 12,
            })
          }
          className={actBtn}
          title="Add a text/title overlay at the playhead"
        >
          <Type className="h-3.5 w-3.5" /> add text
        </button>
      </div>
    );
  }

  // ------- video clip -------
  if (selected.kind === "video") {
    const idx = project.clips.findIndex((c) => c.id === selected.id);
    const clip = project.clips[idx];
    if (!clip) return null;
    const prev = idx > 0 ? project.clips[idx - 1] : null;
    const maxT = prev ? maxTransition(clipLen(prev), clipLen(clip)) : 0;
    const hasFade = (clip.fadeIn ?? 0) > 0 || (clip.fadeOut ?? 0) > 0;
    return (
      <div className={barCls}>
        <style>{sliderCss}</style>

        {/* identity + clip actions */}
        <div className="flex flex-col gap-1">
          <span className="max-w-40 truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-purple-300/70" title={clip.fileName}>
            {clip.fileName}
          </span>
          <div className="flex items-center gap-1.5">
            <button onClick={() => splitClip(clip.id, useEditorStore.getState().playhead)} className={actBtn} title="Split this clip into two at the playhead (S)">
              <Scissors className="h-3.5 w-3.5" /> split
            </button>
            <button onClick={() => duplicateClip(clip.id)} className={actBtn} title="Duplicate this clip">
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <VDivider />

        {/* trim */}
        <Group label="trim start" title="Trim start (source seconds)" tone="text-sky-500 dark:text-sky-400">
          <input type="number" min={0} max={clip.trimOut - MIN_CLIP_LEN} step={0.1}
            value={+clip.trimIn.toFixed(2)}
            onChange={(e) => updateClip(clip.id, { trimIn: Math.max(0, Math.min(num(e.target.value, clip.trimIn), clip.trimOut - MIN_CLIP_LEN)) })}
            className={numCls} />
        </Group>
        <Group label="trim end" title="Trim end (source seconds)" tone="text-sky-500 dark:text-sky-400">
          <input type="number" min={clip.trimIn + MIN_CLIP_LEN} max={clip.duration} step={0.1}
            value={+clip.trimOut.toFixed(2)}
            onChange={(e) => updateClip(clip.id, { trimOut: Math.max(clip.trimIn + MIN_CLIP_LEN, Math.min(num(e.target.value, clip.trimOut), clip.duration)) })}
            className={numCls} />
        </Group>
        <Group label="length" title="Cut from start/end · resulting length" tone="text-amber-500 dark:text-amber-400">
          <span className="rounded-md bg-amber-400/10 px-1.5 py-1 font-mono text-[9px] tabular-nums text-amber-300/90">
            −{fmtTime(clip.trimIn)}/−{fmtTime(clip.duration - clip.trimOut)} · {fmtTime(clipLen(clip))}
          </span>
        </Group>

        <VDivider />

        {/* speed */}
        <Group label="speed" title="Playback speed multiplier" icon={<Gauge className="h-2.5 w-2.5" />} tone="text-orange-500 dark:text-orange-400">
          <div className="flex overflow-hidden rounded-lg border border-white/10">
            {[0.5, 1, 2, 4].map((s) => (
              <button
                key={s}
                onClick={() => updateClip(clip.id, { speed: s })}
                className={`px-2 py-1 text-[10px] font-medium transition ${
                  clip.speed === s
                    ? "bg-purple-500/30 text-purple-200"
                    : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                }`}
                title={`${s}× speed`}
              >
                {s}×
              </button>
            ))}
            <select
              value={[0.5, 1, 2, 4].includes(clip.speed) ? "" : clip.speed}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (v) updateClip(clip.id, { speed: v });
              }}
              className="border-l border-white/10 bg-white/5 px-1 py-1 text-[10px] text-muted-foreground outline-none hover:text-foreground"
              title="More speeds"
            >
              <option value="">…</option>
              {[0.25, 0.75, 1.25, 1.5, 3].map((s) => (
                <option key={s} value={s}>{s}×</option>
              ))}
              {![0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].includes(clip.speed) && (
                <option value={clip.speed}>{clip.speed}×</option>
              )}
            </select>
          </div>
        </Group>

        {/* volume */}
        <Group label="volume" title="Clip volume" icon={<Volume2 className="h-2.5 w-2.5" />} tone="text-emerald-500 dark:text-emerald-400">
          <Volume2 className="h-3.5 w-3.5 text-muted-foreground/70" />
          <SliderCtl
            min={0} max={100} color="16 185 129"
            value={Math.round((clip.volume ?? 1) * 100)}
            onChange={(v) => updateClip(clip.id, { volume: v / 100 })}
            format={(v) => `${v}%`}
          />
        </Group>

        {/* transition */}
        <Group label="transition" title="Crossfade from the previous clip into this one" icon={<Zap className="h-2.5 w-2.5" />} tone="text-violet-500 dark:text-violet-400">
          <select
            value={prev ? Math.min(clip.transition ?? 0, maxT) : 0}
            disabled={!prev || maxT < 0.45}
            onChange={(e) => updateClip(clip.id, { transition: parseFloat(e.target.value) })}
            className={selCls}
          >
            <option value={0}>cut</option>
            {[0.5, 1, 1.5, 2, 3].filter((t) => t <= maxT + 0.001).map((t) => (
              <option key={t} value={t}>{t}s fade</option>
            ))}
          </select>
        </Group>

        <VDivider />

        {/* color grade */}
        <Group label="bright" title="Brightness" icon={<Palette className="h-2.5 w-2.5" />} tone="text-amber-500 dark:text-amber-400">
          <SliderCtl
            min={-50} max={50} width={56} color="245 158 11"
            value={Math.round((clip.brightness ?? 0) * 100)}
            onChange={(v) => updateClip(clip.id, { brightness: v / 100 })}
            format={(v) => (v > 0 ? `+${v}` : `${v}`)}
          />
        </Group>
        <Group label="contrast" title="Contrast (100 = neutral)" tone="text-cyan-500 dark:text-cyan-400">
          <SliderCtl
            min={50} max={150} width={56} color="6 182 212"
            value={Math.round((clip.contrast ?? 1) * 100)}
            onChange={(v) => updateClip(clip.id, { contrast: v / 100 })}
            format={(v) => `${v}`}
          />
        </Group>
        <Group label="saturate" title="Saturation (100 = neutral, 0 = black & white)" tone="text-pink-500 dark:text-pink-400">
          <SliderCtl
            min={0} max={200} width={56} color="236 72 153"
            value={Math.round((clip.saturation ?? 1) * 100)}
            onChange={(v) => updateClip(clip.id, { saturation: v / 100 })}
            format={(v) => `${v}`}
          />
        </Group>

        <VDivider />

        {/* effects — stackable chips */}
        <Group label="effects" title="Visual effects — click to toggle, stack as many as you want" icon={<Sparkles className="h-2.5 w-2.5" />} tone="text-purple-500 dark:text-purple-400">
          {(
            [
              ["bw", "B&W", "107 114 128"],
              ["sepia", "sepia", "180 120 40"],
              ["warm", "warm", "249 115 22"],
              ["cool", "cool", "59 130 246"],
              ["dreamy", "dreamy", "167 139 250"],
              ["vignette", "vignette", "168 85 247"],
            ] as [VEEffect, string, string][]
          ).map(([fx, label, rgb]) => {
            const cur = clip.effects ?? [];
            const active = cur.includes(fx);
            const orderIdx = cur.indexOf(fx);
            const move = (dir: -1 | 1) => {
              const j = orderIdx + dir;
              if (orderIdx < 0 || j < 0 || j >= cur.length) return;
              const next = [...cur];
              [next[orderIdx], next[j]] = [next[j], next[orderIdx]];
              updateClip(clip.id, { effects: next });
            };
            return (
              <div key={fx} className="relative flex items-center">
                <button
                  onClick={() => {
                    updateClip(clip.id, { effects: active ? cur.filter((x) => x !== fx) : [...cur, fx] });
                  }}
                  className={`rounded-lg border px-2 py-1 text-[9px] font-bold transition active:scale-[0.93] ${
                    active
                      ? "pr-1 text-white shadow-md"
                      : "border-black/10 bg-black/[0.04] text-muted-foreground hover:-translate-y-px hover:bg-black/10 hover:text-foreground dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
                  }`}
                  style={active ? { background: `linear-gradient(135deg, rgb(${rgb}), rgb(${rgb} / 0.75))`, borderColor: "transparent" } : undefined}
                  title={active && cur.length > 1 ? `applies ${["1st","2nd","3rd","4th","5th","6th"][orderIdx] ?? "last"} — use ‹ › to reorder` : undefined}
                >
                  {label}
                </button>
                {active && cur.length > 1 && (
                  <span className="ml-0.5 flex flex-col rounded bg-black/25 text-[7px] leading-none text-white/90">
                    <button onClick={() => move(-1)} disabled={orderIdx === 0} className="px-0.5 py-px transition hover:bg-white/20 disabled:opacity-20" title="Apply earlier">‹</button>
                    <button onClick={() => move(1)} disabled={orderIdx === cur.length - 1} className="px-0.5 py-px transition hover:bg-white/20 disabled:opacity-20" title="Apply later">›</button>
                  </span>
                )}
              </div>
            );
          })}
        </Group>

        <VDivider />

        {/* fades — strictly opt-in */}
        <Group label="fades" title="Fades are never automatic — add them only if you want them" icon={<Sunrise className="h-2.5 w-2.5" />} tone="text-amber-500 dark:text-amber-400">
          {(clip.fadeIn ?? 0) > 0 ? (
            <div className="flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 py-0.5 pl-2 pr-0.5">
              <span className="text-[9px] text-muted-foreground">in</span>
              <input type="number" min={0.1} max={5} step={0.1}
                value={+(clip.fadeIn ?? 0).toFixed(1)}
                onChange={(e) => updateClip(clip.id, { fadeIn: Math.max(0.1, Math.min(5, num(e.target.value, clip.fadeIn ?? 1))) })}
                className="w-11 bg-transparent font-mono text-[10px] tabular-nums text-foreground outline-none" />
              <button onClick={() => updateClip(clip.id, { fadeIn: 0 })} className="rounded p-0.5 text-muted-foreground transition hover:bg-white/10 hover:text-red-400" title="Remove fade in">
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button onClick={() => updateClip(clip.id, { fadeIn: 1 })} className={`${actBtn} py-1`} title="Add a fade in at the start of this clip">
              <Plus className="h-3 w-3" /> in
            </button>
          )}
          {(clip.fadeOut ?? 0) > 0 ? (
            <div className="flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 py-0.5 pl-2 pr-0.5">
              <span className="text-[9px] text-muted-foreground">out</span>
              <input type="number" min={0.1} max={5} step={0.1}
                value={+(clip.fadeOut ?? 0).toFixed(1)}
                onChange={(e) => updateClip(clip.id, { fadeOut: Math.max(0.1, Math.min(5, num(e.target.value, clip.fadeOut ?? 1))) })}
                className="w-11 bg-transparent font-mono text-[10px] tabular-nums text-foreground outline-none" />
              <button onClick={() => updateClip(clip.id, { fadeOut: 0 })} className="rounded p-0.5 text-muted-foreground transition hover:bg-white/10 hover:text-red-400" title="Remove fade out">
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button onClick={() => updateClip(clip.id, { fadeOut: 1 })} className={`${actBtn} py-1`} title="Add a fade out at the end of this clip">
              <Plus className="h-3 w-3" /> out
            </button>
          )}
          {hasFade && (
            <div className="flex overflow-hidden rounded-lg border border-white/10" title="Fade color">
              {(["black", "white"] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => updateClip(clip.id, { fadeColor: c })}
                  className={`flex items-center gap-1 px-2 py-1 text-[9px] font-bold transition ${
                    (clip.fadeColor ?? "black") === c
                      ? "bg-gradient-to-b from-amber-400 to-amber-500 text-white shadow-inner"
                      : "bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full border ${(clip.fadeColor ?? "black") === c ? "border-white/60" : "border-black/20 dark:border-white/30"} ${c === "black" ? "bg-black" : "bg-white"}`} />
                  {c}
                </button>
              ))}
            </div>
          )}
        </Group>

        <span className="flex-1" />
        <button onClick={() => removeClip(clip.id)} className={delBtn} title="Remove from timeline — source file is never touched">
          <Trash2 className="h-3.5 w-3.5" /> delete
        </button>
      </div>
    );
  }

  // ------- audio clip -------
  if (selected.kind === "audio") {
    const a = project.audioClips.find((x) => x.id === selected.id);
    if (!a) return null;
    return (
      <div className={barCls}>
        <style>{sliderCss}</style>
        <div className="flex flex-col gap-1">
          <span className="max-w-40 truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-emerald-300/70" title={a.fileName}>
            {a.fileName}
          </span>
          <button onClick={() => updateAudioClip(a.id, { muted: !a.muted })} className={actBtn}>
            <VolumeX className="h-3.5 w-3.5" /> {a.muted ? "unmute" : "mute"}
          </button>
        </div>

        <VDivider />

        <Group label="position" title="Timeline position (seconds)">
          <input type="number" min={0} step={0.1} value={+a.startTime.toFixed(2)}
            onChange={(e) => updateAudioClip(a.id, { startTime: Math.max(0, num(e.target.value, a.startTime)) })}
            className={numCls} />
        </Group>
        <Group label="trim in/out" title="Trim within source">
          <input type="number" min={0} max={a.trimOut - 0.2} step={0.1} value={+a.trimIn.toFixed(2)}
            onChange={(e) => updateAudioClip(a.id, { trimIn: Math.max(0, Math.min(num(e.target.value, a.trimIn), a.trimOut - 0.2)) })}
            className={numCls} />
          <span className="text-muted-foreground/50">–</span>
          <input type="number" min={a.trimIn + 0.2} max={a.duration} step={0.1} value={+a.trimOut.toFixed(2)}
            onChange={(e) => updateAudioClip(a.id, { trimOut: Math.max(a.trimIn + 0.2, Math.min(num(e.target.value, a.trimOut), a.duration)) })}
            className={numCls} />
        </Group>

        <VDivider />

        <Group label="volume" title="Volume">
          <Volume2 className="h-3.5 w-3.5 text-muted-foreground/70" />
          <SliderCtl
            min={0} max={100} color="16 185 129"
            value={Math.round(a.volume * 100)}
            onChange={(v) => updateAudioClip(a.id, { volume: v / 100 })}
            format={(v) => `${v}%`}
          />
        </Group>
        <Group label="fade in" title="Fade-in seconds">
          <input type="number" min={0} max={5} step={0.1} value={+a.fadeIn.toFixed(1)}
            onChange={(e) => updateAudioClip(a.id, { fadeIn: Math.max(0, num(e.target.value, a.fadeIn)) })}
            className={numCls} />
        </Group>
        <Group label="fade out" title="Fade-out seconds">
          <input type="number" min={0} max={5} step={0.1} value={+a.fadeOut.toFixed(1)}
            onChange={(e) => updateAudioClip(a.id, { fadeOut: Math.max(0, num(e.target.value, a.fadeOut)) })}
            className={numCls} />
        </Group>

        <span className="flex-1" />
        <button onClick={() => removeAudioClip(a.id)} className={delBtn}>
          <Trash2 className="h-3.5 w-3.5" /> delete
        </button>
      </div>
    );
  }

  // ------- text clip -------
  if (selected.kind === "text") {
    const t = project.textClips.find((x) => x.id === selected.id);
    if (!t) return null;
    return (
      <div className={barCls}>
        <style>{sliderCss}</style>
        <Group label="title text">
          <input
            value={t.text}
            onChange={(e) => updateTextClip(t.id, { text: e.target.value })}
            className="w-52 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-foreground outline-none transition focus:border-purple-400/50 focus:bg-white/10"
            placeholder="Title text"
          />
        </Group>

        <VDivider />

        <Group label="font" title="System font for this title">
          <select
            value={t.fontFile}
            onChange={(e) => {
              const f = fonts.find((x) => x.path === e.target.value);
              updateTextClip(t.id, { fontFile: e.target.value, fontName: f?.name ?? "Default" });
            }}
            className={`${selCls} max-w-44`}
          >
            <option value="">Default</option>
            {fonts.map((f) => (
              <option key={f.path} value={f.path}>{f.name}</option>
            ))}
          </select>
        </Group>
        <Group label="color" title="Any color — click to pick">
          <input
            type="color"
            value={t.color.startsWith("#") ? t.color : "#ffffff"}
            onChange={(e) => updateTextClip(t.id, { color: e.target.value })}
            className="h-7 w-10 cursor-pointer rounded-md border border-white/10 bg-white/5"
          />
        </Group>

        <VDivider />

        {/* text styling — outline / shadow / box */}
        <Group label="outline" title="Outline around each letter — 0 for none" tone="text-rose-500 dark:text-rose-400">
          <input type="number" min={0} max={10} step={0.5} value={t.outlineW ?? 2}
            onChange={(e) => updateTextClip(t.id, { outlineW: Math.max(0, Math.min(10, num(e.target.value, t.outlineW ?? 2))) })}
            className={`${numCls} w-12`} />
          <input
            type="color"
            value={(t.outlineColor ?? "#000000").startsWith("#") ? t.outlineColor ?? "#000000" : "#000000"}
            onChange={(e) => updateTextClip(t.id, { outlineColor: e.target.value })}
            className="h-7 w-8 cursor-pointer rounded-md border border-white/10 bg-white/5"
            title="Outline color"
          />
        </Group>
        <Group label="style" title="Extra text styling">
          <button
            onClick={() => updateTextClip(t.id, { shadow: !t.shadow })}
            className={`rounded-lg border px-2 py-1 text-[9px] font-bold transition active:scale-[0.93] ${
              t.shadow
                ? "border-transparent bg-gradient-to-br from-gray-600 to-gray-800 text-white shadow-md"
                : "border-black/10 bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            }`}
            title="Soft drop shadow behind the text"
          >
            shadow
          </button>
          <button
            onClick={() => updateTextClip(t.id, { boxEnabled: !t.boxEnabled })}
            className={`rounded-lg border px-2 py-1 text-[9px] font-bold transition active:scale-[0.93] ${
              t.boxEnabled
                ? "border-transparent bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-md"
                : "border-black/10 bg-black/[0.04] text-muted-foreground hover:bg-black/10 hover:text-foreground dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            }`}
            title="Background box behind the text"
          >
            box
          </button>
        </Group>
        {t.boxEnabled && (
          <Group label="box style" title="Box color and opacity">
            <input
              type="color"
              value={(t.boxColor ?? "#000000").startsWith("#") ? t.boxColor ?? "#000000" : "#000000"}
              onChange={(e) => updateTextClip(t.id, { boxColor: e.target.value })}
              className="h-7 w-8 cursor-pointer rounded-md border border-white/10 bg-white/5"
              title="Box color"
            />
            <input type="range" min={10} max={100} value={Math.round((t.boxAlpha ?? 0.6) * 100)}
              onChange={(e) => updateTextClip(t.id, { boxAlpha: parseInt(e.target.value, 10) / 100 })}
              className="ve-slider" style={{ width: 48, background: `linear-gradient(to right, rgb(99 102 241) 0%, rgb(99 102 241) ${Math.round((t.boxAlpha ?? 0.6) * 100)}%, rgba(128,128,128,0.25) ${Math.round((t.boxAlpha ?? 0.6) * 100)}%, rgba(128,128,128,0.25) 100%)` }}
              title="Box opacity" />
          </Group>
        )}

        <Group label="position" title="Timeline position (seconds)">
          <input type="number" min={0} step={0.1} value={+t.startTime.toFixed(2)}
            onChange={(e) => updateTextClip(t.id, { startTime: Math.max(0, num(e.target.value, t.startTime)) })}
            className={numCls} />
        </Group>
        <Group label="duration" title="Duration on screen (seconds)">
          <input type="number" min={0.3} step={0.1} value={+t.duration.toFixed(1)}
            onChange={(e) => updateTextClip(t.id, { duration: Math.max(0.3, num(e.target.value, t.duration)) })}
            className={numCls} />
        </Group>
        <Group label="size" title="Font size — or drag the corner handle on the preview">
          <input type="number" min={12} max={300} step={2} value={t.fontSize}
            onChange={(e) => updateTextClip(t.id, { fontSize: Math.max(12, Math.round(num(e.target.value, t.fontSize))) })}
            className={numCls} />
        </Group>

        <span className="pb-1 text-[9px] text-muted-foreground/60" title="Position is free — drag the text on the preview; resize from its corner handle">
          drag on preview to move/resize
        </span>
        <span className="flex-1" />
        <button onClick={() => removeTextClip(t.id)} className={delBtn}>
          <Trash2 className="h-3.5 w-3.5" /> delete
        </button>
      </div>
    );
  }

  // ------- overlay (PiP) clip -------
  if (selected.kind === "overlay") {
    const ov = (project.overlayClips ?? []).find((x) => x.id === selected.id);
    if (!ov) return null;
    const ovLen = Math.max(0.1, ov.trimOut - ov.trimIn);
    return (
      <div className={barCls}>
        <style>{sliderCss}</style>
        <div className="flex flex-col gap-1">
          <span className="max-w-40 truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-rose-300/70" title={ov.fileName}>
            {ov.fileName}
          </span>
          <button onClick={() => updateOverlayClip(ov.id, { hidden: !ov.hidden })} className={actBtn}>
            {ov.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {ov.hidden ? "show" : "hide"}
          </button>
        </div>

        <VDivider />

        <Group label="position" title="Timeline position (seconds)">
          <input type="number" min={0} step={0.1} value={+ov.startTime.toFixed(2)}
            onChange={(e) => updateOverlayClip(ov.id, { startTime: Math.max(0, num(e.target.value, ov.startTime)) })}
            className={numCls} />
        </Group>
        <Group label="trim in" title="Start point within the source video (seconds)">
          <input type="number" min={0} step={0.1} value={+ov.trimIn.toFixed(2)}
            onChange={(e) => {
              const ti = Math.max(0, Math.min(num(e.target.value, ov.trimIn), ov.trimOut - 0.3));
              updateOverlayClip(ov.id, { trimIn: ti });
            }}
            className={numCls} />
        </Group>
        <Group label="length" title="How long the PiP plays (seconds)">
          <input type="number" min={0.3} step={0.1} value={+ovLen.toFixed(1)}
            onChange={(e) => {
              const l = Math.max(0.3, num(e.target.value, ovLen));
              updateOverlayClip(ov.id, { trimOut: Math.min(ov.duration || ov.trimIn + l, ov.trimIn + l) });
            }}
            className={numCls} />
        </Group>

        <VDivider />

        <Group label="size" title="Width as fraction of frame — drag corners on the preview">
          <SliderCtl
            min={5} max={100} color="244 63 94"
            value={Math.round(ov.widthFrac * 100)}
            onChange={(v) => updateOverlayClip(ov.id, { widthFrac: v / 100 })}
            format={(v) => `${v}%`}
          />
        </Group>
        <span className="pb-1 text-[9px] text-muted-foreground/60" title="Position is free — drag the PiP window on the preview">
          drag on preview to move
        </span>

        <span className="flex-1" />
        <button onClick={() => removeOverlayClip(ov.id)} className={delBtn}>
          <Trash2 className="h-3.5 w-3.5" /> delete
        </button>
      </div>
    );
  }

  // ------- image clip -------
  const im = project.imageClips.find((x) => x.id === selected.id);
  if (!im) return null;
  return (
    <div className={barCls}>
      <style>{sliderCss}</style>
      <div className="flex flex-col gap-1">
        <span className="max-w-40 truncate text-[8px] font-semibold uppercase tracking-[0.14em] text-sky-300/70" title={im.fileName}>
          {im.fileName}
        </span>
        <button onClick={() => updateImageClip(im.id, { hidden: !im.hidden })} className={actBtn}>
          {im.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {im.hidden ? "show" : "hide"}
        </button>
      </div>

      <VDivider />

      <Group label="position" title="Timeline position (seconds)">
        <input type="number" min={0} step={0.1} value={+im.startTime.toFixed(2)}
          onChange={(e) => updateImageClip(im.id, { startTime: Math.max(0, num(e.target.value, im.startTime)) })}
          className={numCls} />
      </Group>
      <Group label="duration" title="Duration on screen (seconds)">
        <input type="number" min={0.3} step={0.1} value={+im.duration.toFixed(1)}
          onChange={(e) => updateImageClip(im.id, { duration: Math.max(0.3, num(e.target.value, im.duration)) })}
          className={numCls} />
      </Group>

      <VDivider />

      <Group label="size" title="Width as fraction of frame">
        <SliderCtl
          min={5} max={100} color="14 165 233"
          value={Math.round(im.widthFrac * 100)}
          onChange={(v) => updateImageClip(im.id, { widthFrac: v / 100 })}
          format={(v) => `${v}%`}
        />
      </Group>
      <span className="pb-1 text-[9px] text-muted-foreground/60" title="Position is free — drag the image on the preview">
        drag on preview to move
      </span>

      <span className="flex-1" />
      <button onClick={() => removeImageClip(im.id)} className={delBtn}>
        <Trash2 className="h-3.5 w-3.5" /> delete
      </button>
    </div>
  );
}
