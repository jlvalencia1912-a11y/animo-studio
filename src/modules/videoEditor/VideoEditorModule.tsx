// VIDEO EDITOR MODULE — root component. Fully isolated editing workspace:
// top toolbar, resizable media panel, preview monitor with playback bar,
// contextual inspector, multi-track timeline. Reads from the Media Library
// through established interfaces; exports back into it the same way.
import { Component, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  Clapperboard, FilePlus2, Film, FolderOpen, Pencil, Redo2, Save, Trash2, Undo2,
} from "lucide-react";
import { useEditorStore, useActiveProject } from "./editorStore";
import { MediaBin } from "./MediaBin";
import { PreviewPlayer } from "./PreviewPlayer";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { ExportDialog } from "./ExportDialog";

/** Module-local error boundary — a fault in the editor must NEVER take
 *  down the rest of Animo Studio. Shows the error and a reset button. */
class EditorErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="text-sm font-medium text-red-400">
            The Video Editor hit an error — the rest of Animo Studio is unaffected.
          </div>
          <pre className="max-w-xl overflow-auto rounded-lg border border-border bg-surface p-3 text-left font-mono text-[10px] text-muted-foreground">
            {String(this.state.error?.message ?? this.state.error)}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function VideoEditorModule() {
  const projects = useEditorStore((s) => s.projects);
  const newProject = useEditorStore((s) => s.newProject);
  const openProject = useEditorStore((s) => s.openProject);
  const renameProject = useEditorStore((s) => s.renameProject);
  const deleteProject = useEditorStore((s) => s.deleteProject);
  const saveProject = useEditorStore((s) => s.saveProject);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const selected = useEditorStore((s) => s.selected);
  const splitClip = useEditorStore((s) => s.splitClip);
  const playhead = useEditorStore((s) => s.playhead);
  const setPlaying = useEditorStore((s) => s.setPlaying);
  const playing = useEditorStore((s) => s.playing);
  const seek = useEditorStore((s) => s.seek);
  const project = useActiveProject();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [exporting, setExporting] = useState<null | "mp4" | "gif">(null);
  const [timelineH, setTimelineH] = useState(280);

  // Auto-create a first project so the module is never a dead end.
  useEffect(() => {
    if (projects.length === 0) newProject();
    else if (!project) openProject(projects[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects.length]);

  // keyboard shortcuts — scoped to when the editor is on screen (this
  // component only renders then).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying(!playing);
      } else if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey) {
        if (selected?.kind === "video") {
          e.preventDefault();
          splitClip(selected.id, playhead);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seek(Math.max(0, playhead - (e.shiftKey ? 1 : 1 / 30)));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seek(playhead + (e.shiftKey ? 1 : 1 / 30));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, playing, setPlaying, selected, splitClip, playhead, seek]);

  // vertical splitter between preview and timeline
  const startSplit = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const orig = timelineH;
    const onMove = (ev: PointerEvent) => {
      setTimelineH(Math.max(180, Math.min(520, orig - (ev.clientY - startY))));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const clips = project?.clips ?? [];

  return (
    <EditorErrorBoundary>
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      {/* ===== TOP TOOLBAR ===== */}
      <div className="flex shrink-0 items-center gap-2 border-b border-white/10 bg-surface/95 px-3 py-2 backdrop-blur">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-purple-500/30">
          <Clapperboard className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-bold tracking-tight text-foreground">Video Editor</span>
        <span className="hidden rounded-full bg-emerald-500/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-500 xl:inline" title="Editing never modifies your source files">
          non-destructive
        </span>
        <span className="w-2" />

        {project && !renaming && (
          <button
            onClick={() => {
              setNameDraft(project.name);
              setRenaming(true);
            }}
            className="group flex items-center gap-1.5 rounded-xl border border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-foreground shadow-sm transition hover:-translate-y-px hover:bg-black/[0.08] hover:shadow active:translate-y-0 active:scale-[0.98] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            title="Rename project"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
            {project.name}
            <Pencil className="h-3 w-3 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
          </button>
        )}
        {renaming && project && (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              if (nameDraft.trim()) renameProject(project.id, nameDraft.trim());
              setRenaming(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") setRenaming(false);
            }}
            className="rounded-md border border-accent bg-surface px-2 py-1 text-[11px] text-foreground outline-none"
          />
        )}

        <div className="relative">
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm transition active:scale-[0.98] ${
              pickerOpen
                ? "border-violet-400/40 bg-violet-500/15 text-violet-400"
                : "border-black/10 bg-black/[0.04] text-foreground hover:-translate-y-px hover:bg-black/[0.08] hover:shadow dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" /> Projects
          </button>
          {pickerOpen && (
            <div className="absolute left-0 top-full z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-black/10 bg-surface/95 shadow-2xl backdrop-blur-xl dark:border-white/10">
              <div className="max-h-56 overflow-y-auto p-1">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] ${
                      p.id === project?.id ? "bg-violet-500/15 text-violet-400" : "text-foreground hover:bg-black/5 dark:hover:bg-white/5"
                    }`}
                  >
                    <button
                      className="flex-1 truncate text-left"
                      onClick={() => {
                        openProject(p.id);
                        setPickerOpen(false);
                      }}
                    >
                      {p.name}
                      <span className="ml-1 text-[9px] text-muted-foreground">
                        {p.clips.length} clip{p.clips.length === 1 ? "" : "s"}
                      </span>
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Delete project "${p.name}"? Source videos are NOT affected.`)) {
                          deleteProject(p.id);
                        }
                      }}
                      className="rounded p-0.5 text-muted-foreground hover:text-red-400"
                      title="Delete project (source videos unaffected)"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                onClick={() => {
                  newProject();
                  setPickerOpen(false);
                }}
                className="flex w-full items-center gap-1.5 border-t border-black/10 px-3 py-2 text-[11px] font-semibold text-violet-400 transition hover:bg-violet-500/10 dark:border-white/10"
              >
                <FilePlus2 className="h-3 w-3" /> New project
              </button>
            </div>
          )}
        </div>

        <button
          onClick={saveProject}
          className="flex items-center gap-1.5 rounded-xl border border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-foreground shadow-sm transition hover:-translate-y-px hover:bg-black/[0.08] hover:shadow active:translate-y-0 active:scale-[0.98] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
          title="Save project (projects also auto-save continuously)"
        >
          <Save className="h-3.5 w-3.5" /> Save
        </button>

        <span className="mx-1 h-5 w-px bg-black/10 dark:bg-white/10" />
        <div className="flex overflow-hidden rounded-xl border border-black/10 shadow-sm dark:border-white/10">
          <button onClick={undo} disabled={!canUndo} className="bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:bg-white/5 dark:hover:bg-white/10" title="Undo (⌘Z)">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button onClick={redo} disabled={!canRedo} className="border-l border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-foreground/70 transition hover:bg-black/10 hover:text-foreground active:scale-95 disabled:opacity-25 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10" title="Redo (⌘⇧Z)">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="flex-1" />
        <button
          onClick={() => setExporting("mp4")}
          disabled={clips.length === 0}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-violet-500 to-purple-600 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-md shadow-purple-500/30 transition hover:-translate-y-px hover:shadow-lg hover:shadow-purple-500/40 hover:brightness-110 active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0"
        >
          <Film className="h-3.5 w-3.5" /> Export MP4
        </button>
        <button
          onClick={() => setExporting("gif")}
          disabled={clips.length === 0}
          className="flex items-center gap-1.5 rounded-xl border border-black/10 bg-black/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-foreground shadow-sm transition hover:-translate-y-px hover:bg-black/[0.08] hover:shadow active:translate-y-0 active:scale-[0.98] disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
        >
          GIF
        </button>
      </div>

      {/* ===== BODY: media panel + preview, then timeline ===== */}
      <div className="flex min-h-0 flex-1">
        <MediaBin />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col">
            {project ? <PreviewPlayer project={project} /> : <div className="flex-1 bg-black" />}
          </div>
        </div>
      </div>

      {/* vertical splitter */}
      <div
        onPointerDown={startSplit}
        className="h-1 shrink-0 cursor-ns-resize bg-border hover:bg-accent/50"
        title="Drag to resize timeline"
      />

      {/* contextual editing toolbar + timeline */}
      {project && <Inspector project={project} />}
      <div className="flex shrink-0 flex-col" style={{ height: timelineH }}>
        {project && <Timeline project={project} />}
      </div>

      {exporting && project && (
        <ExportDialog
          kind={exporting}
          project={project}
          defaultName={project.name.replace(/[^\w\d-]+/g, "-")}
          onClose={() => setExporting(null)}
        />
      )}
    </div>
    </EditorErrorBoundary>
  );
}
