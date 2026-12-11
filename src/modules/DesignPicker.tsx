// Lower-thirds design picker — visual swatches of every preset plus the
// Modern Church default artwork. Selection is saved per song.
import { Palette, Check } from "lucide-react";
import { LYRIC_DESIGNS, type LyricDesign } from "../workspace/lyricDesigns";

function Swatch({ design, selected }: { design: LyricDesign | null; selected: boolean }) {
  // null design = Modern Church artwork preset
  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-md border bg-gradient-to-br from-indigo-900 to-slate-800 ${
        selected ? "border-accent ring-2 ring-accent" : "border-border"
      }`}
    >
      {design === null ? (
        <>
          <img
            src="/lyrics/lyric-strip.png"
            alt=""
            className="absolute bottom-0 left-0 w-full"
            style={{ height: "45%", objectFit: "fill" }}
            draggable={false}
          />
          <div className="absolute bottom-[8%] w-full text-center text-[6px] font-bold text-white">
            Lyric line
          </div>
        </>
      ) : (
        <>
          {design.bar !== "none" && (
            <div
              className="absolute bottom-[4%]"
              style={{
                ...(design.bar === "edge"
                  ? { left: 0, right: 0 }
                  : { left: "9%", right: "9%" }),
                padding: "2px 4px",
                ...design.barStyle,
                borderRadius: design.bar === "float" ? 4 : undefined,
              }}
            >
              <div
                className="text-[6px] font-bold"
                style={{ color: design.textColor, textAlign: design.align }}
              >
                Lyric line
              </div>
            </div>
          )}
          {design.bar === "none" && (
            <div
              className="absolute bottom-[8%] w-full text-center text-[6px] font-bold"
              style={{ color: design.textColor, textShadow: design.textShadow }}
            >
              Lyric line
            </div>
          )}
        </>
      )}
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
  const options: { id: string | undefined; name: string; design: LyricDesign | null }[] = [
    { id: undefined, name: "Modern Church", design: null },
    ...LYRIC_DESIGNS.map((d) => ({ id: d.id as string | undefined, name: d.name, design: d })),
  ];
  return (
    <div className="absolute right-0 top-full z-50 mt-1 w-80 rounded-xl border border-border bg-surface-elevated p-3 shadow-2xl">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Palette className="h-3.5 w-3.5" />
        Lower-thirds design
      </div>
      <div className="grid grid-cols-3 gap-2">
        {options.map((opt) => (
          <button
            key={opt.id ?? "modern-church"}
            onClick={() => {
              onChange(opt.id);
              onClose();
            }}
            className="flex flex-col gap-1 text-left"
            title={opt.name}
          >
            <Swatch design={opt.design} selected={value === opt.id} />
            <span className="truncate text-[9px] text-muted-foreground">{opt.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
