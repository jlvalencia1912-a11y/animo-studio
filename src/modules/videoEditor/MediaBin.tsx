// VIDEO EDITOR MODULE — media bin. Resizable + collapsible left panel:
// videos, audio, and images — imported or browsed from the Media Library
// (read-only, no modification of anything). Drag items straight onto the
// timeline, or click + to append.
import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from "@tauri-apps/api/core";
import { ChevronDown, ChevronRight, FileAudio, FileImage, Film, FolderOpen, Import, Music, Plus, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../../store";
import { isAudioPath, isVideoPath } from "../../types";

const IMAGE_EXTS = ["png", "jpg", "jpeg", "webp", "bmp", "gif"];
const isImagePath = (p: string) => IMAGE_EXTS.includes(p.split(".").pop()?.toLowerCase() ?? "");
import { useEditorStore } from "./editorStore";
import { veProbe, veThumbnail } from "./ffmpegApi";
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, fmtTime } from "./types";


/** Color identity per media kind — matches the timeline track colors. */
const KIND = {
  video: { rgb: "167 139 250", text: "text-violet-400", ring: "hover:ring-violet-400/50", chip: "bg-violet-500", label: "video" },
  audio: { rgb: "16 185 129", text: "text-emerald-400", ring: "hover:ring-emerald-400/50", chip: "bg-emerald-500", label: "audio" },
  image: { rgb: "14 165 233", text: "text-sky-400", ring: "hover:ring-sky-400/50", chip: "bg-sky-500", label: "image" },
} as const;

function kindIcon(k: BinItem["kind"], cls = "h-4 w-4") {
  return k === "video" ? <Film className={cls} /> : k === "audio" ? <FileAudio className={cls} /> : <FileImage className={cls} />;
}

/** Shared media card — colorful, playful, informative. */
function MediaCard({
  item, onAdd, onRemove,
}: {
  item: BinItem; onAdd: () => void; onRemove?: () => void;
}) {
  const k = KIND[item.kind];
  const [imgSrc] = useState(() => (item.kind === "image" ? convertFileSrc(item.path) : null));
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/ve-bin", JSON.stringify({ path: item.path, kind: item.kind, duration: item.duration, fileName: item.fileName }));
        e.dataTransfer.effectAllowed = "copy";
      }}
      className={`group relative cursor-grab rounded-xl bg-black/[0.04] p-1.5 ring-1 ring-black/5 transition-all duration-150 hover:-translate-y-0.5 hover:bg-black/[0.06] hover:shadow-lg hover:ring-2 active:cursor-grabbing active:scale-[0.98] dark:bg-white/[0.04] dark:ring-white/5 dark:hover:bg-white/[0.07] ${k.ring}`}
      title={`${item.fileName}\n${item.kind}${item.duration ? ` · ${fmtTime(item.duration)}` : ""}\ndrag onto the timeline, or click +`}
    >
      <div className="flex items-center gap-2">
        {/* thumbnail with type chip + duration badge */}
        <div className="relative h-11 w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-black/60 shadow-inner">
          {item.thumb ? (
            <img src={item.thumb} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : imgSrc ? (
            <img src={imgSrc} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            <div className={`flex h-full w-full items-center justify-center ${k.text} opacity-70`}>
              {kindIcon(item.kind)}
            </div>
          )}
          <span className={`absolute left-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-md ${k.chip} text-white shadow`}>
            {kindIcon(item.kind, "h-2.5 w-2.5")}
          </span>
          {item.probing ? (
            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 font-mono text-[8px] tabular-nums text-white/80">
              ···
            </span>
          ) : item.duration > 0 ? (
            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 font-mono text-[8px] tabular-nums text-white/90">
              {fmtTime(item.duration)}
            </span>
          ) : null}
        </div>

        {/* name + type */}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-medium leading-tight text-foreground">{item.fileName}</div>
          <div className={`mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] ${k.text}`}>
            {k.label}
          </div>
        </div>

        {/* actions */}
        <div className="flex shrink-0 flex-col gap-0.5 opacity-0 transition group-hover:opacity-100">
          <button
            onClick={onAdd}
            className={`flex h-5 w-5 items-center justify-center rounded-md ${k.chip} text-white shadow transition hover:scale-110 active:scale-95`}
            title="Add to timeline at playhead"
          >
            <Plus className="h-3 w-3" />
          </button>
          {onRemove && (
            <button
              onClick={onRemove}
              className="flex h-5 w-5 items-center justify-center rounded-md bg-black/10 text-muted-foreground transition hover:scale-110 hover:bg-red-500 hover:text-white active:scale-95 dark:bg-white/10"
              title="Remove from bin (file on disk is NOT deleted)"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface BinItem {
  path: string;
  fileName: string;
  kind: "video" | "audio" | "image";
  duration: number;
  thumb: string | null;
  probing: boolean;
}

function kindOf(path: string): "video" | "audio" | "image" | null {
  if (isVideoPath(path)) return "video";
  if (isAudioPath(path)) return "audio";
  if (isImagePath(path)) return "image";
  return null;
}

export function probeDuration(path: string): Promise<number> {
  return veProbe(path).then((p) => (p.error ? 0 : p.duration));
}

export function MediaBin() {
  const activeProjectId = useEditorStore((s) => s.activeProjectId);
  const addClips = useEditorStore((s) => s.addClips);
  const addAudioClip = useEditorStore((s) => s.addAudioClip);
  const addImageClip = useEditorStore((s) => s.addImageClip);
  const playhead = useEditorStore((s) => s.playhead);
  const libraryMedia = useAppStore(
    useShallow((s) =>
      s.tracks.filter((t) => (isVideoPath(t.path) || isAudioPath(t.path) || isImagePath(t.path)) && !t.missing),
    ),
  );

  const [items, setItems] = useState<BinItem[]>([]);
  const [width, setWidth] = useState(224);
  const [collapsed, setCollapsed] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const resizing = useRef(false);

  const ingest = (paths: string[]) => {
    const fresh: BinItem[] = paths
      .map((p) => ({ kind: kindOf(p), path: p }))
      .filter((x): x is { kind: "video" | "audio" | "image"; path: string } => x.kind !== null)
      .map((x) => ({
        path: x.path,
        fileName: x.path.split(/[\\/]/).pop() ?? x.path,
        kind: x.kind,
        duration: 0,
        thumb: null,
        probing: x.kind !== "image",
      }));
    if (!fresh.length) return;
    setItems((cur) => {
      const existing = new Set(cur.map((i) => i.path));
      return [...cur, ...fresh.filter((f) => !existing.has(f.path))];
    });
    for (const f of fresh) {
      if (f.kind === "image") continue;
      veProbe(f.path).then((probe) => {
        setItems((cur) =>
          cur.map((i) => (i.path === f.path ? { ...i, duration: probe.duration, probing: false } : i)),
        );
      });
      if (f.kind === "video") {
        veThumbnail(f.path, 0.5).then((thumb) => {
          setItems((cur) => cur.map((i) => (i.path === f.path ? { ...i, thumb } : i)));
        });
      }
    }
  };

  const importFiles = async () => {
    const picked = await open({
      multiple: true,
      filters: [
        { name: "Media", extensions: [...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS, ...IMAGE_EXTENSIONS] },
      ],
    });
    if (picked) ingest(Array.isArray(picked) ? picked : [picked]);
  };

  /** Append the item at the current insertion point of its track. */
  const addToTimeline = async (item: BinItem) => {
    if (!activeProjectId) return;
    if (item.kind === "video") {
      const probe = await veProbe(item.path);
      if (probe.error || probe.duration <= 0) return;
      addClips([
        {
          sourcePath: item.path,
          fileName: item.fileName,
          duration: probe.duration,
          width: probe.width,
          height: probe.height,
          fps: probe.fps,
          hasAudio: probe.has_audio,
          trimIn: 0,
          trimOut: probe.duration,
          volume: 1,
          transition: 0,
          speed: 1,
          brightness: 0,
          contrast: 1,
          saturation: 1,
          fadeIn: 0,
          fadeOut: 0,
          fadeColor: "black",
          effects: [],
        },
      ]);
    } else if (item.kind === "audio") {
      const dur = item.duration || (await probeDuration(item.path));
      if (dur <= 0) return;
      addAudioClip({
        sourcePath: item.path,
        fileName: item.fileName,
        duration: dur,
        startTime: playhead,
        trimIn: 0,
        trimOut: dur,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
      });
    } else {
      addImageClip({
        sourcePath: item.path,
        fileName: item.fileName,
        startTime: playhead,
        duration: 4,
        widthFrac: 0.25,
        position: "center",
        fx: 0.5,
        fy: 0.5,
        hidden: false,
      });
    }
  };

  // drag-to-resize handle
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    resizing.current = true;
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      if (!resizing.current) return;
      setWidth(Math.max(160, Math.min(400, startW + ev.clientX - startX)));
    };
    const onUp = () => {
      resizing.current = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (collapsed) {
    return (
      <div className="flex w-9 shrink-0 flex-col items-center gap-2 border-r border-border bg-surface py-2">
        <button
          onClick={() => setCollapsed(false)}
          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-purple-500/15 hover:text-purple-400"
          title="Open media panel"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm">
          <Film className="h-3 w-3" />
        </span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground" style={{ writingMode: "vertical-rl" }}>
          media
        </span>
      </div>
    );
  }

  const renderItem = (item: BinItem) => (
    <MediaCard
      key={item.path}
      item={item}
      onAdd={() => addToTimeline(item)}
      onRemove={() => setItems((cur) => cur.filter((x) => x.path !== item.path))}
    />
  );

  return (
    <div className="relative flex h-full shrink-0 flex-col border-r border-border bg-surface" style={{ width }}>
      <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
        <span className="flex h-4 w-4 items-center justify-center rounded-md bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm">
          <Film className="h-2.5 w-2.5" />
        </span>
        <span className="flex-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          media
        </span>
        {items.length > 0 && !libraryOpen && (
          <span className="rounded-full bg-purple-500/15 px-1.5 py-0.5 font-mono text-[8px] font-bold tabular-nums text-purple-400">
            {items.length}
          </span>
        )}
        <button onClick={() => setCollapsed(true)} className="rounded-md p-1 text-muted-foreground transition hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10" title="Collapse panel">
          <ChevronDown className="h-3 w-3 rotate-90" />
        </button>
      </div>
      <div className="flex flex-col gap-1.5 border-b border-border p-2">
        <button
          onClick={importFiles}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-violet-500 to-purple-600 px-2 py-2 text-[11px] font-bold text-white shadow-md transition hover:-translate-y-px hover:shadow-lg hover:brightness-110 active:translate-y-0 active:scale-[0.98]"
        >
          <Import className="h-3.5 w-3.5" /> Import media
        </button>
        <button
          onClick={() => setLibraryOpen((v) => !v)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[10px] font-semibold transition active:scale-[0.98] ${
            libraryOpen
              ? "border-purple-400/40 bg-purple-500/15 text-purple-400 shadow-sm"
              : "border-black/10 bg-black/[0.04] text-foreground/80 hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" /> Media Library {libraryOpen ? "▾" : "▸"}
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
        {libraryOpen &&
          libraryMedia.map((t) => (
            <LibraryRow key={t.id} path={t.path} title={t.title} duration={t.durationSeconds ?? 0} onAdd={addToTimeline} />
          ))}
        {!libraryOpen && items.length === 0 && (
          <div className="rounded-xl border-2 border-dashed border-purple-400/25 bg-purple-500/[0.04] p-4 text-center">
            <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/20 to-purple-600/20">
              <Music className="h-4 w-4 text-purple-400" />
            </div>
            <div className="text-[10px] font-semibold text-foreground/70">Your bin is empty</div>
            <div className="mt-0.5 text-[9px] leading-relaxed text-muted-foreground">
              Import videos, audio, or images — then drag them onto the timeline
            </div>
          </div>
        )}
        {!libraryOpen && items.map(renderItem)}
      </div>

      {/* resize handle */}
      <div
        onPointerDown={startResize}
        className="absolute inset-y-0 right-0 w-1 cursor-ew-resize hover:bg-accent/40"
        title="Drag to resize panel"
      />
    </div>
  );
}

function LibraryRow({
  path,
  title,
  duration,
  onAdd,
}: {
  path: string;
  title: string;
  duration: number;
  onAdd: (item: BinItem) => void;
}) {
  const [thumb, setThumb] = useState<string | null>(null);
  const kind = kindOf(path) ?? "video";
  useEffect(() => {
    if (kind !== "video") return;
    let live = true;
    veThumbnail(path, 0.5).then((t) => {
      if (live && t) setThumb(t);
    });
    return () => {
      live = false;
    };
  }, [path, kind]);
  return (
    <MediaCard
      item={{ path, fileName: title || path.split(/[\\/]/).pop() || path, kind, duration, thumb, probing: false }}
      onAdd={() => onAdd({ path, fileName: title || path, kind, duration, thumb: null, probing: false })}
    />
  );
}
