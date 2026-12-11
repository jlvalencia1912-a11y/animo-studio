import { useMemo, useState } from "react";
import { ListMusic, Plus, Search, Trash2, ChevronUp, ChevronDown, MonitorPlay, Image as ImageIcon, X, Square, Palette } from "lucide-react";
import { useEngineStore } from "../engine/store";
import { songSlides } from "../engine/content";
import { uid } from "../engine/types";
import { open } from "@tauri-apps/plugin-dialog";
import { readDir } from "@tauri-apps/plugin-fs";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { PRESET_BACKGROUNDS } from "../timer/config/backgrounds";
import type { BackgroundConfig } from "../timer/types";
import { importProBytes } from "../engine/songImport";
import { ensureAudienceWindow } from "../workspace/outputWindow";
import { DesignPicker } from "./DesignPicker";
import type { Song } from "../engine/types";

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

function imageBackground(image: string): BackgroundConfig {
  return { type: "image", value: image, brightness: 1, blur: 0, opacity: 1, visible: true };
}

/** Popover picker for the song's lyric background: the bundled library,
 *  custom image or video files, plain black, or back to default. */
function BackgroundPicker({
  value,
  onChange,
  onClose,
}: {
  value?: BackgroundConfig;
  onChange: (bg?: BackgroundConfig) => void;
  onClose: () => void;
}) {
  const pickFile = async (kind: "image" | "video") => {
    const picked = await open({
      multiple: false,
      filters: [
        kind === "image"
          ? { name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }
          : { name: "Videos", extensions: ["mp4", "mov", "webm", "m4v"] },
      ],
    });
    if (typeof picked !== "string") return;
    onChange({
      type: kind,
      value: convertFileSrc(picked),
      brightness: 1,
      blur: 0,
      opacity: 1,
      visible: true,
    });
    onClose();
  };
  return (
    <div className="absolute right-0 top-full z-30 mt-1 w-80 rounded-xl border border-border bg-surface-elevated p-3 shadow-2xl">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold">Lyric background</span>
        <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-surface-hover">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mb-2 flex gap-1.5">
        <button
          onClick={() => { onChange(undefined); onClose(); }}
          className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] transition ${!value ? "border-accent text-accent" : "border-border text-muted-foreground hover:bg-surface-hover"}`}
        >
          Default
        </button>
        <button
          onClick={() => { onChange({ type: "solid", value: "#000000", brightness: 1, blur: 0, opacity: 1, visible: true }); onClose(); }}
          className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] transition ${value?.type === "solid" ? "border-accent text-accent" : "border-border text-muted-foreground hover:bg-surface-hover"}`}
        >
          Black
        </button>
        <button
          onClick={() => pickFile("image")}
          className="flex-1 rounded-lg border border-border px-2 py-1.5 text-[11px] text-muted-foreground transition hover:bg-surface-hover"
        >
          Image…
        </button>
        <button
          onClick={() => pickFile("video")}
          className="flex-1 rounded-lg border border-border px-2 py-1.5 text-[11px] text-muted-foreground transition hover:bg-surface-hover"
        >
          Video…
        </button>
      </div>
      <div className="grid max-h-48 grid-cols-3 gap-1.5 overflow-y-auto">
        {PRESET_BACKGROUNDS.map((bg) => (
          <button
            key={bg.id}
            onClick={() => { onChange(imageBackground(bg.image)); onClose(); }}
            title={bg.name}
            className={`overflow-hidden rounded-lg border-2 transition ${value?.type === "image" && value.value === bg.image ? "border-accent" : "border-transparent hover:border-accent/50"}`}
          >
            <img src={bg.thumbnail} alt={bg.name} className="aspect-video w-full object-cover" draggable={false} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Songs module (Milestone F2): a persistent lyrics library. Songs are
 *  organized into labeled sections (verses, choruses, bridges); each section
 *  generates exactly one slide. Sections can also be sent straight to the
 *  audience output ad-hoc — the direct send-to-audience path. */
/** CURRENTLY LIVE / NEXT LINE / FOLLOWING LINE — the operator's readout of
 *  exactly where the live song is. Derived from the same overlay state the
 *  audience renders, so it can never disagree with the screen. */
function LiveLinesStrip() {
  const lyrics = useEngineStore((s) => s.live.lyrics);
  const hidden = useEngineStore((s) => s.live.lyricsHidden);
  const isLive = useEngineStore((s) => s.live.isLive);
  if (!isLive || !lyrics) return null;
  const at = (i: number) => (i >= 0 && i < lyrics.lines.length ? lyrics.lines[i].text : null);
  const cells: { label: string; text: string | null; live?: boolean }[] = [
    { label: hidden ? "Currently live (hidden)" : "Currently live", text: at(lyrics.index), live: true },
    { label: "Next line", text: at(lyrics.index + 1) },
    { label: "Following line", text: at(lyrics.index + 2) },
  ];
  return (
    <div className="flex shrink-0 items-stretch gap-2 border-b border-border bg-surface/60 px-4 py-2">
      {cells.map((c) => (
        <div
          key={c.label}
          className={`min-w-0 flex-1 rounded-lg border px-3 py-1.5 ${
            c.live ? "border-danger/50 bg-danger/10" : "border-border bg-surface"
          }`}
        >
          <div
            className={`text-[9px] font-semibold uppercase tracking-wider ${
              c.live ? "text-danger" : "text-muted-foreground"
            }`}
          >
            {c.label}
          </div>
          <div className="truncate text-xs text-foreground" title={c.text ?? ""}>
            {c.text ?? "—"}
          </div>
        </div>
      ))}
    </div>
  );
}


export function SongsModule() {
  const songs = useEngineStore((s) => s.songs);
  const createSong = useEngineStore((s) => s.createSong);
  const updateSong = useEngineStore((s) => s.updateSong);
  const deleteSong = useEngineStore((s) => s.deleteSong);
  const sendAdhocSlideLive = useEngineStore((s) => s.sendAdhocSlideLive);
  const importSongs = useEngineStore((s) => s.importSongs);
  const sendSongLive = useEngineStore((s) => s.sendSongLive);
  const lyricsGoTo = useEngineStore((s) => s.lyricsGoTo);
  const lyricsStop = useEngineStore((s) => s.lyricsStop);
  const liveLyricsSongId = useEngineStore((s) => s.live.lyrics?.songId);
  const liveLyricsIndex = useEngineStore((s) => s.live.lyrics?.index);
  const liveIsLive = useEngineStore((s) => s.live.isLive);

  const [search, setSearch] = useState("");
  const storedSelectedId = useEngineStore((s) => s.selectedSongId);
  const selectSong = useEngineStore((s) => s.selectSong);
  // Falls back to the first song when nothing was picked yet — the stored
  // selection survives module switches and restarts.
  const selectedId = (storedSelectedId && songs.some((s) => s.id === storedSelectedId))
    ? storedSelectedId
    : (songs[0]?.id ?? null);
  const setSelectedId = selectSong;
  const [importing, setImporting] = useState(false);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [designPickerOpen, setDesignPickerOpen] = useState(false);
  const [importReport, setImportReport] = useState<string | null>(null);

  const runImport = async (paths: string[]) => {
    if (!paths.length) return;
    setImporting(true);
    setImportReport(null);
    try {
      const songs: Song[] = [];
      const skipped: string[] = [];
      for (const path of paths) {
        const data = new Uint8Array(await invoke<ArrayBuffer>("read_media_file", { path }));
        const result = importProBytes(path, data);
        if (result.song) songs.push(result.song);
        else skipped.push(`${path.split(/[\\/]/).pop()}: ${result.error}`);
      }
      const count = importSongs(songs);
      setImportReport(
        `Imported ${count} song${count === 1 ? "" : "s"}` +
          (skipped.length ? ` — skipped ${skipped.length}: ${skipped.slice(0, 3).join("; ")}${skipped.length > 3 ? ` (+${skipped.length - 3} more)` : ""}` : ""),
      );
      if (songs[0]) setSelectedId(songs[0].id);
    } finally {
      setImporting(false);
    }
  };

  const importFiles = async () => {
    const picked = await open({
      multiple: true,
      filters: [{ name: "ProPresenter songs", extensions: ["pro"] }],
    });
    if (Array.isArray(picked)) await runImport(picked);
    else if (typeof picked === "string") await runImport([picked]);
  };

  const importFolder = async () => {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== "string") return;
    const entries = await readDir(dir);
    const pros = entries
      .filter((e) => e.isFile && /\.pro$/i.test(e.name))
      .map((e) => `${dir}/${e.name}`)
      .sort((a, b) => {
        const na = parseInt(a.match(/(\d+)\.pro$/i)?.[1] ?? "0", 10);
        const nb = parseInt(b.match(/(\d+)\.pro$/i)?.[1] ?? "0", 10);
        return na - nb;
      });
    await runImport(pros);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const bookOrder = (b?: string) => (b === "new-song" ? 0 : b === "appendix" ? 1 : 2);
    const sorted = [...songs].sort((a, b) => {
      const bo = bookOrder(a.book) - bookOrder(b.book);
      if (bo) return bo;
      if (a.number != null && b.number != null) return a.number - b.number;
      if (a.number != null) return -1;
      if (b.number != null) return 1;
      return a.title.localeCompare(b.title);
    });
    if (!q) return sorted;
    // Numeric queries: plain digits match the main book; a prefix (a5, a005)
    // matches appendix numbers — the two books number independently.
    const appendixQuery = /^a0*(\d+)$/.exec(q);
    const plainQuery = /^(\d+)$/.exec(q);
    return sorted.filter((s) => {
      if (appendixQuery) {
        return s.book === "appendix" && s.number === parseInt(appendixQuery[1], 10);
      }
      if (plainQuery) {
        return s.number === parseInt(plainQuery[1], 10);
      }
      return s.title.toLowerCase().includes(q);
    });
  }, [songs, search]);

  const song = songs.find((s) => s.id === selectedId) ?? null;
  const usableSlides = song ? songSlides(song).length : 0;
  // Live-line tracking: the adhoc queue only contains non-empty sections,
  // so map queue index ↔ section index through the same filter.
  const playableIds = song ? song.sections.filter((x) => x.text.trim()).map((x) => x.id) : [];
  const thisSongIsLive = !!(song && liveIsLive && liveLyricsSongId === song.id);
  const liveSectionId =
    thisSongIsLive && liveLyricsIndex != null && liveLyricsIndex < playableIds.length
      ? playableIds[liveLyricsIndex]
      : null;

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
          <button
            onClick={importFiles}
            disabled={importing}
            title="Import .pro files (select many at once)"
            className="rounded-lg border border-border px-2 py-2 text-[11px] font-medium text-foreground transition hover:bg-surface-hover disabled:opacity-50"
          >
            .pro
          </button>
          <button
            onClick={importFolder}
            disabled={importing}
            title="Import every .pro in a folder"
            className="rounded-lg border border-border px-2 py-2 text-[11px] font-medium text-foreground transition hover:bg-surface-hover disabled:opacity-50"
          >
            Folder
          </button>
        </div>
        {(importing || importReport) && (
          <div className="shrink-0 border-b border-border px-3 py-2 text-[11px] text-muted-foreground">
            {importing ? "Importing…" : importReport}
          </div>
        )}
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
              {s.number != null && (
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {s.book === "appendix" ? "A" : ""}
                  {String(s.number).padStart(3, "0")}
                </span>
              )}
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
            <div className="relative">
              <button
                onClick={() => setBgPickerOpen((v) => !v)}
                title="Choose the background behind this song's lyrics — library image, custom image or video"
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                  song.background
                    ? "border-accent/50 text-accent"
                    : "border-border text-muted-foreground hover:bg-surface-hover"
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Background
              </button>
              {bgPickerOpen && (
                <BackgroundPicker
                  value={song.background}
                  onChange={(bg) => updateSong(song.id, () => ({ background: bg }))}
                  onClose={() => setBgPickerOpen(false)}
                />
              )}
            </div>
            <div className="relative">
              <button
                onClick={() => setDesignPickerOpen((v) => !v)}
                title="Choose the lower-thirds design for this song"
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                  song.design
                    ? "border-accent/50 text-accent"
                    : "border-border text-muted-foreground hover:bg-surface-hover"
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                Design
              </button>
              {designPickerOpen && (
                <DesignPicker
                  value={song.design}
                  onChange={(design) => updateSong(song.id, () => ({ design }))}
                  onClose={() => setDesignPickerOpen(false)}
                />
              )}
            </div>
            <button
              onClick={() => {
                // Drop focus from any input — arrow keys must reach the
                // navigation handler, not move a text caret.
                (document.activeElement as HTMLElement | null)?.blur?.();
                ensureAudienceWindow();
                sendSongLive(song);
              }}
              disabled={!usableSlides}
              title="Send the whole song live — title first, then walk the lines with the remote"
              className="flex items-center gap-2 rounded-lg bg-danger/80 px-3 py-2 text-xs font-medium text-white transition hover:bg-danger disabled:opacity-50"
            >
              <MonitorPlay className="h-4 w-4" />
              Send song live
            </button>
            {liveIsLive && liveLyricsSongId && (
              <button
                onClick={() => lyricsStop()}
                title="End the lyrics now — the banner fades out without stepping through the remaining lines"
                className="flex items-center gap-2 rounded-lg border border-danger/50 px-3 py-2 text-xs font-medium text-danger transition hover:bg-danger/10"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop lyrics
              </button>
            )}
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

          <LiveLinesStrip />
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="mx-auto flex max-w-2xl flex-col gap-4">
              {song.sections.map((section, i) => (
                <div
                  key={section.id}
                  className={`rounded-lg border p-3 transition ${
                    liveSectionId === section.id
                      ? "border-danger bg-danger/10 shadow-[0_0_12px_rgba(239,68,68,0.25)]"
                      : "border-border bg-surface"
                  }`}
                >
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
                    {liveSectionId === section.id && (
                      <span className="flex items-center gap-1 rounded bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">
                        LIVE
                      </span>
                    )}
                    <div className="flex-1" />
                    <button
                      onClick={() => {
                        const queueIndex = playableIds.indexOf(section.id);
                        if (queueIndex < 0) return;
                        if (thisSongIsLive) {
                          // Song already live: jump the audience straight to
                          // this line within the overlay.
                          lyricsGoTo(queueIndex);
                        } else {
                          // Not live yet: start the song AT this line — the
                          // operator can still step to the rest from here.
                          (document.activeElement as HTMLElement | null)?.blur?.();
                          ensureAudienceWindow();
                          sendSongLive(song, queueIndex);
                        }
                      }}
                      disabled={!section.text.trim()}
                      title={
                        thisSongIsLive
                          ? "Jump the live output to this line"
                          : "Send this section straight to the audience output"
                      }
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
