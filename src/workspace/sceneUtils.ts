// Shared helpers for treating an engine Slide as a renderable scene.
//
// Two coordinate conventions coexist in the timer scene model:
//  - scene elements (timer/message/title/clock/media/song): `position`+`size`,
//    CENTER-anchored normalized coords
//  - canvas objects (logo/qr/textbox): flat `x`/`y`/`width`/`height`,
//    also CENTER-anchored (rendered with translate(-50%,-50%))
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
  | "bible"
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
export function slideToPresentationState(
  slide: Slide,
  runtime?: { remainingSeconds?: number; timerState?: PresentationState["timerState"]; now?: number },
): PresentationState {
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
    remainingSeconds: runtime?.remainingSeconds ?? slide.timer.duration,
    timerState: runtime?.timerState ?? "idle",
    now: runtime?.now ?? Date.now(),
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
  if (
    slide.media.enabled &&
    slide.media.visible &&
    (slide.media.file || slide.media.path || (slide.media.fileType === "camera" && slide.media.deviceId))
  )
    out.push(centerBox("media", slide.media.fileType === "camera" ? (slide.media.deviceLabel ?? "Camera") : "Media", slide.media));
  if (slide.song.visible) out.push(centerBox("song", "Song", slide.song));
  if (slide.bible.enabled && slide.bible.visible && slide.bible.reference)
    out.push(centerBox("bible", "Scripture", slide.bible));
  for (const o of slide.objects) {
    if (!o.visible) continue;
    // CanvasObject is a union without a discriminant — infer by shape:
    // logos have a file, QR codes a value, everything else is a text box.
    // NOTE: object x/y is the CENTER (rendered with translate(-50%,-50%)).
    const label = "value" in o ? "QR code" : "file" in o ? "Logo" : "Text box";
    out.push({
      key: `object:${o.id}`,
      label,
      left: o.x - o.width / 2,
      top: o.y - o.height / 2,
      width: o.width,
      height: o.height,
    });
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
        o.id === id
          ? {
              ...o,
              x: box.left + box.width / 2,
              y: box.top + box.height / 2,
              width: box.width,
              height: box.height,
            }
          : o,
      ),
    };
  }
  const position = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const size = { width: box.width, height: box.height };
  const k = key as "timer" | "message" | "title" | "clock" | "media" | "song" | "bible";
  return { [k]: { ...slide[k], position, size } } as Partial<Slide>;
}

/** Build a slide patch that scales the font size of a text-bearing element.
 *  Fonts in the overlay renderers scale with the STAGE, not the box — so a
 *  resize gesture must scale the font value itself to feel like the text
 *  grows/shrinks with the box (ProPresenter behavior). */
export function fontScalePatch(
  slide: Slide,
  key: SceneElementKey,
  scale: number,
  startFontSize: number | null,
): Partial<Slide> {
  if (startFontSize == null) return {};
  const next = Math.max(4, Math.round(startFontSize * scale));
  if (key.startsWith("object:")) {
    const id = key.slice(7);
    return {
      objects: slide.objects.map((o) =>
        o.id === id && "fontSize" in o ? { ...o, fontSize: next } : o,
      ),
    };
  }
  const k = key as "timer" | "message" | "title" | "clock" | "media" | "song" | "bible";
  const cfg = slide[k] as unknown as { style?: { fontSize?: number } };
  if (!cfg?.style || cfg.style.fontSize == null) return {};
  return {
    [k]: { ...slide[k], style: { ...(slide[k] as never as { style: object }).style, fontSize: next } },
  } as Partial<Slide>;
}

/** Read the current font size of a text-bearing element, if it has one. */
export function elementFontSize(slide: Slide, key: SceneElementKey): number | null {
  if (key.startsWith("object:")) {
    const o = slide.objects.find((x) => x.id === key.slice(7));
    return o && "fontSize" in o ? o.fontSize : null;
  }
  const cfg = slide[key as "timer"] as unknown as { style?: { fontSize?: number } };
  return cfg?.style?.fontSize ?? null;
}

/** Read the text of a text-bearing element (title/message/text box object),
 *  or null when the element carries no editable text. */
export function elementText(slide: Slide, key: SceneElementKey): string | null {
  if (key.startsWith("object:")) {
    const o = slide.objects.find((x) => x.id === key.slice(7));
    if (o && !("value" in o) && !("file" in o) && "text" in o) {
      return (o as { text: string }).text;
    }
    return null;
  }
  if (key === "title" || key === "message") {
    return (slide[key] as unknown as { text?: string }).text ?? "";
  }
  return null;
}

/** Build a slide patch replacing the text of a text-bearing element. */
export function textPatch(slide: Slide, key: SceneElementKey, text: string): Partial<Slide> {
  if (key.startsWith("object:")) {
    const id = key.slice(7);
    return {
      objects: slide.objects.map((o) =>
        o.id === id && "text" in o ? ({ ...o, text } as typeof o) : o,
      ),
    };
  }
  if (key === "title" || key === "message") {
    return { [key]: { ...slide[key], text } } as Partial<Slide>;
  }
  return {};
}
