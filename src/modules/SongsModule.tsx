import { useMemo, useState } from "react";
import { ListMusic, Plus, Search, Trash2, ChevronUp, ChevronDown, ArrowRight, MonitorPlay } from "lucide-react";
import { useAppStore } from "../store";
import { useEngineStore } from "../engine/store";
import { songSlides, songSlideForSection } from "../engine/content";
import type { Song } from "../engine/types";
import { uid } from "../engine/types";

const inputCls =
  "rounded border border-border bg-surface-elevated px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

function nextSectionLabel(song: Song): string {
  const verseNums = song.sections
    .map((s) => /^verse\s+(\d+)$/i.exec(s.label.trim())?.[1])
    .filter((n): n is string => !!n)
    .map((n) => parseInt(n, 10));
  const next = verseNums.length ? Math.max(...verseNums) + 1 : song.sections.length + 1;
  return `Verse ${next}`;
}

/** Songs module (Milestone F2): a persistent lyrics library. Songs are
 *  organized into labeled sections (verses, choruses, bridges); each section
 *  generates exactly one slide. Sections can also be sent straight to the
 *  audience output ad-hoc — the direct send-to-audience path. */
export function SongsModule() {
  const setModule = useAppStore((s) => s.setModule);
  const songs = useEngineStore((s) => s.songs);
  const createSong = useEngineStore((s) => s.createSong);
  const updateSong = useEngineStore((s) => s.updateSong);
  const deleteSong = useEngineStore((s) => s.deleteSong);
  const presentations = useEngineStore((s) => s.presentations);
  const activePresentationId = useEngineStore((s) => s.activePresentationId);
  const insertSlides = useEngineStore((s) => s.insertSlides);
  const setActivePresentation = useEngineStore((s) => s.setActivePresentation);
  const sendAdhocSlideLive = useEngineStore((s) => s.sendAdhocSlideLive);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(songs[0]?.id ?? null);
  const [targetId, setTargetId] = useState<string>(activePresentationId ?? "");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...songs].sort((a, b) => a.title.localeCompare(b.title));
    return q ? sorted.filter((s) => s.title.toLowerCase().includes(q)) : sorted;
  }, [songs, search]);

  const song = songs.find((s) => s.id === selectedId) ?? null;
  const usableSlides = song ? songSlides(song).length : 0;

  const moveSection = (index: number, dir: -1 | 1) => {
    if (!song) return;
    const sections = [...song.sections];
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const [item] = sections.splice(index, 1);
    sections.splice(target, 0, item);
    updateSong(song.id, () => ({ sections }));
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      {/* left: song library */}
      <div className="flex w-64 shrink-0 flex-col border-r border-border bg-surface">
        <div className="flex shrink-0 items-center gap-2 border-b border-border p-3">
          <button
            onClick={() => {
              const id = createSong();
              setSelectedId(id);
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-accent-foreground transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            New song
          </button>
        </div>
        <div className="shrink-0 border-b border-border p-3">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-elevated px-2 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search songs…"
              className="w-full bg-transparent text-xs text-foreground focus:outline-none"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              {songs.length === 0 ? "No songs yet. Create one to get started." : "No matches."}
            </p>
          )}
          {filtered.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedId(s.id)}
              className={`group flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                s.id === selectedId
                  ? "bg-accent/15 text-accent"
                  : "text-foreground hover:bg-surface-hover"
              }`}
            >
              <ListMusic className="h-4 w-4 shrink-0 opacity-60" />
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {s.sections.length}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* right: song editor */}
      {!song ? (
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
          <ListMusic className="h-10 w-10 opacity-30" />
          <p className="text-sm">Select a song, or create a new one.</p>
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-4 py-3">
            <input
              value={song.title}
              onChange={(e) => updateSong(song.id, () => ({ title: e.target.value }))}
              placeholder="Song title"
              className={`${inputCls} w-64 font-semibold`}
            />
            <input
              value={song.author ?? ""}
              onChange={(e) => updateSong(song.id, () => ({ author: e.target.value }))}
              placeholder="Author (optional)"
              className={`${inputCls} w-48`}
            />
            <div className="flex-1" />
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className={inputCls} title="Target presentation">
              {!targetId && <option value="">Select deck…</option>}
              {presentations.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                if (!targetId) return;
                const slides = songSlides(song);
                if (!slides.length) return;
                insertSlides(targetId, slides);
                setActivePresentation(targetId);
                setModule("present");
              }}
              disabled={!targetId || !usableSlides}
              className="flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              Add {usableSlides} slide{usableSlides === 1 ? "" : "s"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                if (window.confirm(`Delete "${song.title}"? This cannot be undone.`)) {
                  deleteSong(song.id);
                  setSelectedId(null);
                }
              }}
              title="Delete song"
              className="rounded-lg border border-danger/40 p-2 text-danger transition hover:bg-danger/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="mx-auto flex max-w-2xl flex-col gap-4">
              {song.sections.map((section, i) => (
                <div key={section.id} className="rounded-lg border border-border bg-surface p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <input
                      value={section.label}
                      onChange={(e) =>
                        updateSong(song.id, (s) => ({
                          sections: s.sections.map((x) =>
                            x.id === section.id ? { ...x, label: e.target.value } : x,
                          ),
                        }))
                      }
                      placeholder="Verse 1 / Chorus / Bridge…"
                      className={`${inputCls} w-44 text-xs font-semibold`}
                    />
                    <div className="flex-1" />
                    <button
                      onClick={() => sendAdhocSlideLive(songSlideForSection(song, section))}
                      disabled={!section.text.trim()}
                      title="Send this section straight to the audience output"
                      className="flex items-center gap-1.5 rounded bg-danger/20 px-2 py-1 text-[11px] font-medium text-danger transition hover:bg-danger/30 disabled:opacity-40"
                    >
                      <MonitorPlay className="h-3.5 w-3.5" />
                      Send live
                    </button>
                    <button
                      onClick={() => moveSection(i, -1)}
                      disabled={i === 0}
                      title="Move up"
                      className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover disabled:opacity-30"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => moveSection(i, 1)}
                      disabled={i === song.sections.length - 1}
                      title="Move down"
                      className="rounded p-1 text-muted-foreground transition hover:bg-surface-hover disabled:opacity-30"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() =>
                        updateSong(song.id, (s) => ({
                          sections: s.sections.filter((x) => x.id !== section.id),
                        }))
                      }
                      title="Delete section"
                      className="rounded p-1 text-danger/70 transition hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    value={section.text}
                    rows={Math.max(3, section.text.split("\n").length + 1)}
                    onChange={(e) =>
                      updateSong(song.id, (s) => ({
                        sections: s.sections.map((x) =>
                          x.id === section.id ? { ...x, text: e.target.value } : x,
                        ),
                      }))
                    }
                    placeholder="Lyrics — one line per screen line…"
                    className="w-full resize-y rounded border border-border bg-surface-elevated px-2.5 py-2 font-mono text-sm leading-relaxed text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              ))}
              <button
                onClick={() =>
                  updateSong(song.id, (s) => ({
                    sections: [...s.sections, { id: uid(), label: nextSectionLabel(s), text: "" }],
                  }))
                }
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-xs font-medium text-muted-foreground transition hover:border-accent hover:text-accent"
              >
                <Plus className="h-3.5 w-3.5" />
                Add section
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
