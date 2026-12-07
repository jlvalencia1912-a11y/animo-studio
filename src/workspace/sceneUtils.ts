// Shared helpers for treating an engine Slide as a renderable scene.
//
// Two coordinate conventions coexist in the timer scene model:
//  - scene elements (timer/message/title/clock/media/song): `position`+`size`,
//    CENTER-anchored normalized coords
//  - canvas objects (logo/qr/textbox): flat `x`/`y`/`width`/`height`,
//    TOP-LEFT-anchored normalized coords
// The editor normalizes everything to top-left boxes and converts back on write.
import type { PresentationState } from "../timer/types";
import type { Slide } from "../engine/types";

export type SceneElementKey =
  | "timer"
  | "message"
  | "title"
  | "clock"
  | "media"
  | "song"
  | `object:${string}`;

/** Uniform editor box: normalized, top-left anchored. */
export interface ElementBox {
  key: SceneElementKey;
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Adapt a slide to the PresentationState shape the existing renderers expect. */
export function slideToPresentationState(slide: Slide): PresentationState {
  return {
    presetId: slide.id,
    timer: slide.timer,
    message: slide.message,
    title: slide.title,
    background: slide.background,
    media: slide.media,
    clock: slide.clock,
    bible: slide.bible,
    song: slide.song,
    objects: slide.objects,
    remainingSeconds: slide.timer.duration,
    timerState: "idle",
    now: Date.now(),
  };
}

function centerBox(key: SceneElementKey, label: string, cfg: { position: { x: number; y: number }; size: { width: number; height: number } }): ElementBox {
  return {
    key,
    label,
    left: cfg.position.x - cfg.size.width / 2,
    top: cfg.position.y - cfg.size.height / 2,
    width: cfg.size.width,
    height: cfg.size.height,
  };
}

/** Compute the selectable element boxes for a slide. */
export function sceneElements(slide: Slide): ElementBox[] {
  const out: ElementBox[] = [];
  if (slide.timer.visible) out.push(centerBox("timer", "Timer", slide.timer));
  if (slide.title.visible) out.push(centerBox("title", "Title", slide.title));
  if (slide.message.visible) out.push(centerBox("message", "Message", slide.message));
  if (slide.clock.enabled && slide.clock.visible) out.push(centerBox("clock", "Clock", slide.clock));
  if (slide.media.enabled && slide.media.visible && (slide.media.file || slide.media.path))
    out.push(centerBox("media", "Media", slide.media));
  if (slide.song.visible) out.push(centerBox("song", "Song", slide.song));
  for (const o of slide.objects) {
    if (!o.visible) continue;
    // CanvasObject is a union without a discriminant — infer by shape:
    // logos have a file, QR codes a value, everything else is a text box.
    const label = "value" in o ? "QR code" : "file" in o ? "Logo" : "Text box";
    out.push({ key: `object:${o.id}`, label, left: o.x, top: o.y, width: o.width, height: o.height });
  }
  return out;
}

/** Read one element's box (uniform top-left model). */
export function elementBox(slide: Slide, key: SceneElementKey): ElementBox | null {
  return sceneElements(slide).find((b) => b.key === key) ?? null;
}

/** Build a slide patch that moves/resizes one element. Input in uniform
 *  top-left normalized coords; converts to the element's native convention. */
export function boxPatch(
  slide: Slide,
  key: SceneElementKey,
  box: { left: number; top: number; width: number; height: number },
): Partial<Slide> {
  if (key.startsWith("object:")) {
    const id = key.slice(7);
    return {
      objects: slide.objects.map((o) =>
        o.id === id ? { ...o, x: box.left, y: box.top, width: box.width, height: box.height } : o,
      ),
    };
  }
  const position = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const size = { width: box.width, height: box.height };
  const k = key as "timer" | "message" | "title" | "clock" | "media" | "song";
  return { [k]: { ...slide[k], position, size } } as Partial<Slide>;
}
