// VIDEO EDITOR MODULE — project model. Fully isolated: no shared types.

/** Video-track clip: sequential (no gaps), trim + speed + color + volume + transition. */
export type VEEffect = "bw" | "sepia" | "warm" | "cool" | "dreamy" | "vignette";

export interface VEClip {
  id: string;
  /** Absolute path of the source media — never modified, ever. */
  sourcePath: string;
  fileName: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  /** Trim window in source seconds — the rendered range is [trimIn, trimOut). */
  trimIn: number;
  trimOut: number;
  /** Audio gain 0..1 — 1 = original loudness. */
  volume: number;
  /** Crossfade duration (seconds) INTO this clip from the previous one. 0 = hard cut. */
  transition: number;
  /** Playback speed multiplier (0.25–4). Affects both video and its audio. */
  speed: number;
  /** Color adjustments, all ffmpeg eq scale — brightness -1..1, contrast/saturation 0..3 (1 = neutral). */
  brightness: number;
  contrast: number;
  saturation: number;
  /** Fade in/out duration in seconds (0 = none), toward fadeColor. */
  fadeIn: number;
  fadeOut: number;
  fadeColor: "black" | "white";
  /** Visual effects applied to the whole clip — stackable, applied in order. */
  effects: VEEffect[];
}

/** Audio-track clip: absolutely positioned on the timeline. */
export interface VEAudioClip {
  id: string;
  sourcePath: string;
  fileName: string;
  /** Source duration in seconds. */
  duration: number;
  /** Timeline position where this clip starts playing. */
  startTime: number;
  /** Trim window within the source. */
  trimIn: number;
  trimOut: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  muted: boolean;
}

/** Text/title clip: absolutely positioned. fx/fy = center position as a
 *  fraction of frame width/height (0..1) — draggable on the preview. */
export interface VETextClip {
  id: string;
  text: string;
  startTime: number;
  duration: number;
  fontSize: number;
  color: string;
  position: "top" | "center" | "bottom";
  fx: number;
  fy: number;
  /** System font file path ("" = platform default) + display name. */
  fontFile: string;
  fontName: string;
  /** Text outline — width in output pixels, 0 = none. */
  outlineW: number;
  outlineColor: string;
  /** Soft drop shadow. */
  shadow: boolean;
  /** Background box behind the text. */
  boxEnabled: boolean;
  boxColor: string;
  /** Box opacity 0..1. */
  boxAlpha: number;
  /** Box padding in output pixels. */
  boxPad: number;
}

/** Image/graphics overlay clip: absolutely positioned, draggable. */
export interface VEImageClip {
  id: string;
  sourcePath: string;
  fileName: string;
  startTime: number;
  duration: number;
  /** Width as a fraction of frame width (0.1–1). */
  widthFrac: number;
  position: "center" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  hidden: boolean;
  fx: number;
  fy: number;
}

/** Overlay video clip (picture-in-picture): a second video composited on
 *  top of the main track. Video-only — its audio is not rendered (v1). */
export interface VEOverlayClip {
  id: string;
  sourcePath: string;
  fileName: string;
  /** Source duration in seconds. */
  duration: number;
  /** Timeline position where the overlay appears. */
  startTime: number;
  /** Trim within source. */
  trimIn: number;
  trimOut: number;
  /** Width as a fraction of frame width (0.05–1). */
  widthFrac: number;
  hidden: boolean;
  /** Center position as frame fractions 0..1. */
  fx: number;
  fy: number;
}

export interface VEProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  clips: VEClip[];
  audioClips: VEAudioClip[];
  textClips: VETextClip[];
  imageClips: VEImageClip[];
  overlayClips: VEOverlayClip[];
}

export interface VEProbeResult {
  duration: number;
  width: number;
  height: number;
  fps: number;
  has_audio: boolean;
  error: string | null;
}

export interface VEProgressEvent {
  jobId: string;
  percent: number;
  stage: string;
}

export interface VEDoneEvent {
  jobId: string;
  ok: boolean;
  message: string;
}

export const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv", "avi", "mpg", "mpeg", "wmv"];
export const AUDIO_EXTENSIONS = ["mp3", "aac", "m4a", "wav", "ogg", "flac", "wma"];
export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "bmp", "gif"];

/** Effective timeline length of a video clip after trim + speed. */
export const clipLen = (c: VEClip) => Math.max(0, (c.trimOut - c.trimIn) / (c.speed || 1));

/** Video-track duration (crossfades shorten the joins). */
export function videoTrackLen(clips: VEClip[]): number {
  if (clips.length === 0) return 0;
  let total = clipLen(clips[0]);
  for (let i = 1; i < clips.length; i++) {
    const t = clips[i].transition >= 0.05 ? Math.min(clips[i].transition, clipLen(clips[i - 1]), clipLen(clips[i])) : 0;
    total += clipLen(clips[i]) - t;
  }
  return total;
}

/** Full project duration = max of every track's end. */
export function timelineLen(p: {
  clips: VEClip[];
  audioClips?: VEAudioClip[];
  textClips?: VETextClip[];
  imageClips?: VEImageClip[];
  overlayClips?: VEOverlayClip[];
}): number {
  let end = videoTrackLen(p.clips);
  for (const a of p.audioClips ?? []) end = Math.max(end, a.startTime + (a.trimOut - a.trimIn));
  for (const t of p.textClips ?? []) end = Math.max(end, t.startTime + t.duration);
  for (const im of p.imageClips ?? []) end = Math.max(end, im.startTime + im.duration);
  for (const ov of p.overlayClips ?? []) end = Math.max(end, ov.startTime + (ov.trimOut - ov.trimIn));
  return end;
}

/** Where each video clip starts on the timeline (crossfade-aware). */
export function clipStarts(clips: VEClip[]): number[] {
  const starts: number[] = [];
  let acc = 0;
  clips.forEach((c, i) => {
    starts.push(acc);
    const t = i > 0 && c.transition >= 0.05 ? Math.min(c.transition, clipLen(clips[i - 1]), clipLen(c)) : 0;
    acc += clipLen(c) - t;
  });
  return starts;
}

/** Largest crossfade a junction can sanely support. */
export function maxTransition(prevLen: number, thisLen: number): number {
  return Math.max(0, Math.min(prevLen, thisLen) - 0.2);
}

export function fmtTime(secs: number): string {
  const s = Math.max(0, secs);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
}
