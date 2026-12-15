// VIDEO EDITOR MODULE — thin typed wrappers over the module's own Rust
// rendering service (video_editor.rs). No shared services modified.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { VEDoneEvent, VEProbeResult, VEProgressEvent } from "./types";

export function veProbe(path: string): Promise<VEProbeResult> {
  return invoke<VEProbeResult>("ve_probe", { path });
}

function binaryToUrl(raw: unknown, mime: string): string | null {
  let bytes: Uint8Array;
  if (raw instanceof ArrayBuffer) bytes = new Uint8Array(raw);
  else if (raw instanceof Uint8Array) bytes = raw;
  else if (Array.isArray(raw)) bytes = new Uint8Array(raw);
  else return null;
  if (bytes.byteLength < 100) return null;
  return URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
}

/** Binary JPEG thumbnail — decoded to a blob URL, or null if unavailable. */
export async function veThumbnail(path: string, atSeconds: number): Promise<string | null> {
  try {
    const raw = await invoke<unknown>("ve_thumbnail", { path, atSeconds });
    return binaryToUrl(raw, "image/jpeg");
  } catch {
    return null;
  }
}

/** PNG waveform rendering of an audio file — blob URL or null. */
export async function veWaveform(path: string, width = 1024, height = 128): Promise<string | null> {
  try {
    const raw = await invoke<unknown>("ve_waveform", { path, width, height });
    return binaryToUrl(raw, "image/png");
  } catch {
    return null;
  }
}

export interface RenderClipSpec {
  path: string;
  trim_in: number;
  trim_out: number;
  volume: number;
  transition: number;
  speed: number;
  brightness: number;
  contrast: number;
  saturation: number;
  fade_in: number;
  fade_out: number;
  fade_color: string;
  effects: string[];
}

export interface RenderAudioSpec {
  path: string;
  start: number;
  trim_in: number;
  trim_out: number;
  volume: number;
  fade_in: number;
  fade_out: number;
}

export interface RenderTextSpec {
  text: string;
  start: number;
  duration: number;
  font_size: number;
  color: string;
  position: string;
  fx: number;
  fy: number;
  font_file: string;
  outline_w?: number;
  outline_color?: string;
  shadow?: boolean;
  box_enabled?: boolean;
  box_color?: string;
  box_alpha?: number;
  box_pad?: number;
}

export interface RenderImageSpec {
  path: string;
  start: number;
  duration: number;
  width_frac: number;
  position: string;
  fx: number;
  fy: number;
}

export interface RenderOverlaySpec {
  path: string;
  start: number;
  trim_in: number;
  trim_out: number;
  width_frac: number;
  fx: number;
  fy: number;
}

export function veRenderMp4(job: {
  clips: RenderClipSpec[];
  audio: RenderAudioSpec[];
  texts: RenderTextSpec[];
  images: RenderImageSpec[];
  overlays?: RenderOverlaySpec[];
  width: number;
  height: number;
  fps: number;
  crf: number;
  output_path: string;
  include_audio: boolean;
}): Promise<string> {
  return invoke<string>("ve_render_mp4", { job });
}

export function veRenderGif(job: {
  clips: RenderClipSpec[];
  texts: RenderTextSpec[];
  images: RenderImageSpec[];
  overlays?: RenderOverlaySpec[];
  width: number;
  fps: number;
  output_path: string;
  speed?: number;      // playback multiplier — 2 = twice as fast
  reverse?: boolean;   // legacy — superseded by direction
  direction?: "forward" | "reverse" | "boomerang";
  loop_mode?: number;  // 0 = infinite, -1 = play once, N = loop N extra times
}): Promise<string> {
  return invoke<string>("ve_render_gif", { job });
}

export function veCancelJob(jobId: string): Promise<void> {
  return invoke<void>("ve_cancel_job", { jobId });
}

export function onVeProgress(cb: (e: VEProgressEvent) => void): Promise<() => void> {
  return listen<VEProgressEvent>("ve-progress", (ev) => cb(ev.payload));
}

export function onVeDone(cb: (e: VEDoneEvent) => void): Promise<() => void> {
  return listen<VEDoneEvent>("ve-done", (ev) => cb(ev.payload));
}

export interface VeFont {
  name: string;
  path: string;
}

export function veListFonts(): Promise<VeFont[]> {
  return invoke<VeFont[]>("ve_list_fonts");
}
