import { useMemo, useRef, useState } from "react";
import {
  Plus,
  Copy,
  Trash2,
  Star,
  Download,
  Upload,
  Sparkles,
  ChevronUp,
  ChevronDown,
  FileText,
  Image,
  Video,
  Music,
  BookOpen,
  ListMusic,
  Timer,
  Megaphone,
  LayoutGrid,
} from "lucide-react";
import { useEngineStore } from "../engine/store";
import type { Presentation, SlideKind } from "../engine/types";

const KIND_META: Record<SlideKind, { label: string; icon: typeof FileText }> = {
  custom: { label: "Custom", icon: LayoutGrid },
  text: { label: "Text", icon: FileText },
  image: { label: "Image", icon: Image },
  video: { label: "Video", icon: Video },
  audio: { label: "Audio", icon: Music },
  bible: { label: "Scripture", icon: BookOpen },
  song: { label: "Song", icon: ListMusic },
  timer: { label: "Timer", icon: Timer },
  announcement: { label: "Announcement", icon: Megaphone },
};

function SlideRow({
  presentation,
  index,
}: {
  presentation: Presentation;
  index: number;
}) {
  const slide = presentation.slides[index];
  const { selectedSlideId, setSelectedSlide, duplicateSlide, deleteSlide, reorderSlides } =
    useEngineStore();
  const selected = selectedSlideId === slide.id;
  const meta = KIND_META[slide.kind];
  const Icon = meta.icon;
  const last = index === presentation.slides.length - 1;

  return (
    <div
      onClick={() => setSelectedSlide(slide.id)}
      className={`group flex items-center gap-3 rounded-lg border px-3 py-2 transition cursor-pointer ${
        selected
          ? "border-accent bg-accent/10"
          : "border-border bg-surface hover:bg-surface-hover"
      }`}
    >
      <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
        {index + 1}
      </span>
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-elevated">
        <Icon className="h-4 w-4 text-accent" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-foreground">
          {slide.name || `${meta.label} slide`}
        </div>
        <div className="text-[11px] text-muted-foreground">{meta.label}</div>
      </div>
      <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
        <button
          title="Move up"
          disabled={index === 0}
          onClick={(e) => {
            e.stopPropagation();
            reorderSlides(presentation.id, index, index - 1);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-surface-elevated hover:text-foreground disabled:opacity-30"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          title="Move down"
          disabled={last}
          onClick={(e) => {
            e.stopPropagation();
            reorderSlides(presentation.id, index, index + 1);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-surface-elevated hover:text-foreground disabled:opacity-30"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          title="Duplicate slide"
          onClick={(e) => {
            e.stopPropagation();
            duplicateSlide(presentation.id, slide.id);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          title="Delete slide"
          disabled={presentation.slides.length <= 1}
          onClick={(e) => {
            e.stopPropagation();
            deleteSlide(presentation.id, slide.id);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-danger/20 hover:text-danger disabled:opacity-30"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/** Present module home (Milestone A): presentation library management +
 *  basic slide sequence editing. The full workspace (canvas editor,
 *  inspector, live output) lands in Milestones B/C. */
export function PresentHome() {
  const {
    presentations,
    activePresentationId,
    setActivePresentation,
    createPresentation,
    duplicatePresentation,
    renamePresentation,
    deletePresentation,
    toggleFavorite,
    importPresentationJson,
    exportPresentationJson,
    importTimerPresets,
    seeded,
    addSlide,
  } = useEngineStore();

  const [search, setSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? presentations.filter((p) => p.name.toLowerCase().includes(q))
      : presentations;
    return [...list].sort(
      (a, b) =>
        Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt,
    );
  }, [presentations, search]);

  const active = presentations.find((p) => p.id === activePresentationId) ?? null;

  const commitRename = () => {
    if (renamingId) renamePresentation(renamingId, renameText);
    setRenamingId(null);
  };

  const exportOne = (id: string, name: string) => {
    const json = exportPresentationJson(id);
    if (!json) return;
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[^\w\d]+/g, "-")}.animopresentation`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-0 flex-1">
      {/* Library column */}
      <div className="flex w-72 shrink-0 flex-col border-r border-border bg-surface">
        <div className="flex items-center gap-2 border-b border-border p-3">
          <button
            onClick={() => createPresentation()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> New presentation
          </button>
          <button
            title="Import presentation file"
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
          >
            <Upload className="h-4 w-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".animopresentation,.json,application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) importPresentationJson(await f.text());
              e.target.value = "";
            }}
          />
        </div>
        <div className="border-b border-border p-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search presentations…"
            className="w-full rounded-lg border border-border bg-surface-elevated px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        {!seeded && (
          <button
            onClick={() => importTimerPresets()}
            className="mx-3 mt-2 flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-left text-xs text-accent transition hover:bg-accent/20"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            Import your timer presets as presentations
          </button>
        )}

        <div className="flex-1 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <div className="p-4 text-center text-xs text-muted-foreground">
              No presentations yet. Create one to get started.
            </div>
          )}
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => setActivePresentation(p.id)}
              className={`group mb-1 flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 transition ${
                p.id === activePresentationId
                  ? "bg-accent/15 text-foreground"
                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              }`}
            >
              {renamingId === p.id ? (
                <input
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setRenamingId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="min-w-0 flex-1 rounded border border-accent bg-surface px-1.5 py-0.5 text-sm text-foreground focus:outline-none"
                />
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {p.slides.length} slide{p.slides.length === 1 ? "" : "s"} ·{" "}
                    {new Date(p.updatedAt).toLocaleDateString()}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                <button
                  title={p.favorite ? "Unfavorite" : "Favorite"}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(p.id);
                  }}
                  className={`rounded p-1 hover:bg-surface-elevated ${p.favorite ? "text-warning" : ""}`}
                >
                  <Star className={`h-3.5 w-3.5 ${p.favorite ? "fill-current" : ""}`} />
                </button>
                <button
                  title="Rename"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenamingId(p.id);
                    setRenameText(p.name);
                  }}
                  className="rounded p-1 text-[10px] font-semibold hover:bg-surface-elevated"
                >
                  Ab
                </button>
                <button
                  title="Duplicate"
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicatePresentation(p.id);
                  }}
                  className="rounded p-1 hover:bg-surface-elevated"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  title="Export"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportOne(p.id, p.name);
                  }}
                  className="rounded p-1 hover:bg-surface-elevated"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Delete "${p.name}"? This cannot be undone.`))
                      deletePresentation(p.id);
                  }}
                  className="rounded p-1 hover:bg-danger/20 hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detail column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {active ? (
          <>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-foreground">
                  {active.name}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {active.slides.length} slide{active.slides.length === 1 ? "" : "s"} in sequence
                </p>
              </div>
              <button
                onClick={() => addSlide(active.id, useEngineStore.getState().selectedSlideId ?? undefined)}
                className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-surface-hover hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" /> Add slide
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <div className="flex flex-col gap-1.5">
                {active.slides.map((_, i) => (
                  <SlideRow key={active.slides[i].id} presentation={active} index={i} />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center">
            <div>
              <MonitorPlayIcon />
              <p className="mt-3 text-sm text-muted-foreground">
                Select a presentation, or create a new one.
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground/70">
                The full slide workspace arrives in the next milestone.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MonitorPlayIcon() {
  return (
    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-elevated">
      <LayoutGrid className="h-8 w-8 text-muted-foreground" />
    </div>
  );
}
