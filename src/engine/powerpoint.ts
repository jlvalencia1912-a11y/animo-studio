// PowerPoint/PDF import pipeline. Conversion is a two-step split across the
// process boundary: LibreOffice (Rust side, headless, cross-platform) turns
// the .pptx into a PDF; pdf.js (webview side) rasterizes each page to a PNG.
// Each image becomes one full-bleed media slide — after which they are
// ordinary slides: live output, stage display current/next, remotes, all of
// it works the same as anything else in the deck.
import { invoke } from "@tauri-apps/api/core";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { blankPresentation } from "./migrate";
import { useEngineStore } from "./store";
import type { Slide } from "./types";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

async function readFileBytes(path: string): Promise<Uint8Array> {
  const data = await invoke<ArrayBuffer>("read_media_file", { path });
  return new Uint8Array(data);
}

/** Rasterize every page of a PDF into PNGs inside dir; returns the paths. */
export async function rasterizePdf(
  pdfPath: string,
  outDir: string,
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const bytes = await readFileBytes(pdfPath);
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  const paths: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    // Target ~1920px wide so projector output stays crisp.
    const base = page.getViewport({ scale: 1 });
    const scale = 1920 / base.width;
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d")!;
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png encode failed"))), "image/png"),
    );
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    const imgPath = `${outDir}/slide-${String(i).padStart(3, "0")}.png`;
    await invoke("write_import_image", { path: imgPath, data: Array.from(pngBytes) });
    paths.push(imgPath);
    onProgress?.(i, pdf.numPages);
    page.cleanup();
  }
  return paths;
}

function imageSlide(path: string, name: string): Slide {
  const base = blankPresentation().slides[0];
  const slide: Slide = {
    ...base,
    id: uid(),
    name,
    kind: "image",
    objects: base.objects.map((o) => ({ ...o })),
  };
  slide.media = {
    ...slide.media,
    enabled: true,
    visible: true,
    path,
    file: undefined,
    fileType: "image",
    autoplay: false,
    playing: false,
    loop: false,
    muted: false,
    volume: 1,
    position: { x: 0.5, y: 0.5 },
    // full-bleed: imported slides ARE the content, nothing else competes
    size: { width: 1, height: 1 },
  };
  slide.timer = { ...slide.timer, visible: false };
  slide.clock = { ...slide.clock, visible: false };
  slide.message = { ...slide.message, visible: false };
  slide.title = { ...slide.title, visible: false };
  return slide;
}

/** Build image slides from already-rasterized images and insert them as one
 *  undo step. Shared by the PowerPoint and PDF import paths. */
export function insertImageSlides(
  presentationId: string,
  imagePaths: string[],
  deckName: string,
): number {
  const slides = imagePaths.map((p, i) => imageSlide(p, `${deckName} ${i + 1}`));
  useEngineStore.getState().insertSlides(presentationId, slides);
  return slides.length;
}

/** Full PowerPoint pipeline: LibreOffice converts to PDF, pdf.js rasterizes
 *  pages, images become slides in the presentation. */
export async function importPowerPoint(
  presentationId: string,
  pptxPath: string,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const pdfPath = await invoke<string>("convert_powerpoint", { path: pptxPath });
  const outDir = pdfPath.replace(/\.pdf$/i, "");
  const images = await rasterizePdf(pdfPath, outDir, onProgress);
  const deckName =
    pptxPath
      .split("/")
      .pop()
      ?.replace(/\.(pptx?|odp)$/i, "") ?? "PowerPoint";
  return insertImageSlides(presentationId, images, deckName);
}

/** PDF import: no conversion step at all — straight to rasterizing. */
export async function importPdf(
  presentationId: string,
  pdfPath: string,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const root = await invoke<string>("app_imports_dir");
  const outDir = `${root}/pdf-${Date.now()}`;
  const images = await rasterizePdf(pdfPath, outDir, onProgress);
  const deckName =
    pdfPath
      .split("/")
      .pop()
      ?.replace(/\.pdf$/i, "") ?? "PDF";
  return insertImageSlides(presentationId, images, deckName);
}
