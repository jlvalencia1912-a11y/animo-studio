// Lower-thirds design picker — builtin artwork + CSS presets + the user's
// own imported designs. Custom designs are full-stage transparent PNGs
// conforming to the layout spec; at import time the text zone is sampled
// for brightness so lyric text renders dark-on-light or light-on-dark
// automatically.
import { useState } from "react";
import { Palette, Check, Plus, Trash2 } from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from "@tauri-apps/api/core";
import { LYRIC_DESIGNS, type LyricDesign } from "../workspace/lyricDesigns";
import { useEngineStore } from "../engine/store";

/** Sample the spec text zone (x 0.3–0.7, y 0.86–0.93) and decide whether
 *  lyric text should be dark. Alpha-weighted luminance over a threshold
 *  means the artwork's bar is light. */
async function sampleTextDark(imagePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(false);
        ctx.drawImage(img, 0, 0);
        const w = canvas.width;
        const h = canvas.height;
        const data = ctx.getImageData(w * 0.3, h * 0.86, w * 0.4, h * 0.07).data;
        let lum = 0;
        let weight = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3] / 255;
          lum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a;
          weight += a;
        }
        if (!weight) return resolve(false);
        resolve(lum / weight > 140);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = convertFileSrc(imagePath);
  });
}

function SwatchImg({ src, selected }: { src: string; selected: boolean }) {
  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-md border bg-gradient-to-br from-indigo-900 to-slate-800 ${
        selected ? "border-accent ring-2 ring-accent" : "border-border"
      }`}
    >
      <img src={src} alt="" className="absolute inset-0 h-full w-full object-fill" draggable={false} />
      {selected && (
        <div className="absolute right-0.5 top-0.5 rounded-full bg-accent p-0.5">
          <Check className="h-2 w-2 text-accent-foreground" />
        </div>
      )}
    </div>
  );
}

function CssSwatch({ design, selected }: { design: LyricDesign; selected: boolean }) {
  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-md border bg-gradient-to-br from-indigo-900 to-slate-800 ${
        selected ? "border-accent ring-2 ring-accent" : "border-border"
      }`}
    >
      <div
        className="absolute bottom-0"
        style={{
          left: 0,
          right: 0,
          padding: "2px 4px",
          ...design.barStyle,
          borderTopWidth: design.barStyle.borderTop ? 1 : undefined,
        }}
      >
        <div className="text-[6px] font-bold" style={{ color: design.textColor, textAlign: design.align }}>
          Lyric line
        </div>
      </div>
      {selected && (
        <div className="absolute right-0.5 top-0.5 rounded-full bg-accent p-0.5">
          <Check className="h-2 w-2 text-accent-foreground" />
        </div>
      )}
    </div>
  );
}

export function DesignPicker({
  value,
  onChange,
  onClose,
}: {
  value: string | undefined;
  onChange: (design: string | undefined) => void;
  onClose: () => void;
}) {
  const customDesigns = useEngineStore((s) => s.customDesigns);
  const addCustomDesign = useEngineStore((s) => s.addCustomDesign);
  const removeCustomDesign = useEngineStore((s) => s.removeCustomDesign);
  const [importing, setImporting] = useState(false);

  const importDesign = async () => {
    const picked = await open({
      multiple: false,
      filters: [{ name: "Banner artwork", extensions: ["png"] }],
    });
    if (!picked || typeof picked !== "string") return;
    setImporting(true);
    try {
      const textDark = await sampleTextDark(picked);
      const name = picked.split(/[\\/]/).pop()?.replace(/\.png$/i, "") ?? "Custom design";
      const id = addCustomDesign({ name, path: picked, textDark });
      onChange(`custom:${id}`);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="absolute right-0 top-full z-50 mt-1 w-96 rounded-xl border border-border bg-surface-elevated p-3 shadow-2xl">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Palette className="h-3.5 w-3.5" />
        Lower-thirds design
      </div>
      <div className="grid grid-cols-3 gap-2">
        {/* main banner — the default */}
        <button onClick={() => { onChange(undefined); onClose(); }} className="flex flex-col gap-1 text-left" title="Main banner (default)">
          <SwatchImg src="/lyrics/banner-main.png" selected={!value} />
          <span className="truncate text-[9px] text-muted-foreground">Main banner</span>
        </button>
        {/* legacy artwork */}
        <button onClick={() => { onChange("modern-church"); onClose(); }} className="flex flex-col gap-1 text-left" title="Modern Church">
          <div className={`relative aspect-video w-full overflow-hidden rounded-md border bg-gradient-to-br from-indigo-900 to-slate-800 ${value === "modern-church" ? "border-accent ring-2 ring-accent" : "border-border"}`}>
            <img src="/lyrics/lyric-strip.png" alt="" className="absolute bottom-0 left-0 w-full" style={{ height: "45%", objectFit: "fill" }} draggable={false} />
            {value === "modern-church" && (
              <div className="absolute right-0.5 top-0.5 rounded-full bg-accent p-0.5">
                <Check className="h-2 w-2 text-accent-foreground" />
              </div>
            )}
          </div>
          <span className="truncate text-[9px] text-muted-foreground">Modern Church</span>
        </button>
        {LYRIC_DESIGNS.map((d) => (
          <button key={d.id} onClick={() => { onChange(d.id); onClose(); }} className="flex flex-col gap-1 text-left" title={d.name}>
            <CssSwatch design={d} selected={value === d.id} />
            <span className="truncate text-[9px] text-muted-foreground">{d.name}</span>
          </button>
        ))}
        {customDesigns.map((cd) => (
          <div key={cd.id} className="group relative flex flex-col gap-1">
            <button onClick={() => { onChange(`custom:${cd.id}`); onClose(); }} className="text-left" title={cd.name}>
              <SwatchImg src={convertFileSrc(cd.path)} selected={value === `custom:${cd.id}`} />
              <span className="truncate text-[9px] text-muted-foreground">{cd.name}</span>
            </button>
            <button
              onClick={() => removeCustomDesign(cd.id)}
              title="Remove this design"
              className="absolute right-0 top-0 hidden rounded bg-danger/90 p-0.5 text-white group-hover:block"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          </div>
        ))}
        {/* import */}
        <button
          onClick={importDesign}
          disabled={importing}
          className="flex flex-col gap-1 text-left"
          title="Import your own banner — 1920×1080 transparent PNG, full-stage overlay"
        >
          <div className="flex aspect-video w-full items-center justify-center rounded-md border border-dashed border-border text-muted-foreground transition hover:border-accent hover:text-accent">
            <Plus className="h-4 w-4" />
          </div>
          <span className="truncate text-[9px] text-muted-foreground">{importing ? "Importing…" : "Import design…"}</span>
        </button>
      </div>
      <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
        Custom art: 1920×1080 transparent PNG covering the whole frame. Text zone:
        centered strip at the bottom · badge circle: top-right.
      </p>
    </div>
  );
}
