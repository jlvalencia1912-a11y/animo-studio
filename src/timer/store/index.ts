import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getPresetBackground } from "../config/backgrounds";
import {
  fetchBiblePassage,
  preloadBibleChapter,
  parseReference,
  ensureBibleObjects,
  syncBibleVerseObject,
  syncBibleReferenceObject,
  mapBibleObjectUpdateToBibleConfig,
} from "../utils/bible";
import { getBibleApiKey } from "../utils/keyring";
import {
  type AppSettings,
  type Preset,
  type PresentationState,
  type TimerConfig,
  type MessageConfig,
  type TitleConfig,
  type BackgroundConfig,
  type MediaConfig,
  type ClockConfig,
  type BibleConfig,
  type BibleVerse,
  type SongConfig,
  type CanvasObject,
  type TextBoxConfig,
  type ThemeMode,
  type TimerState,
  DEFAULT_PRESET,
  DEFAULT_BIBLE_SETTINGS,
  STARTER_PRESETS,
  createPreset,
  BIBLE_VERSE_OBJECT_ID,
  BIBLE_REFERENCE_OBJECT_ID,
} from "../types";

interface EditorState {
  activePresetId: string;
  selectedObjectId?: string;
  selectedObjectIds: string[];
  presentationMode: boolean;
  tab: "timer" | "message" | "title" | "background" | "media" | "objects" | "presets" | "settings" | "bible" | "songs" | "live";
}

interface BackgroundHistoryEntry {
  presetId: string;
  background: BackgroundConfig;
}

interface State {
  settings: AppSettings;
  presets: Preset[];
  editor: EditorState;
  timerState: TimerState;
  remainingSeconds: number;
  now: number;
  live: PresentationState | null;
  backgroundUndoStack: BackgroundHistoryEntry[];
  backgroundRedoStack: BackgroundHistoryEntry[];
}

interface Actions {
  // Settings
  setTheme: (theme: ThemeMode) => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  setBranding: (branding: Partial<AppSettings["branding"]>) => void;
  setDefaultBackground: (id?: string) => void;
  toggleBackgroundFavorite: (id: string) => void;
  recordRecentBackground: (id: string) => void;
  applyBackgroundToAllPresets: (background: BackgroundConfig) => void;
  undoBackground: () => void;
  redoBackground: () => void;

  // Presets
  addPreset: (name: string) => string;
  updatePreset: (id: string, updates: Partial<Preset>) => void;
  deletePreset: (id: string) => void;
  duplicatePreset: (id: string) => string;
  reorderPresets: (ids: string[]) => void;
  setDefaultPreset: (id: string) => void;
  importPresets: (presets: Preset[]) => void;
  setActivePreset: (id: string) => void;

  // Active preset editing (edit window preview)
  updateTimer: (timer: Partial<TimerConfig>) => void;
  updateMessage: (message: Partial<MessageConfig>) => void;
  updateTitle: (title: Partial<TitleConfig>) => void;
  updateBackground: (background: Partial<BackgroundConfig>) => void;
  updateMedia: (media: Partial<MediaConfig>) => void;
  updateClock: (clock: Partial<ClockConfig>) => void;
  updateBible: (bible: Partial<BibleConfig>) => void;
  navigateBibleVerse: (direction: "next" | "prev") => void;
  setBibleVerseIndex: (index: number) => void;
  extendBiblePassage: (direction: "next" | "prev") => Promise<void>;
  updateSong: (song: Partial<SongConfig>) => void;
  addObject: (object: CanvasObject) => void;
  updateObject: (id: string, updates: Partial<CanvasObject>) => void;
  deleteObject: (id: string) => void;
  deleteSelectedObjects: () => void;
  setSelectedObject: (id?: string) => void;
  selectObjects: (ids: string[]) => void;
  toggleObjectSelection: (id: string) => void;
  clearObjectSelection: () => void;
  nudgeSelectedObjects: (dx: number, dy: number) => void;
  duplicateObject: (id: string) => void;
  duplicateSelectedObjects: () => void;
  reorderObjects: (ids: string[]) => void;

  // Timer control (edit timer)
  startTimer: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  setRemainingSeconds: (seconds: number) => void;
  tick: () => void;

  // Editor
  setTab: (tab: EditorState["tab"]) => void;
  setPresentationMode: (mode: boolean) => void;

  // Publish edit state to live / presentation
  publish: () => void;
}

const initialPresets = STARTER_PRESETS.map((p) => ({ ...p }));

const makePresentationMedia = (media: MediaConfig): MediaConfig => {
  if (media.path) {
    return { ...media, file: convertFileSrc(media.path) };
  }
  return media;
};

const makePresentationState = (preset: Preset, timerState: TimerState, remainingSeconds: number, now: number): PresentationState => ({
  presetId: preset.id,
  timer: preset.timer,
  message: preset.message,
  title: preset.title,
  background: preset.background,
  media: makePresentationMedia(preset.media),
  clock: preset.clock,
  bible: preset.bible,
  song: preset.song,
  objects: preset.objects,
  timerState,
  remainingSeconds,
  now,
});

export const useAppStore = create<State & Actions>()(
  persist(
    (set, get) => ({
      settings: {
        theme: "system",
        interfaceScale: 1,
        sidebarOpen: true,
        fullscreen: false,
        audio: DEFAULT_PRESET.audio,
        autoApply: false,
        branding: {
          splashScreen: true,
          startupAnimation: true,
          startupSound: false,
          startupVolume: 0.5,
          hasSeenSplash: false,
        },
        bible: DEFAULT_BIBLE_SETTINGS,
        defaultPresetId: initialPresets[0]?.id,
        defaultBackgroundId: undefined,
        backgroundFavorites: [],
        recentBackgroundIds: [],
        lastPresetId: initialPresets[0]?.id,
      },
      presets: initialPresets,
      editor: {
        activePresetId: initialPresets[0]?.id,
        selectedObjectId: undefined,
        selectedObjectIds: [],
        tab: "timer",
        presentationMode: false,
      },
      timerState: "idle",
      remainingSeconds: DEFAULT_PRESET.timer.duration,
      now: Date.now(),
      live: null,
      backgroundUndoStack: [],
      backgroundRedoStack: [],

      setTheme: (theme) => set((state) => ({ settings: { ...state.settings, theme } })),
      updateSettings: (settings) =>
        set((state) => ({ settings: { ...state.settings, ...settings } })),
      setBranding: (branding) =>
        set((state) => ({
          settings: { ...state.settings, branding: { ...state.settings.branding, ...branding } },
        })),
      setDefaultBackground: (id) =>
        set((state) => ({ settings: { ...state.settings, defaultBackgroundId: id } })),
      toggleBackgroundFavorite: (id) =>
        set((state) => {
          const favorites = state.settings.backgroundFavorites ?? [];
          const backgroundFavorites = favorites.includes(id)
            ? favorites.filter((favorite) => favorite !== id)
            : [...favorites, id];
          return { settings: { ...state.settings, backgroundFavorites } };
        }),
      recordRecentBackground: (id) =>
        set((state) => ({
          settings: {
            ...state.settings,
            recentBackgroundIds: [id, ...(state.settings.recentBackgroundIds ?? []).filter((recent) => recent !== id)].slice(0, 12),
          },
        })),
      applyBackgroundToAllPresets: (background) =>
        set((state) => ({
          presets: state.presets.map((preset) => ({
            ...preset,
            background: { ...background },
            updatedAt: Date.now(),
          })),
        })),
      undoBackground: () =>
        set((state) => {
          const entry = state.backgroundUndoStack[state.backgroundUndoStack.length - 1];
          if (!entry) return state;
          const current = state.presets.find((preset) => preset.id === entry.presetId)?.background;
          if (!current) return { backgroundUndoStack: state.backgroundUndoStack.slice(0, -1) };
          return {
            presets: state.presets.map((preset) =>
              preset.id === entry.presetId
                ? { ...preset, background: entry.background, updatedAt: Date.now() }
                : preset,
            ),
            backgroundUndoStack: state.backgroundUndoStack.slice(0, -1),
            backgroundRedoStack: [...state.backgroundRedoStack, { presetId: entry.presetId, background: current }].slice(-50),
          };
        }),
      redoBackground: () =>
        set((state) => {
          const entry = state.backgroundRedoStack[state.backgroundRedoStack.length - 1];
          if (!entry) return state;
          const current = state.presets.find((preset) => preset.id === entry.presetId)?.background;
          if (!current) return { backgroundRedoStack: state.backgroundRedoStack.slice(0, -1) };
          return {
            presets: state.presets.map((preset) =>
              preset.id === entry.presetId
                ? { ...preset, background: entry.background, updatedAt: Date.now() }
                : preset,
            ),
            backgroundRedoStack: state.backgroundRedoStack.slice(0, -1),
            backgroundUndoStack: [...state.backgroundUndoStack, { presetId: entry.presetId, background: current }].slice(-50),
          };
        }),

      addPreset: (name) => {
        const preset = createPreset(name);
        const presetBackground = getPresetBackground(get().settings.defaultBackgroundId);
        if (presetBackground) {
          preset.background = {
            ...preset.background,
            type: "image",
            value: presetBackground.image,
            presetId: presetBackground.id,
          };
        }
        set((state) => ({
          presets: [...state.presets, preset],
          editor: { ...state.editor, activePresetId: preset.id },
          remainingSeconds: preset.timer.duration,
          timerState: "idle",
        }));
        return preset.id;
      },

      updatePreset: (id, updates) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p,
          ),
        })),

      deletePreset: (id) =>
        set((state) => {
          const presets = state.presets.filter((p) => p.id !== id);
          let activeId = state.editor.activePresetId;
          if (activeId === id) {
            activeId = presets[0]?.id ?? "";
          }
          return {
            presets,
            editor: { ...state.editor, activePresetId: activeId },
            remainingSeconds:
              presets.find((p) => p.id === activeId)?.timer.duration ??
              DEFAULT_PRESET.timer.duration,
            timerState: "idle",
          };
        }),

      duplicatePreset: (id) => {
        const source = get().presets.find((p) => p.id === id);
        if (!source) return id;
        const copy: Preset = {
          ...source,
          id: crypto.randomUUID(),
          name: `${source.name} Copy`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          favorite: false,
        };
        set((state) => ({ presets: [...state.presets, copy] }));
        return copy.id;
      },

      reorderPresets: (ids) =>
        set((state) => {
          const map = new Map(state.presets.map((p) => [p.id, p]));
          const presets = ids.map((id) => map.get(id)).filter(Boolean) as Preset[];
          return { presets };
        }),

      setDefaultPreset: (id) =>
        set((state) => ({
          settings: { ...state.settings, defaultPresetId: id, lastPresetId: id },
        })),

      importPresets: (presets) =>
        set((state) => {
          const existing = new Map(state.presets.map((p) => [p.id, p]));
          const merged = [...state.presets];
          for (const preset of presets) {
            const withId = { ...preset, id: crypto.randomUUID(), updatedAt: Date.now() };
            if (existing.has(preset.id)) {
              const idx = merged.findIndex((p) => p.id === preset.id);
              merged[idx] = withId;
            } else {
              merged.push(withId);
            }
          }
          return { presets: merged };
        }),

      setActivePreset: (id) => {
        const preset = get().presets.find((p) => p.id === id);
        if (!preset) return;
        set((state) => ({
          editor: { ...state.editor, activePresetId: id },
          settings: { ...state.settings, lastPresetId: id },
          remainingSeconds: preset.timer.duration,
          timerState: "idle",
        }));
        get().publish();
      },

      updateTimer: (timer) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const updated = { ...active.timer, ...timer };
          const isDurationChange = timer.duration !== undefined && timer.duration !== active.timer.duration;
          return {
            presets: state.presets.map((p) =>
              p.id === active.id ? { ...p, timer: updated, updatedAt: Date.now() } : p,
            ),
            remainingSeconds: isDurationChange && state.timerState === "idle"
              ? updated.duration
              : state.remainingSeconds,
          };
        }),

      updateMessage: (message) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === state.editor.activePresetId
              ? { ...p, message: { ...p.message, ...message }, updatedAt: Date.now() }
              : p,
          ),
        })),

      updateTitle: (title) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === state.editor.activePresetId
              ? { ...p, title: { ...p.title, ...title }, updatedAt: Date.now() }
              : p,
          ),
        })),

      updateBackground: (background) =>
        set((state) => {
          const active = state.presets.find((preset) => preset.id === state.editor.activePresetId);
          if (!active) return state;
          const nextBackground = { ...active.background, ...background };
          if (JSON.stringify(nextBackground) === JSON.stringify(active.background)) return state;
          return {
            presets: state.presets.map((preset) =>
              preset.id === active.id
                ? { ...preset, background: nextBackground, updatedAt: Date.now() }
                : preset,
            ),
            backgroundUndoStack: [...state.backgroundUndoStack, { presetId: active.id, background: active.background }].slice(-50),
            backgroundRedoStack: [],
          };
        }),

      updateMedia: (media) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === state.editor.activePresetId
              ? { ...p, media: { ...p.media, ...media }, updatedAt: Date.now() }
              : p,
          ),
        })),

      updateClock: (clock) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === state.editor.activePresetId
              ? { ...p, clock: { ...p.clock, ...clock }, updatedAt: Date.now() }
              : p,
          ),
        })),

      updateBible: (bible) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextBible = { ...active.bible, ...bible };
          const objects = ensureBibleObjects(active.objects, nextBible).map((obj) => {
            if (obj.id === BIBLE_VERSE_OBJECT_ID) {
              return syncBibleVerseObject(obj as TextBoxConfig, nextBible, bible) as CanvasObject;
            }
            if (obj.id === BIBLE_REFERENCE_OBJECT_ID) {
              return syncBibleReferenceObject(obj as TextBoxConfig, nextBible, bible) as CanvasObject;
            }
            return obj;
          });
          const nextPreset = { ...active, bible: nextBible, objects, updatedAt: Date.now() };
          const nextLive = state.live
            ? {
                ...state.live,
                bible: nextBible,
                objects,
                now: Date.now(),
              }
            : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            live: nextLive,
          };
        }),

      navigateBibleVerse: (direction) => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        if (!active) return;
        const bible = active.bible;
        if (!bible.verses.length) return;
        const step = Math.max(1, Math.min(5, bible.versesPerSlide || 1));
        const delta = direction === "next" ? step : -step;
        const nextIndex = Math.max(0, Math.min(bible.verses.length - 1, bible.currentVerseIndex + delta));
        if (nextIndex === bible.currentVerseIndex) return;
        get().updateBible({ currentVerseIndex: nextIndex });
      },

      setBibleVerseIndex: (index) => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        if (!active) return;
        const bible = active.bible;
        if (!bible.verses.length) return;
        const nextIndex = Math.max(0, Math.min(bible.verses.length - 1, index));
        if (nextIndex === bible.currentVerseIndex) return;
        get().updateBible({ currentVerseIndex: nextIndex });
      },

      extendBiblePassage: async (direction) => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        if (!active) return;
        const bible = active.bible;
        if (!bible.verses.length) return;
        const currentVerse = bible.verses[bible.currentVerseIndex];
        if (!currentVerse) return;
        const parsed = parseReference(bible.reference);
        if (!parsed) return;

        const nextVerseNumber = direction === "next" ? currentVerse.number + 1 : currentVerse.number - 1;
        if (nextVerseNumber < 1) return;

        // Ensure the chapter is cached (will fetch the whole chapter if needed)
        const apiKey = await getBibleApiKey().catch(() => null);
        await preloadBibleChapter(bible.reference, bible.translation, state.settings.bible, apiKey || undefined);

        const reference = `${parsed.book} ${parsed.chapter}:${nextVerseNumber}`;
        const result = await fetchBiblePassage(reference, bible.translation, state.settings.bible, apiKey || undefined);
        if (result.error || !result.verses.length) return;

        const newVerse: BibleVerse = result.verses[0];
        let nextVerses: BibleVerse[];
        let nextIndex: number;
        let nextText: string;

        if (direction === "next") {
          nextVerses = [...bible.verses, newVerse];
          nextIndex = bible.verses.length;
          nextText = bible.text ? `${bible.text}\n${newVerse.text}` : newVerse.text;
        } else {
          nextVerses = [newVerse, ...bible.verses];
          nextIndex = 0;
          nextText = bible.text ? `${newVerse.text}\n${bible.text}` : newVerse.text;
        }

        get().updateBible({
          verses: nextVerses,
          currentVerseIndex: nextIndex,
          text: nextText,
        });
      },

      updateSong: (song) =>
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === state.editor.activePresetId
              ? { ...p, song: { ...p.song, ...song }, updatedAt: Date.now() }
              : p,
          ),
        })),

      addObject: (object) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextObjects = [...active.objects, object];
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            editor: {
              ...state.editor,
              selectedObjectId: object.id,
              selectedObjectIds: [object.id],
            },
            live: nextLive,
          };
        }),

      updateObject: (id, updates) =>
        set((state) => {
          if (id === BIBLE_VERSE_OBJECT_ID || id === BIBLE_REFERENCE_OBJECT_ID) {
            const active = state.presets.find((p) => p.id === state.editor.activePresetId);
            if (!active) return state;
            const biblePatch = mapBibleObjectUpdateToBibleConfig(id, updates as Partial<TextBoxConfig>, active.bible);
            const nextBible = { ...active.bible, ...biblePatch };
            const baseObjects = ensureBibleObjects(active.objects, nextBible);
            const nextObjects = baseObjects.map((obj) => {
              if (obj.id === BIBLE_VERSE_OBJECT_ID) {
                const synced = syncBibleVerseObject(obj as TextBoxConfig, nextBible, biblePatch);
                if (obj.id === id) {
                  const { text, visible, ...rest } = updates as any;
                  return { ...synced, ...rest };
                }
                return synced;
              }
              if (obj.id === BIBLE_REFERENCE_OBJECT_ID) {
                const synced = syncBibleReferenceObject(obj as TextBoxConfig, nextBible, biblePatch);
                if (obj.id === id) {
                  const { text, visible, ...rest } = updates as any;
                  return { ...synced, ...rest };
                }
                return synced;
              }
              return obj;
            });
            const nextPreset = { ...active, bible: nextBible, objects: nextObjects, updatedAt: Date.now() };
            const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
            return { presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)), live: nextLive };
          }
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextObjects = active.objects.map((obj) => (obj.id === id ? { ...obj, ...updates } : obj));
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            live: nextLive,
          };
        }),

      deleteObject: (id) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextObjects = active.objects.filter((obj) => obj.id !== id);
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            editor: {
              ...state.editor,
              selectedObjectId: undefined,
              selectedObjectIds: state.editor.selectedObjectIds.filter((sid) => sid !== id),
            },
            live: nextLive,
          };
        }),

      deleteSelectedObjects: () =>
        set((state) => {
          const selected = new Set(state.editor.selectedObjectIds);
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextObjects = active.objects.filter((obj) => !selected.has(obj.id));
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            editor: {
              ...state.editor,
              selectedObjectId: undefined,
              selectedObjectIds: [],
            },
            live: nextLive,
          };
        }),

      setSelectedObject: (id) =>
        set((state) => ({
          editor: {
            ...state.editor,
            selectedObjectId: id,
            selectedObjectIds: id ? [id] : [],
          },
        })),

      selectObjects: (ids) =>
        set((state) => ({
          editor: {
            ...state.editor,
            selectedObjectId: ids[0],
            selectedObjectIds: ids,
          },
        })),

      toggleObjectSelection: (id) =>
        set((state) => {
          const selected = new Set(state.editor.selectedObjectIds);
          if (selected.has(id)) {
            selected.delete(id);
          } else {
            selected.add(id);
          }
          const ids = Array.from(selected);
          return {
            editor: {
              ...state.editor,
              selectedObjectId: ids[ids.length - 1],
              selectedObjectIds: ids,
            },
          };
        }),

      clearObjectSelection: () =>
        set((state) => ({
          editor: { ...state.editor, selectedObjectId: undefined, selectedObjectIds: [] },
        })),

      nudgeSelectedObjects: (dx, dy) =>
        set((state) => {
          const selected = new Set(state.editor.selectedObjectIds);
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const nextObjects = active.objects.map((obj) =>
            selected.has(obj.id) ? { ...obj, x: Math.max(0, Math.min(1, obj.x + dx)), y: Math.max(0, Math.min(1, obj.y + dy)) } : obj,
          );
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            live: nextLive,
          };
        }),

      duplicateObject: (id) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const source = active.objects.find((obj) => obj.id === id);
          if (!source) return state;
          const copy: CanvasObject = JSON.parse(JSON.stringify(source));
          (copy as any).id = crypto.randomUUID();
          (copy as any).x = Math.min(0.95, (copy as any).x + 0.02);
          (copy as any).y = Math.min(0.95, (copy as any).y + 0.02);
          const nextObjects = [...active.objects, copy];
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            editor: {
              ...state.editor,
              selectedObjectId: (copy as any).id,
              selectedObjectIds: [(copy as any).id],
            },
            live: nextLive,
          };
        }),

      duplicateSelectedObjects: () =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const idMap = new Map<string, string>();
          const copies: CanvasObject[] = [];
          for (const obj of active.objects) {
            if (!state.editor.selectedObjectIds.includes(obj.id)) continue;
            const copy = JSON.parse(JSON.stringify(obj));
            (copy as any).id = crypto.randomUUID();
            idMap.set(obj.id, (copy as any).id);
            copies.push(copy);
          }
          const newIds = copies.map((c) => (c as any).id);
          const nextObjects = [...active.objects, ...copies];
          const nextPreset = { ...active, objects: nextObjects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects: nextObjects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            editor: {
              ...state.editor,
              selectedObjectId: newIds[0],
              selectedObjectIds: newIds,
            },
            live: nextLive,
          };
        }),

      reorderObjects: (ids) =>
        set((state) => {
          const active = state.presets.find((p) => p.id === state.editor.activePresetId);
          if (!active) return state;
          const map = new Map(active.objects.map((o) => [o.id, o]));
          const objects = ids.map((id) => map.get(id)).filter(Boolean) as CanvasObject[];
          const nextPreset = { ...active, objects, updatedAt: Date.now() };
          const nextLive = state.live ? { ...state.live, objects, now: Date.now() } : null;
          return {
            presets: state.presets.map((p) => (p.id === active.id ? nextPreset : p)),
            live: nextLive,
          };
        }),

      startTimer: () => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        const editDuration = active?.timer.duration ?? DEFAULT_PRESET.timer.duration;
        const liveDuration = state.live?.timer.duration ?? editDuration;
        const next: Partial<State> = { timerState: "running", remainingSeconds: editDuration };
        if (state.live) {
          next.live = { ...state.live, timerState: "running", remainingSeconds: liveDuration };
        }
        set(next);
      },

      pauseTimer: () => {
        const state = get();
        const next: Partial<State> = { timerState: "paused" };
        if (state.live) {
          next.live = { ...state.live, timerState: "paused" };
        }
        set(next);
      },

      resumeTimer: () => {
        const state = get();
        const next: Partial<State> = { timerState: "running" };
        if (state.live) {
          next.live = { ...state.live, timerState: "running" };
        }
        set(next);
      },

      resetTimer: () => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        const editDuration = active?.timer.duration ?? DEFAULT_PRESET.timer.duration;
        const liveDuration = state.live?.timer.duration ?? editDuration;
        const next: Partial<State> = { timerState: "idle", remainingSeconds: editDuration };
        if (state.live) {
          next.live = { ...state.live, timerState: "idle", remainingSeconds: liveDuration };
        }
        set(next);
      },

      setRemainingSeconds: (seconds) => set({ remainingSeconds: seconds }),

      tick: () => {
        const state = get();
        const now = Date.now();
        const next: Partial<State> = { now };

        if (state.timerState === "running") {
          const editNext = state.remainingSeconds - 1;
          next.remainingSeconds = editNext <= 0 ? 0 : editNext;
          if (editNext <= 0) {
            next.timerState = "finished";
          }
        }

        if (state.live) {
          let liveNext = state.live.remainingSeconds;
          let liveTimerState = state.live.timerState;
          if (state.live.timerState === "running") {
            liveNext = Math.max(0, state.live.remainingSeconds - 1);
            liveTimerState = liveNext <= 0 ? "finished" : "running";
          }
          next.live = { ...state.live, remainingSeconds: liveNext, timerState: liveTimerState, now };
        }

        set(next);
      },

      publish: () => {
        const state = get();
        const active = state.presets.find((p) => p.id === state.editor.activePresetId);
        if (!active) return;
        set({
          live: makePresentationState(active, state.timerState, state.remainingSeconds, state.now),
        });
      },

      setTab: (tab) =>
        set((state) => ({ editor: { ...state.editor, tab } })),
      setPresentationMode: (presentationMode) =>
        set((state) => ({ editor: { ...state.editor, presentationMode } })),
    }),
    {
      name: "animotimer-storage",
      version: 7,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        settings: state.settings,
        presets: state.presets.map((preset) => {
          const media = preset.media;
          // The persisted video reference is media.path; media.file payloads
          // (data:/blob:/asset: URLs) are runtime-only and too large to persist.
          if (media?.file && (media.path || media.fileType === "video" || !media.file.startsWith("data:"))) {
            return { ...preset, media: { ...media, file: undefined } };
          }
          return preset;
        }),
        editor: {
          ...state.editor,
          presentationMode: false,
        },
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;

        // Migrate presets to include new fields
        state.presets = state.presets.map((p) => {
          const media = { ...DEFAULT_PRESET.media, ...p.media };
          if (media.file?.startsWith("blob:")) {
            media.file = undefined;
            media.fileType = undefined;
          }
          // A saved path is the authoritative video reference; any persisted
          // file payload is a stale runtime URL and must not survive restart.
          if (media.path && media.file && !media.file.startsWith("data:")) {
            media.file = undefined;
          }
          const legacyTranslation = p.bible?.translation;
          const migrationTranslation =
            typeof legacyTranslation === "string" && !["web", "kjv", "bbe", "custom"].includes(legacyTranslation)
              ? legacyTranslation
              : DEFAULT_BIBLE_SETTINGS.defaultTranslationId;
          const bible = {
            ...DEFAULT_PRESET.bible,
            ...(p.bible || {}),
            translation: migrationTranslation,
            referenceStyle: {
              ...DEFAULT_PRESET.bible.referenceStyle,
              ...(p.bible?.referenceStyle || {}),
            },
            showReference: p.bible?.showReference ?? true,
          };
          return {
            ...DEFAULT_PRESET,
            ...p,
            timer: { ...DEFAULT_PRESET.timer, ...p.timer },
            message: { ...DEFAULT_PRESET.message, ...p.message },
            title: {
              ...DEFAULT_PRESET.title,
              ...(p.title || {}),
              style: {
                ...DEFAULT_PRESET.title.style,
                ...(p.title?.style || {}),
                effect: p.title?.style?.effect ?? (p.title?.style?.animation ? "shimmer" : "none"),
              },
            },
            background: { ...DEFAULT_PRESET.background, ...p.background },
            media,
            clock: { ...DEFAULT_PRESET.clock, ...(p.clock || {}) },
            audio: { ...DEFAULT_PRESET.audio, ...(p.audio || {}) },
            bible,
            song: { ...DEFAULT_PRESET.song, ...(p.song || {}) },
            objects: ensureBibleObjects(
              (p.objects || []).map((obj) => ({
                ...("value" in obj ? DEFAULT_PRESET.objects.find(() => false) || {} : {}),
                ...obj,
                visible: obj.visible ?? true,
                locked: (obj as any).locked ?? false,
                borderWidth: (obj as any).borderWidth ?? 0,
                borderColor: (obj as any).borderColor ?? "#ffffff",
                borderRadius: (obj as any).borderRadius ?? 0,
              })),
              bible,
            ),
          };
        });

        // Migrate settings to include branding, autoApply, and bible settings
        const existingBranding = state.settings?.branding || {};
        const existingBible = state.settings?.bible || {};
        state.settings = {
          ...state.settings,
          autoApply: state.settings?.autoApply ?? false,
          backgroundFavorites: state.settings?.backgroundFavorites ?? [],
          recentBackgroundIds: state.settings?.recentBackgroundIds ?? [],
          branding: {
            splashScreen: existingBranding.splashScreen ?? true,
            startupAnimation: existingBranding.startupAnimation ?? true,
            startupSound: existingBranding.startupSound ?? false,
            startupVolume: existingBranding.startupVolume ?? 0.5,
            hasSeenSplash: existingBranding.hasSeenSplash ?? false,
          },
          bible: {
            ...DEFAULT_BIBLE_SETTINGS,
            ...existingBible,
            apiBibleEndpoint:
              existingBible.apiBibleEndpoint === "https://api.scripture.api.bible/v1"
                ? DEFAULT_BIBLE_SETTINGS.apiBibleEndpoint
                : existingBible.apiBibleEndpoint || DEFAULT_BIBLE_SETTINGS.apiBibleEndpoint,
            translations: existingBible.translations?.length ? existingBible.translations : DEFAULT_BIBLE_SETTINGS.translations,
          },
        };

        const lastId = state.settings.lastPresetId ?? state.settings.defaultPresetId ?? state.presets[0]?.id;
        const activeId = state.presets.find((p) => p.id === lastId)?.id ?? state.presets[0]?.id;
        state.editor.activePresetId = activeId;
        state.editor.selectedObjectId = state.editor.selectedObjectId;
        state.editor.selectedObjectIds = state.editor.selectedObjectIds || [];
        state.timerState = "idle";
        state.remainingSeconds = state.presets.find((p) => p.id === activeId)?.timer.duration ?? DEFAULT_PRESET.timer.duration;

        // Initialize live/published state from the active edit preset
        state.now = Date.now();
        const activePreset = state.presets.find((p) => p.id === activeId);
        if (activePreset) {
          state.live = makePresentationState(activePreset, state.timerState, state.remainingSeconds, state.now);
        }
      },
    },
  ),
);
