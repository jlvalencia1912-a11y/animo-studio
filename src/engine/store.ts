// Central presentation-engine store. zustand/persist writes every mutation
// to localStorage, which gives autosave + crash recovery inherently: the
// library is always on disk as the user edits.
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Presentation, Slide } from "./types";
import { uid } from "./types";
import { blankPresentation, presentationFromPreset, readTimerPresets } from "./migrate";

interface EngineState {
  presentations: Presentation[];
  activePresentationId: string | null;
  selectedSlideId: string | null;
  /** True once starter presets have been imported (one-time seed). */
  seeded: boolean;

  // Presentation CRUD
  createPresentation: (name?: string) => string;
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
    }),
    {
      name: "animo-studio-engine",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
