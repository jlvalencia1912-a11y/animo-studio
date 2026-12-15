// Central presentation-engine store. zustand/persist writes every mutation
// to localStorage, which gives autosave + crash recovery inherently: the
// library is always on disk as the user edits.
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Presentation, Slide, Song } from "./types";
import { uid } from "./types";
import { blankPresentation, presentationFromPreset, readTimerPresets } from "./migrate";
import { cleanSlide } from "./content";
import { BUILTIN_THEMES, applyThemeToSlide as reskinSlide, themeFromSlide } from "./themes";
import { presentationFromTemplate } from "./templates";
import type { Theme } from "./types";
import { blankSong } from "./content";
import type { TimerMode } from "../timer/types";
import {
  effectiveTimerState,
  elapsedMilliseconds,
  freshLiveTimer,
  type LiveTimerRuntime,
} from "./timerRuntime";

interface EngineState {
  presentations: Presentation[];
  activePresentationId: string | null;
  selectedSlideId: string | null;
  /** True once starter presets have been imported (one-time seed). */
  seeded: boolean;

  // --- Milestone B: workspace editing state (transient, not persisted) ---
  /** Which canvas element is selected in the editor: a scene key
   *  ("timer"|"message"|"title"|"clock"|"media"|"song"|"bible") or an object id. */
  selectedElement: string | null;
  /** Undo/redo snapshot stacks (presentations arrays, capped). */
  past: Presentation[][];
  future: Presentation[][];
  /** Slide clipboard for copy/paste. */
  slideClipboard: Slide | null;

  selectElement: (el: string | null) => void;
  /** Push a one-time undo snapshot — used at the start of continuous gestures
   *  (drags, resizes) that then mutate with undoable:false. */
  snapshot: () => void;

  // --- Milestone C: live output state (transient) ---
  live: {
    isLive: boolean;
    presentationId: string | null;
    slideIndex: number;
    blackout: boolean;
    clearAll: boolean;
    frozen: boolean;
    /** increments every time the audience window should re-render even if
     *  other fields are unchanged (re-apply). */
    tick: number;
    /** Operator play/pause override for the live slide's media.
     *  null = follow the slide's own autoplay/playing config. */
    mediaPlaying: boolean | null;
    slide: Slide | null;
    /** Ad-hoc live sequence (e.g. a song sent straight from the library):
     *  when presentationId is null, next/prev step through this queue —
     *  the worship workflow of sending a song live and walking its lines
     *  with the remote. */
    adhocSlides?: Slide[];
    /** Which library song the adhoc queue is playing — lets the Songs panel
     *  highlight the live line. */
    adhocSongId?: string;
    /** Independent lyric overlay — the lower third floats ABOVE whatever the
     *  live slide is. Lines step without touching the underlying slide, so
     *  backgrounds and videos never restart or stutter when lyrics advance.
     *  index may reach lines.length: one past the end = faded out. */
    lyrics?: {
      songId?: string;
      title: string;
      number?: number;
      book?: "new-song" | "appendix";
      lines: { text: string; isTitle: boolean }[];
      index: number;
      /** Lower-thirds design preset id — copied from the song at send time. */
      design?: string;
      /** Broadcast-computed for custom artwork designs — never set in the
       *  store itself, only in the outgoing payload. */
      designImage?: string;
      designDark?: boolean;
    };
    /** Remote-mappable hide/show for the lower third: the song position is
     *  fully preserved while hidden — unlike stop, this is a toggle. */
    lyricsHidden?: boolean;
    /** Locked overlay source — what sits UNDER the lyrics instead of the
     *  deck when the operator picks one (a video file, an image, or a live
     *  camera). Null = FOLLOW PRESENT: the deck slide is the underneath.
     *  Independent of the slide like the lyrics layer, so deck navigation
     *  never restarts a video or camera feed. */
    source?: {
      kind: "video" | "image" | "camera";
      /** file path (video/image) or camera deviceId */
      value: string;
      label: string;
      muted?: boolean;
    } | null;
    timer: LiveTimerRuntime;
  };
  goLive: () => void;
  stopLive: () => void;
  liveNext: () => void;
  livePrev: () => void;
  liveGoTo: (index: number) => void;
  setBlackout: (v: boolean) => void;
  setClearAll: (v: boolean) => void;
  setFrozen: (v: boolean) => void;
  setMediaPlaying: (v: boolean) => void;
  startLiveTimer: () => void;
  pauseLiveTimer: () => void;
  resetLiveTimer: () => void;
  addLiveTimerSeconds: (seconds: number) => void;
  /** Re-send the current slide to the audience — the Apply action: edits are
   *  invisible on the output until this is pressed. */
  liveApply: () => void;
  /** If the given deck slide is currently the live output, re-clone it into
   *  the live snapshot so the audience sees the change immediately. Used by
   *  verse navigation, which is a presentation-time operation rather than an
   *  edit — scripture must reach the audience without an Apply press. */
  syncLiveSlideFromDeck: (presentationId: string, slideId: string) => void;
  /** Deep-merge a partial scene patch into a slide; fn form gets the slide. */
  mutateSlide: (
    presentationId: string,
    slideId: string,
    fn: (slide: Slide) => Partial<Slide>,
    options?: { undoable?: boolean },
  ) => void;
  undo: () => void;
  redo: () => void;
  copySlide: (presentationId: string, slideId: string) => void;
  pasteSlide: (presentationId: string, afterSlideId?: string) => string | null;
  addTimerSlide: (
    presentationId: string,
    mode: TimerMode,
    afterSlideId?: string,
  ) => string | null;
  /** Create a new slide whose media panel shows the given video/image file. */
  addSlideFromMedia: (
    presentationId: string,
    path: string,
    fileType: "video" | "image" | "audio",
    name: string,
    afterSlideId?: string,
  ) => void;

  // --- Milestone F: songs library (persisted) + generated-content insertion ---
  songs: Song[];
  createSong: (title?: string) => string;
  /** Bulk-insert imported songs (e.g. a folder of .pro files) in one set. */
  importSongs: (songs: Song[]) => number;
  updateSong: (id: string, fn: (song: Song) => Partial<Song>) => void;
  deleteSong: (id: string) => void;
  /** Which song is open in the Songs module editor — persisted so switching
   *  modules (or restarting) never drops the operator's working context. */
  selectedSongId: string | null;
  selectSong: (id: string | null) => void;
  /** User-imported lower-thirds artwork — full-stage transparent PNGs
   *  conforming to the layout spec. Persisted; referenced by songs as
   *  design "custom:<id>". */
  customDesigns: { id: string; name: string; path: string; textDark: boolean }[];
  addCustomDesign: (d: { name: string; path: string; textDark: boolean }) => string;
  removeCustomDesign: (id: string) => void;

  // --- Multi-output: independent Zoom output composition ---
  zoom: {
    /** mirror = exact copy of the audience composition; independent = own
     *  source + own lyrics visibility, unaffected by deck changes. */
    mode: "mirror" | "independent";
    /** The independent composition's source — same shape as the overlay
     *  source (camera deviceId / file path). Null in independent mode =
     *  follow the deck slide but with independent lyrics control. */
    source: { kind: "video" | "image" | "camera"; value: string; label: string; muted?: boolean } | null;
    /** Whether the lower third renders on the Zoom output. Independent of
     *  the audience's own visibility — any combination is possible. */
    showLyrics: boolean;
    /** Picture-in-picture layer: a secondary source composited in a small
     *  box over the zoom base composition. "deck" = the current live slide
     *  itself, miniature — the classic camera-fullscreen + slides-in-corner
     *  arrangement (or its inverse). Position as fractions of the stage;
     *  height follows width at 16:9. Applies in BOTH modes — it dresses the
     *  zoom output regardless of what the base is mirroring. */
    pip: {
      kind: "camera" | "video" | "image" | "deck";
      value: string;
      label: string;
      x: number;
      y: number;
      w: number;
    } | null;
  };
  setZoomMode: (mode: "mirror" | "independent") => void;
  setZoomSource: (source: { kind: "video" | "image" | "camera"; value: string; label: string; muted?: boolean } | null) => void;
  setZoomShowLyrics: (v: boolean) => void;
  setZoomPip: (pip: { kind: "camera" | "video" | "image" | "deck"; value: string; label: string; x: number; y: number; w: number } | null) => void;
  /** Bulk-insert generated slides (bible passages, songs) as ONE undo step. */
  insertSlides: (presentationId: string, slides: Slide[], afterSlideId?: string) => void;
  /** Push an ad-hoc slide straight to the audience output without any
   *  presentation context — the songs module's direct send-to-audience. */
  sendAdhocSlideLive: (slide: Slide) => void;
  /** Send a song live as the lyric overlay: title first, then one line per
   *  step. The underlying slide becomes a clean background plate (the song's
   *  own background if it has one) — the lyrics themselves never touch it. */
  sendSongLive: (song: Song, startIndex?: number) => void;
  /** Jump the live lyric overlay to a specific line — clicking a line in the
   *  Songs panel while that song is live. */
  lyricsGoTo: (index: number) => void;
  /** Dismiss the live lyric overlay immediately (fades out on the audience
   *  screen) — for ending a song early without stepping through every
   *  remaining line. The underlying slide/deck is untouched. */
  lyricsStop: () => void;
  /** Lock an overlay source under the lyrics (video/image/camera) — or
   *  null to return to FOLLOW PRESENT, where the deck is the underneath. */
  setOverlaySource: (source: { kind: "video" | "image" | "camera"; value: string; label: string; muted?: boolean } | null) => void;
  /** Toggle the lower third's visibility without losing the song position —
   *  the presentation remote's optional third button. */
  lyricsToggleHidden: () => void;
  /** Deck-only navigation for the remote's PRESENTATION mode: steps the
   *  underlying deck even while lyrics are visible (they ride along per
   *  FOLLOW PRESENT). liveNext/livePrev never touch the deck then. */
  liveNextDeck: () => void;
  livePrevDeck: () => void;

  // --- Milestone H: themes (persisted) — reskin slides without touching layout ---
  themes: Theme[];
  /** Built-in theme ids the user chose to remove — persisted so the
   *  rehydration merge can keep them out. */
  hiddenBuiltinThemeIds: string[];
  createTheme: (name?: string) => string;
  renameTheme: (id: string, name: string) => void;
  /** Remove a theme from the picker. Custom themes are deleted outright;
   *  built-ins are hidden persistently (they're code and would otherwise
   *  re-seed on every launch). */
  deleteTheme: (id: string) => void;
  /** Capture the look of a slide as a new reusable theme. */
  saveSlideAsTheme: (presentationId: string, slideId: string, name: string) => string | null;
  /** Reskin one slide. Fonts/colors/background/shadow only — never layout. */
  applyTheme: (presentationId: string, slideId: string, themeId: string) => void;
  /** Reskin every slide in a presentation and record the choice on it. */
  applyThemeToPresentation: (presentationId: string, themeId: string) => void;

  // Presentation CRUD
  createPresentation: (name?: string) => string;
  /** Insert a fully-built presentation (timer/canvas send-to-present) and make it active. */
  addPresentation: (p: Presentation) => string;
  /** Create a starter deck from a built-in service template. */
  createFromTemplate: (templateId: string) => string;
  duplicatePresentation: (id: string) => string | null;
  renamePresentation: (id: string, name: string) => void;
  deletePresentation: (id: string) => void;
  toggleFavorite: (id: string) => void;
  setActivePresentation: (id: string | null) => void;
  importPresentationJson: (json: string) => string | null;
  exportPresentationJson: (id: string) => string | null;
  importTimerPresets: () => number;

  // Slide operations (inside a presentation)
  updateSlide: (presentationId: string, slideId: string, patch: Partial<Slide>) => void;
  addSlide: (presentationId: string, afterSlideId?: string) => string | null;
  duplicateSlide: (presentationId: string, slideId: string) => string | null;
  deleteSlide: (presentationId: string, slideId: string) => void;
  reorderSlides: (presentationId: string, fromIndex: number, toIndex: number) => void;
  setSelectedSlide: (slideId: string | null) => void;
}

// Drag gestures mutate the slide dozens of times per second; writing the
// whole library to localStorage on every one of those mutations would stutter.
// Same debounced-storage pattern the player store uses (1s, flushed on unload).
function debouncedStorage(name: string, delayMs = 1000) {
  let pending: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    if (pending !== null) {
      try {
        localStorage.setItem(name, pending);
      } catch {
        // storage full / unavailable — non-fatal
      }
      pending = null;
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", flush);
  }
  return {
    getItem: () => localStorage.getItem(name),
    setItem: (_n: string, value: string) => {
      pending = value;
      if (!timer) timer = setTimeout(flush, delayMs);
    },
    removeItem: () => {
      pending = null;
      localStorage.removeItem(name);
    },
  };
}

function touch(p: Presentation): Presentation {
  return { ...p, updatedAt: Date.now() };
}

function patchPresentation(
  presentations: Presentation[],
  id: string,
  fn: (p: Presentation) => Presentation,
): Presentation[] {
  return presentations.map((p) => (p.id === id ? touch(fn(p)) : p));
}

/** Navigation throttle: cheap clickers and key-repeat can fire several
 *  keydowns per press, skipping every other line. 250ms kills the doubles
 *  while still allowing fast intentional stepping (4 lines/sec). */
let lastNavAt = 0;
function navThrottled(): boolean {
  const now = Date.now();
  if (now - lastNavAt < 250) return true;
  lastNavAt = now;
  return false;
}

function cloneSlide(slide: Slide): Slide {
  return JSON.parse(JSON.stringify(slide)) as Slide;
}

function liveSlideFor(state: Pick<EngineState, "live">): Slide | null {
  return state.live.slide;
}

export const useEngineStore = create<EngineState>()(
  persist(
    (set, get) => ({
      presentations: [],
      activePresentationId: null,
      selectedSlideId: null,
      seeded: false,

      createPresentation: (name) => {
        const p = blankPresentation(name);
        set((s) => ({
          presentations: [...s.presentations, p],
          activePresentationId: p.id,
          selectedSlideId: p.slides[0]?.id ?? null,
        }));
        return p.id;
      },

      addPresentation: (p) => {
        set((s) => ({
          presentations: [...s.presentations, p],
          activePresentationId: p.id,
          selectedSlideId: p.slides[0]?.id ?? null,
        }));
        return p.id;
      },

      createFromTemplate: (templateId) => {
        const p = presentationFromTemplate(templateId);
        set((s) => ({
          presentations: [...s.presentations, p],
          activePresentationId: p.id,
          selectedSlideId: p.slides[0]?.id ?? null,
        }));
        return p.id;
      },

      duplicatePresentation: (id) => {
        const src = get().presentations.find((p) => p.id === id);
        if (!src) return null;
        const now = Date.now();
        const copy: Presentation = {
          ...src,
          id: uid(),
          name: `${src.name} Copy`,
          slides: src.slides.map((sl) => ({ ...sl, id: uid() })),
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ presentations: [...s.presentations, copy] }));
        return copy.id;
      },

      renamePresentation: (id, name) =>
        set((s) => ({
          presentations: patchPresentation(s.presentations, id, (p) => ({
            ...p,
            name: name.trim() || p.name,
          })),
        })),

      deletePresentation: (id) =>
        set((s) => ({
          presentations: s.presentations.filter((p) => p.id !== id),
          activePresentationId:
            s.activePresentationId === id ? null : s.activePresentationId,
          selectedSlideId:
            s.activePresentationId === id ? null : s.selectedSlideId,
        })),

      toggleFavorite: (id) =>
        set((s) => ({
          presentations: patchPresentation(s.presentations, id, (p) => ({
            ...p,
            favorite: !p.favorite,
          })),
        })),

      setActivePresentation: (id) => {
        const pres = get().presentations.find((p) => p.id === id);
        set({
          activePresentationId: id,
          selectedSlideId: pres?.slides[0]?.id ?? null,
        });
      },

      importPresentationJson: (json) => {
        try {
          const parsed = JSON.parse(json) as Presentation;
          if (!parsed || !Array.isArray(parsed.slides)) return null;
          const now = Date.now();
          const p: Presentation = {
            ...parsed,
            id: uid(),
            slides: parsed.slides.map((sl) => ({ ...sl, id: sl.id || uid() })),
            createdAt: now,
            updatedAt: now,
          };
          set((s) => ({ presentations: [...s.presentations, p] }));
          return p.id;
        } catch {
          return null;
        }
      },

      exportPresentationJson: (id) => {
        const p = get().presentations.find((x) => x.id === id);
        return p ? JSON.stringify(p, null, 2) : null;
      },

      importTimerPresets: () => {
        const presets = readTimerPresets();
        if (!presets.length) return 0;
        const existingNames = new Set(get().presentations.map((p) => p.name));
        const incoming = presets
          .map(presentationFromPreset)
          // don't double-import presets the user already migrated
          .filter((p) => !existingNames.has(p.name));
        if (incoming.length) {
          set((s) => ({
            presentations: [...s.presentations, ...incoming],
            seeded: true,
          }));
        } else {
          set({ seeded: true });
        }
        return incoming.length;
      },

      updateSlide: (presentationId, slideId, patch) =>
        set((s) => ({
          presentations: patchPresentation(s.presentations, presentationId, (p) => ({
            ...p,
            slides: p.slides.map((sl) =>
              sl.id === slideId ? ({ ...sl, ...patch } as Slide) : sl,
            ),
          })),
        })),

      addSlide: (presentationId, afterSlideId) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        if (!pres) return null;
        const base = blankPresentation().slides[0];
        const slide: Slide = { ...base, id: uid(), name: undefined };
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            const idx = afterSlideId
              ? p.slides.findIndex((x) => x.id === afterSlideId)
              : p.slides.length - 1;
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, slide);
            return { ...p, slides };
          }),
          selectedSlideId: slide.id,
        }));
        return slide.id;
      },

      duplicateSlide: (presentationId, slideId) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        const src = pres?.slides.find((x) => x.id === slideId);
        if (!pres || !src) return null;
        const copy: Slide = { ...src, id: uid(), objects: src.objects.map((o) => ({ ...o })) };
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            const idx = p.slides.findIndex((x) => x.id === slideId);
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, copy);
            return { ...p, slides };
          }),
          selectedSlideId: copy.id,
        }));
        return copy.id;
      },

      deleteSlide: (presentationId, slideId) =>
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            // never drop the last slide — a presentation always has ≥1 scene
            if (p.slides.length <= 1) return p;
            return { ...p, slides: p.slides.filter((x) => x.id !== slideId) };
          }),
          selectedSlideId:
            s.selectedSlideId === slideId ? null : s.selectedSlideId,
        })),

      reorderSlides: (presentationId, fromIndex, toIndex) =>
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            if (
              fromIndex < 0 ||
              fromIndex >= p.slides.length ||
              toIndex < 0 ||
              toIndex >= p.slides.length ||
              fromIndex === toIndex
            )
              return p;
            const slides = [...p.slides];
            const [moved] = slides.splice(fromIndex, 1);
            slides.splice(toIndex, 0, moved);
            return { ...p, slides };
          }),
        })),

      setSelectedSlide: (slideId) => set({ selectedSlideId: slideId }),

      // --- Milestone B implementations ---
      selectedElement: null,
      past: [],
      future: [],
      slideClipboard: null,

      selectElement: (el) => set({ selectedElement: el }),

      snapshot: () =>
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
        })),

      mutateSlide: (presentationId, slideId, fn, options) => {
        const undoable = options?.undoable !== false;
        set((s) => {
          const pres = s.presentations.find((p) => p.id === presentationId);
          const slide = pres?.slides.find((x) => x.id === slideId);
          if (!pres || !slide) return s;
          const patch = fn(slide);
          const next: Presentation[][] = undoable
            ? [...s.past.slice(-49), s.presentations]
            : s.past;
          return {
            ...s,
            past: next,
            future: undoable ? [] : s.future,
            presentations: patchPresentation(s.presentations, presentationId, (p) => ({
              ...p,
              slides: p.slides.map((sl) =>
                sl.id === slideId ? ({ ...sl, ...patch } as Slide) : sl,
              ),
            })),
          };
        });
      },

      undo: () =>
        set((s) => {
          if (!s.past.length) return s;
          const previous = s.past[s.past.length - 1];
          return {
            ...s,
            past: s.past.slice(0, -1),
            future: [...s.future, s.presentations],
            presentations: previous,
          };
        }),

      redo: () =>
        set((s) => {
          if (!s.future.length) return s;
          const next = s.future[s.future.length - 1];
          return {
            ...s,
            future: s.future.slice(0, -1),
            past: [...s.past, s.presentations],
            presentations: next,
          };
        }),

      copySlide: (presentationId, slideId) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        const slide = pres?.slides.find((x) => x.id === slideId);
        if (slide) set({ slideClipboard: JSON.parse(JSON.stringify(slide)) });
      },

      // --- Milestone C implementations ---
      live: {
        isLive: false,
        presentationId: null,
        slideIndex: 0,
        blackout: false,
        clearAll: false,
        frozen: false,
        tick: 0,
        mediaPlaying: null,
        slide: null,
        timer: freshLiveTimer(),
      },

      goLive: () => {
        const s = get();
        const presId = s.activePresentationId;
        if (!presId) return;
        const pres = s.presentations.find((p) => p.id === presId);
        if (!pres) return;
        const selIdx = Math.max(
          0,
          pres.slides.findIndex((x) => x.id === s.selectedSlideId),
        );
        const startSlide = pres.slides[selIdx] ?? pres.slides[0];
        if (!startSlide) return;
        set((st) => ({
          live: {
            ...st.live,
            isLive: true,
            presentationId: presId,
            slideIndex: selIdx,
            blackout: false,
            clearAll: false,
            tick: st.live.tick + 1,
            mediaPlaying: null,
            slide: cloneSlide(startSlide),
            adhocSlides: undefined,
            adhocSongId: undefined,
            lyrics: undefined,
            timer: freshLiveTimer(),
          },
        }));
      },

      stopLive: () =>
        set((st) => ({
          live: {
            ...st.live,
            isLive: false,
            blackout: false,
            clearAll: false,
            slide: null,
            lyrics: undefined,
            timer: freshLiveTimer(),
          },
        })),

      liveNext: () =>
        set((st) => {
          if (navThrottled()) return st;
          // The lyric overlay owns navigation whenever it's up — advancing
          // steps lines, and one step past the last line fades everything
          // out (index one past the end). ← can still restore the last line.
          if (st.live.lyrics) {
            const len = st.live.lyrics.lines.length;
            const idx = st.live.lyrics.index;
            if (idx < len) {
              const next = Math.min(len, idx + 1);
              return {
                live: {
                  ...st.live,
                  lyrics: { ...st.live.lyrics, index: next },
                  tick: st.live.tick + 1,
                },
              };
            }
            // Already faded out: the song is OVER — clear it and let this
            // press move the service forward on the deck underneath.
            st = { ...st, live: { ...st.live, lyrics: undefined } };
          }
          if (!st.live.presentationId && st.live.adhocSlides?.length) {
            // One step PAST the last line fades everything out — banner,
            // badge and lyrics dim away together, ending the song cleanly.
            // ← from there restores the last line, so nothing is lost.
            const len = st.live.adhocSlides.length;
            const next = Math.min(len, st.live.slideIndex + 1);
            if (next === st.live.slideIndex) return st;
            if (next === len) {
              return {
                live: {
                  ...st.live,
                  slideIndex: len,
                  tick: st.live.tick + 1,
                  mediaPlaying: null,
                  slide: null,
                  timer: freshLiveTimer(),
                },
              };
            }
            return {
              live: {
                ...st.live,
                slideIndex: next,
                tick: st.live.tick + 1,
                mediaPlaying: null,
                slide: cloneSlide(st.live.adhocSlides[next]),
                timer: freshLiveTimer(),
              },
            };
          }
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const next = Math.min(pres.slides.length - 1, st.live.slideIndex + 1);
          if (next === st.live.slideIndex) return st;
          return {
            live: {
              ...st.live,
              slideIndex: next,
              tick: st.live.tick + 1,
              mediaPlaying: null,
              slide: cloneSlide(pres.slides[next]),
              timer: freshLiveTimer(),
            },
          };
        }),

      livePrev: () =>
        set((st) => {
          if (navThrottled()) return st;
          if (st.live.lyrics) {
            const len = st.live.lyrics.lines.length;
            const idx = st.live.lyrics.index;
            // From the faded-out position one past the end, ← brings back
            // the last line rather than skipping it.
            const prev = idx >= len ? len - 1 : Math.max(0, idx - 1);
            if (prev === idx) return st;
            return {
              live: {
                ...st.live,
                lyrics: { ...st.live.lyrics, index: prev },
                tick: st.live.tick + 1,
              },
            };
          }
          if (!st.live.presentationId && st.live.adhocSlides?.length) {
            const len = st.live.adhocSlides.length;
            // From the faded-out position one past the end, ← brings back
            // the last line rather than skipping it.
            const prev =
              st.live.slideIndex >= len ? len - 1 : Math.max(0, st.live.slideIndex - 1);
            if (prev === st.live.slideIndex) return st;
            return {
              live: {
                ...st.live,
                slideIndex: prev,
                tick: st.live.tick + 1,
                mediaPlaying: null,
                slide: cloneSlide(st.live.adhocSlides[prev]),
                timer: freshLiveTimer(),
              },
            };
          }
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const prev = Math.max(0, st.live.slideIndex - 1);
          if (prev === st.live.slideIndex) return st;
          return {
            live: {
              ...st.live,
              slideIndex: prev,
              tick: st.live.tick + 1,
              mediaPlaying: null,
              slide: cloneSlide(pres.slides[prev]),
              timer: freshLiveTimer(),
            },
          };
        }),

      liveGoTo: (index) =>
        set((st) => {
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const idx = Math.max(0, Math.min(pres.slides.length - 1, index));
          // Visible lyrics ride over the slide change untouched (FOLLOW
          // PRESENT); an already-faded song is over and gets cleared.
          const lyrics =
            st.live.lyrics && st.live.lyrics.index < st.live.lyrics.lines.length
              ? st.live.lyrics
              : undefined;
          return {
            live: {
              ...st.live,
              slideIndex: idx,
              tick: st.live.tick + 1,
              mediaPlaying: null,
              slide: cloneSlide(pres.slides[idx]),
              lyrics,
              timer: freshLiveTimer(),
            },
          };
        }),

      setBlackout: (v) => set((st) => ({ live: { ...st.live, blackout: v } })),
      setClearAll: (v) => set((st) => ({ live: { ...st.live, clearAll: v } })),
      setFrozen: (v) => set((st) => ({ live: { ...st.live, frozen: v } })),

      setMediaPlaying: (v) =>
        set((st) => ({ live: { ...st.live, mediaPlaying: v, tick: st.live.tick + 1 } })),

      startLiveTimer: () =>
        set((st) => {
          const slide = liveSlideFor(st);
          if (!slide?.timer.visible) return st;
          const now = Date.now();
          const current = st.live.timer;
          const state = effectiveTimerState(slide.timer, current, now);
          if (state === "running") return st;
          const resume = state === "paused";
          const restart = state === "finished";
          return {
            live: {
              ...st.live,
              tick: st.live.tick + 1,
              timer: {
                state: "running",
                elapsedMs: resume ? elapsedMilliseconds(current, now) : 0,
                runningSince: now,
                offsetSeconds: restart ? 0 : current.offsetSeconds,
              },
            },
          };
        }),

      pauseLiveTimer: () =>
        set((st) => {
          const slide = liveSlideFor(st);
          if (!slide?.timer.visible) return st;
          const now = Date.now();
          const current = st.live.timer;
          if (effectiveTimerState(slide.timer, current, now) !== "running") return st;
          return {
            live: {
              ...st.live,
              tick: st.live.tick + 1,
              timer: {
                ...current,
                state: "paused",
                elapsedMs: elapsedMilliseconds(current, now),
                runningSince: null,
              },
            },
          };
        }),

      resetLiveTimer: () =>
        set((st) => ({
          live: { ...st.live, tick: st.live.tick + 1, timer: freshLiveTimer() },
        })),

      addLiveTimerSeconds: (seconds) =>
        set((st) => {
          const slide = liveSlideFor(st);
          if (!slide?.timer.visible) return st;
          return {
            live: {
              ...st.live,
              tick: st.live.tick + 1,
              timer: {
                ...st.live.timer,
                offsetSeconds: st.live.timer.offsetSeconds + seconds,
              },
            },
          };
        }),

      liveApply: () =>
        set((st) => {
          // Apply = "send what I'm looking at to the audience": if the
          // operator has a different slide selected than the one live,
          // the output jumps to it (plus re-push of any edits).
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const selIdx = pres.slides.findIndex((x) => x.id === st.selectedSlideId);
          const slideIndex = selIdx >= 0 ? selIdx : st.live.slideIndex;
          const targetSlide = pres.slides[slideIndex];
          if (!targetSlide) return st;
          const changed = slideIndex !== st.live.slideIndex;
          return {
            live: {
              ...st.live,
              slideIndex,
              tick: st.live.tick + 1,
              mediaPlaying: changed ? null : st.live.mediaPlaying,
              slide: cloneSlide(targetSlide),
              timer: changed ? freshLiveTimer() : st.live.timer,
            },
          };
        }),

      syncLiveSlideFromDeck: (presentationId, slideId) =>
        set((st) => {
          if (!st.live.isLive || st.live.presentationId !== presentationId) return st;
          if (!st.live.slide || st.live.slide.id !== slideId) return st;
          const pres = st.presentations.find((p) => p.id === presentationId);
          const deck = pres?.slides.find((x) => x.id === slideId);
          if (!deck) return st;
          return {
            live: { ...st.live, slide: cloneSlide(deck), tick: st.live.tick + 1 },
          };
        }),

      addTimerSlide: (presentationId, mode, afterSlideId) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        if (!pres) return null;
        const base = blankPresentation().slides[0];
        const label =
          mode === "countup" ? "Count Up" : mode === "break" ? "Break Timer" : "Countdown";
        const slide: Slide = {
          ...base,
          id: uid(),
          name: label,
          kind: "timer",
          objects: base.objects.map((o) => ({ ...o })),
        };
        slide.timer = {
          ...slide.timer,
          visible: true,
          mode,
          duration: mode === "countup" ? 0 : 600,
        };
        slide.title = { ...slide.title, visible: false };
        slide.message = {
          ...slide.message,
          visible: mode === "break",
          text: mode === "break" ? "Back at {return}" : "",
        };
        slide.clock = { ...slide.clock, visible: false };
        set((st) => ({
          past: [...st.past.slice(-49), st.presentations],
          future: [],
          presentations: patchPresentation(st.presentations, presentationId, (p) => {
            const idx = afterSlideId
              ? p.slides.findIndex((x) => x.id === afterSlideId)
              : p.slides.length - 1;
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, slide);
            return { ...p, slides };
          }),
          selectedSlideId: slide.id,
        }));
        return slide.id;
      },

      addSlideFromMedia: (presentationId, path, fileType, name, afterSlideId) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        if (!pres) return;
        const base = blankPresentation().slides[0];
        const slide: Slide = {
          ...base,
          id: uid(),
          name: name || (fileType === "video" ? "Video" : "Image"),
          kind: fileType === "video" ? "video" : fileType === "audio" ? "audio" : "image",
          objects: base.objects.map((o) => ({ ...o })),
        };
        slide.media = {
          ...slide.media,
          enabled: true,
          visible: true,
          path,
          file: undefined,
          fileType,
          autoplay: fileType !== "image",
          playing: fileType !== "image",
          loop: false,
          muted: false,
          volume: 1,
          position: { x: 0.5, y: 0.5 },
          size: { width: 0.8, height: 0.8 },
        };
        // a media slide is the video/image — no countdown clutter by default
        slide.timer = { ...slide.timer, visible: false };
        slide.clock = { ...slide.clock, visible: false };
        slide.message = { ...slide.message, visible: false };
        slide.title = { ...slide.title, visible: false };
        set((st) => ({
          past: [...st.past.slice(-49), st.presentations],
          future: [],
          presentations: patchPresentation(st.presentations, presentationId, (p) => {
            const idx = afterSlideId
              ? p.slides.findIndex((x) => x.id === afterSlideId)
              : p.slides.length - 1;
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, slide);
            return { ...p, slides };
          }),
          selectedSlideId: slide.id,
        }));
      },

      pasteSlide: (presentationId, afterSlideId) => {
        const clip = get().slideClipboard;
        if (!clip) return null;
        const slide: Slide = {
          ...JSON.parse(JSON.stringify(clip)),
          id: uid(),
        };
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            const idx = afterSlideId
              ? p.slides.findIndex((x) => x.id === afterSlideId)
              : p.slides.length - 1;
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, slide);
            return { ...p, slides };
          }),
          selectedSlideId: slide.id,
        }));
        return slide.id;
      },

      // --- Milestone F implementations ---
      songs: [],
      selectedSongId: null,
      selectSong: (id) => set({ selectedSongId: id }),
      customDesigns: [],
      addCustomDesign: (d) => {
        const id = uid();
        set((s) => ({ customDesigns: [...s.customDesigns, { id, ...d }] }));
        return id;
      },
      removeCustomDesign: (id) =>
        set((s) => ({ customDesigns: s.customDesigns.filter((d) => d.id !== id) })),

      zoom: { mode: "mirror", source: null, showLyrics: true, pip: null },
      setZoomMode: (mode) => set((s) => ({ zoom: { ...s.zoom, mode } })),
      setZoomSource: (source) => set((s) => ({ zoom: { ...s.zoom, source } })),
      setZoomShowLyrics: (v) => set((s) => ({ zoom: { ...s.zoom, showLyrics: v } })),
      setZoomPip: (pip) => set((s) => ({ zoom: { ...s.zoom, pip } })),
      themes: BUILTIN_THEMES,
      hiddenBuiltinThemeIds: [],

      createSong: (title) => {
        const song = blankSong(title);
        set((s) => ({ songs: [...s.songs, song] }));
        return song.id;
      },

      importSongs: (songs) => {
        if (!songs.length) return 0;
        // Hymn-book songs carry a stable identity (book + number) from their
        // source files, so re-importing a folder REPLACES those entries
        // instead of duplicating them — e.g. after a parser improvement
        // fixes previously skipped files. Numberless songs always append.
        set((s) => {
          const keyOf = (song: Song) =>
            song.number != null ? `${song.book ?? "new-song"}:${song.number}` : null;
          const incoming = new Map<string, Song>();
          const appending: Song[] = [];
          for (const song of songs) {
            const key = keyOf(song);
            if (key) incoming.set(key, song);
            else appending.push(song);
          }
          const replaced = new Set<string>();
          const merged = s.songs.map((existing) => {
            const key = keyOf(existing);
            if (key && incoming.has(key)) {
              replaced.add(key);
              return incoming.get(key)!;
            }
            return existing;
          });
          for (const [key, song] of incoming) {
            if (!replaced.has(key)) merged.push(song);
          }
          return { songs: [...merged, ...appending] };
        });
        return songs.length;
      },
      updateSong: (id, fn) =>
        set((s) => ({
          songs: s.songs.map((song) =>
            song.id === id ? { ...song, ...fn(song), updatedAt: Date.now() } : song,
          ),
        })),

      deleteSong: (id) => set((s) => ({ songs: s.songs.filter((song) => song.id !== id) })),

      createTheme: (name) => {
        const theme: Theme = {
          id: uid(),
          name: name || "New Theme",
          background: { type: "solid", value: "#000000", brightness: 1, blur: 0, opacity: 1, visible: true },
          title: { fontFamily: "Inter", color: "#ffffff" },
          body: { fontFamily: "Inter", color: "#ffffff" },
          accent: { fontFamily: "Inter", color: "#ffffff" },
          shadow: { enabled: false, color: "#000000", blur: 0, x: 0, y: 0 },
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        set((s) => ({ themes: [...s.themes, theme] }));
        return theme.id;
      },
      renameTheme: (id, name) =>
        set((s) => ({
          themes: s.themes.map((t) => (t.id === id ? { ...t, name, updatedAt: Date.now() } : t)),
        })),
      deleteTheme: (id) =>
        set((s) => {
          const theme = s.themes.find((t) => t.id === id);
          if (!theme) return s;
          if (theme.builtin) {
            return {
              themes: s.themes.filter((t) => t.id !== id),
              hiddenBuiltinThemeIds: s.hiddenBuiltinThemeIds.includes(id)
                ? s.hiddenBuiltinThemeIds
                : [...s.hiddenBuiltinThemeIds, id],
            };
          }
          return { themes: s.themes.filter((t) => t.id !== id) };
        }),
      saveSlideAsTheme: (presentationId, slideId, name) => {
        const pres = get().presentations.find((p) => p.id === presentationId);
        const slide = pres?.slides.find((sl) => sl.id === slideId);
        if (!slide) return null;
        const theme = themeFromSlide(slide, name || "New Theme");
        set((s) => ({ themes: [...s.themes, theme] }));
        return theme.id;
      },
      applyTheme: (presentationId, slideId, themeId) => {
        const theme = get().themes.find((t) => t.id === themeId);
        if (!theme) return;
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => ({
            ...p,
            slides: p.slides.map((sl) =>
              sl.id === slideId ? ({ ...sl, ...reskinSlide(sl, theme) } as Slide) : sl,
            ),
          })),
        }));
      },
      applyThemeToPresentation: (presentationId, themeId) => {
        const theme = get().themes.find((t) => t.id === themeId);
        if (!theme) return;
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => ({
            ...p,
            themeId,
            slides: p.slides.map((sl) => ({ ...sl, ...reskinSlide(sl, theme) } as Slide)),
          })),
        }));
      },

      insertSlides: (presentationId, newSlides, afterSlideId) => {
        if (!newSlides.length) return;
        set((s) => ({
          past: [...s.past.slice(-49), s.presentations],
          future: [],
          presentations: patchPresentation(s.presentations, presentationId, (p) => {
            const idx = afterSlideId
              ? p.slides.findIndex((x) => x.id === afterSlideId)
              : p.slides.length - 1;
            const slides = [...p.slides];
            slides.splice(idx + 1, 0, ...newSlides);
            return { ...p, slides };
          }),
          selectedSlideId: newSlides[0].id,
        }));
      },

      sendAdhocSlideLive: (slide) =>
        set((st) => ({
          live: {
            ...st.live,
            isLive: true,
            presentationId: null,
            slideIndex: 0,
            blackout: false,
            clearAll: false,
            mediaPlaying: null,
            slide: cloneSlide(slide),
            adhocSlides: undefined,
            adhocSongId: undefined,
            lyrics: undefined,
            timer: freshLiveTimer(),
            tick: st.live.tick + 1,
          },
        })),

      sendSongLive: (song, startIndex = 0) => {
        const lines = song.sections
          .filter((s) => s.text.trim().length > 0)
          .map((s) => ({
            text: s.text.trim(),
            isTitle: /^title$/i.test(s.label.trim()),
          }));
        if (!lines.length) return;
        set((st) => {
          // FOLLOW PRESENT: when something is already live, it stays — the
          // lyrics overlay floats above it and the deck context survives, so
          // the operator can swap slides underneath the banner mid-song.
          // Only when nothing is live do we put up a plate: a clean slide
          // carrying just the song's background (or the default scene).
          const keepCurrent = st.live.isLive && st.live.slide != null;
          let slidePatch: Partial<typeof st.live> = {};
          if (!keepCurrent) {
            const plate = cleanSlide("song", song.title);
            if (song.background) plate.background = { ...song.background };
            slidePatch = {
              presentationId: null,
              slideIndex: 0,
              slide: plate,
            };
          }
          return {
            live: {
              ...st.live,
              ...slidePatch,
              isLive: true,
              blackout: false,
              clearAll: false,
              mediaPlaying: null,
              adhocSlides: undefined,
              adhocSongId: undefined,
              lyrics: {
                songId: song.id,
                title: song.title,
                number: song.number,
                book: song.book,
                design: song.design,
                lines,
                index: Math.max(0, Math.min(lines.length - 1, startIndex)),
              },
              timer: freshLiveTimer(),
              lyricsHidden: false,
              tick: st.live.tick + 1,
            },
          };
        });
      },

      lyricsGoTo: (index) =>
        set((st) => {
          if (!st.live.lyrics) return st;
          const len = st.live.lyrics.lines.length;
          const idx = Math.max(0, Math.min(len - 1, index));
          return {
            live: {
              ...st.live,
              lyrics: { ...st.live.lyrics, index: idx },
              tick: st.live.tick + 1,
            },
          };
        }),

      lyricsStop: () =>
        set((st) => {
          if (!st.live.lyrics) return st;
          return { live: { ...st.live, lyrics: undefined, tick: st.live.tick + 1 } };
        }),

      setOverlaySource: (source) =>
        set((st) => ({
          live: { ...st.live, source, tick: st.live.tick + 1 },
        })),

      lyricsToggleHidden: () =>
        set((st) => {
          if (!st.live.lyrics) return st;
          return {
            live: { ...st.live, lyricsHidden: !st.live.lyricsHidden, tick: st.live.tick + 1 },
          };
        }),

      // Deck-only copies of the liveNext/livePrev deck branches — the lyric
      // overlay is neither stepped nor cleared, it rides along untouched.
      liveNextDeck: () =>
        set((st) => {
          if (navThrottled()) return st;
          if (!st.live.presentationId && st.live.adhocSlides?.length) {
            const len = st.live.adhocSlides.length;
            const next = Math.min(len, st.live.slideIndex + 1);
            if (next === st.live.slideIndex) return st;
            if (next === len) {
              return {
                live: { ...st.live, slideIndex: len, tick: st.live.tick + 1, mediaPlaying: null, slide: null, timer: freshLiveTimer() },
              };
            }
            return {
              live: { ...st.live, slideIndex: next, tick: st.live.tick + 1, mediaPlaying: null, slide: cloneSlide(st.live.adhocSlides[next]), timer: freshLiveTimer() },
            };
          }
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const next = Math.min(pres.slides.length - 1, st.live.slideIndex + 1);
          if (next === st.live.slideIndex) return st;
          return {
            live: { ...st.live, slideIndex: next, tick: st.live.tick + 1, mediaPlaying: null, slide: cloneSlide(pres.slides[next]), timer: freshLiveTimer() },
          };
        }),

      livePrevDeck: () =>
        set((st) => {
          if (navThrottled()) return st;
          if (!st.live.presentationId && st.live.adhocSlides?.length) {
            const len = st.live.adhocSlides.length;
            const prev = st.live.slideIndex >= len ? len - 1 : Math.max(0, st.live.slideIndex - 1);
            if (prev === st.live.slideIndex) return st;
            return {
              live: { ...st.live, slideIndex: prev, tick: st.live.tick + 1, mediaPlaying: null, slide: cloneSlide(st.live.adhocSlides[prev]), timer: freshLiveTimer() },
            };
          }
          const pres = st.presentations.find((p) => p.id === st.live.presentationId);
          if (!pres) return st;
          const prev = Math.max(0, st.live.slideIndex - 1);
          if (prev === st.live.slideIndex) return st;
          return {
            live: { ...st.live, slideIndex: prev, tick: st.live.tick + 1, mediaPlaying: null, slide: cloneSlide(pres.slides[prev]), timer: freshLiveTimer() },
          };
        }),

    }),
    {
      name: "animo-studio-engine",
      storage: createJSONStorage(() => debouncedStorage("animo-studio-engine") as never),
      // editing session state (history, clipboard, selection) is transient —
      // only the library itself is persisted.
      partialize: (s) => ({
        presentations: s.presentations,
        activePresentationId: s.activePresentationId,
        selectedSlideId: s.selectedSlideId,
        seeded: s.seeded,
        songs: s.songs,
        selectedSongId: s.selectedSongId,
        customDesigns: s.customDesigns,
        zoom: s.zoom,
        themes: s.themes.filter((t) => !t.builtin),
        hiddenBuiltinThemeIds: s.hiddenBuiltinThemeIds,
      }),
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as { themes?: Theme[] };
        const merged = { ...current, ...p } as typeof current;
        const hidden = new Set((p as { hiddenBuiltinThemeIds?: string[] }).hiddenBuiltinThemeIds ?? []);
        merged.themes = [
          ...BUILTIN_THEMES.filter((t) => !hidden.has(t.id)),
          ...(p.themes ?? []).filter((t) => !t.builtin),
        ];
        return merged;
      },
      migrate: (persisted, version) => {
        const state = persisted as {
          presentations?: { slides?: { clock?: { showSeconds?: boolean } }[] }[];
        };
        if (version < 1 && state?.presentations) {
          // v1: clocks inherited showSeconds:false from timer preset defaults —
          // a value nobody ever chose deliberately (the toggle didn't exist in
          // the workspace yet). The operator expectation is seconds ON, so flip
          // every existing clock once; the inspector checkbox remains the
          // authority from here on.
          for (const pres of state.presentations) {
            for (const slide of pres.slides ?? []) {
              if (slide.clock) slide.clock.showSeconds = true;
            }
          }
        }
        return persisted as never;
      },
    },
  ),
);
