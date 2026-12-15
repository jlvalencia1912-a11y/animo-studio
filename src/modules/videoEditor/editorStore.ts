// VIDEO EDITOR MODULE — isolated state management. Own zustand store, own
// persistence key; touches no other store. Includes undo/redo history and
// multi-track editing actions (video / audio / text / image).
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { VEAudioClip, VEClip, VEImageClip, VEOverlayClip, VEProject, VETextClip } from "./types";
import { clipLen } from "./types";

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

type TrackSelection =
  | { kind: "video"; id: string }
  | { kind: "audio"; id: string }
  | { kind: "text"; id: string }
  | { kind: "image"; id: string }
  | { kind: "overlay"; id: string }
  | null;

interface EditorState {
  projects: VEProject[];
  activeProjectId: string | null;
  selected: TrackSelection;
  /** Playhead position in timeline seconds — volatile, not persisted. */
  playhead: number;
  /** One-shot seek request consumed by the preview player. */
  seekReq: number | null;
  playing: boolean;

  newProject: (name?: string) => void;
  openProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  deleteProject: (id: string) => void;
  saveProject: () => void; // explicit "save" — persistence is automatic, this confirms + bumps timestamp

  select: (sel: TrackSelection) => void;
  setPlayhead: (t: number) => void;
  seek: (t: number) => void;
  setPlaying: (p: boolean) => void;

  // video track
  addClips: (clips: Omit<VEClip, "id">[]) => void;
  removeClip: (clipId: string) => void;
  moveClip: (clipId: string, dir: -1 | 1) => void;
  reorderClip: (clipId: string, toIndex: number) => void;
  trimClip: (clipId: string, trimIn: number, trimOut: number) => void;
  updateClip: (clipId: string, patch: Partial<VEClip>) => void;
  splitClip: (clipId: string, atTimelineSec: number) => void;
  duplicateClip: (clipId: string) => void;

  // audio track
  addAudioClip: (clip: Omit<VEAudioClip, "id">) => void;
  updateAudioClip: (id: string, patch: Partial<VEAudioClip>) => void;
  addOverlayClip: (clip: Omit<VEOverlayClip, "id">) => void;
  updateOverlayClip: (id: string, patch: Partial<VEOverlayClip>) => void;
  removeOverlayClip: (id: string) => void;
  splitAudioClip: (id: string, atTimelineSec: number) => void;
  removeAudioClip: (id: string) => void;

  // text track
  addTextClip: (clip: Omit<VETextClip, "id">) => void;
  updateTextClip: (id: string, patch: Partial<VETextClip>) => void;
  removeTextClip: (id: string) => void;

  // image track
  addImageClip: (clip: Omit<VEImageClip, "id">) => void;
  updateImageClip: (id: string, patch: Partial<VEImageClip>) => void;
  removeImageClip: (id: string) => void;

  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

function touch(p: VEProject): VEProject {
  return { ...p, updatedAt: Date.now() };
}

/** Undo/redo history lives outside zustand persistence — snapshots of the
 *  active project's editing arrays, capped. */
let past: VEProject[] = [];
let future: VEProject[] = [];

function blankProject(id: string, name: string): VEProject {
  return {
    id,
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    clips: [],
    audioClips: [],
    textClips: [],
    imageClips: [],
    overlayClips: [],
  };
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set, get) => {
      /** Run a mutation against the active project, recording undo history.
       *  Rapid successive mutations (drag gestures) coalesce into ONE undo
       *  step — the snapshot from the gesture's start is already in `past`. */
      let lastPushAt = 0;
      const mutate = (fn: (p: VEProject) => VEProject) => {
        set((s) => {
          const cur = s.projects.find((p) => p.id === s.activeProjectId);
          if (!cur) return s;
          const now = Date.now();
          if (now - lastPushAt > 700) {
            past.push(JSON.parse(JSON.stringify(cur)));
            if (past.length > 60) past.shift();
            future = [];
          }
          lastPushAt = now;
          return {
            projects: s.projects.map((p) => (p.id === cur.id ? touch(fn(cur)) : p)),
            canUndo: true,
            canRedo: false,
          };
        });
      };

      const patchIn = <T extends { id: string }>(arr: T[], id: string, patch: Partial<T>): T[] =>
        arr.map((c) => (c.id === id ? { ...c, ...patch } : c));

      return {
        projects: [],
        activeProjectId: null,
        selected: null,
        playhead: 0,
        seekReq: null,
        playing: false,
        canUndo: false,
        canRedo: false,

        newProject: (name) => {
          const id = uid();
          past = [];
          future = [];
          set((s) => ({
            projects: [...s.projects, blankProject(id, name?.trim() || `Project ${s.projects.length + 1}`)],
            activeProjectId: id,
            selected: null,
            canUndo: false,
            canRedo: false,
          }));
        },

        openProject: (id) => {
          past = [];
          future = [];
          set({ activeProjectId: id, selected: null, canUndo: false, canRedo: false, playhead: 0, playing: false });
        },

        renameProject: (id, name) =>
          set((s) => ({ projects: s.projects.map((p) => (p.id === id ? touch({ ...p, name }) : p)) })),

        deleteProject: (id) =>
          set((s) => ({
            projects: s.projects.filter((p) => p.id !== id),
            activeProjectId: s.activeProjectId === id ? null : s.activeProjectId,
          })),

        saveProject: () =>
          set((s) => ({ projects: s.projects.map((p) => (p.id === s.activeProjectId ? touch(p) : p)) })),

        select: (sel) => set({ selected: sel }),
        setPlayhead: (t) => set({ playhead: t }),
        seek: (t) => set({ seekReq: t, playhead: t }),
        setPlaying: (p) => set({ playing: p }),

        // ---------- video track ----------
        addClips: (clips) =>
          mutate((p) => ({ ...p, clips: [...p.clips, ...clips.map((c) => ({ ...c, id: uid() }))] })),

        removeClip: (clipId) => {
          mutate((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== clipId) }));
          const sel = get().selected;
          if (sel?.kind === "video" && sel.id === clipId) set({ selected: null });
        },

        moveClip: (clipId, dir) =>
          mutate((p) => {
            const idx = p.clips.findIndex((c) => c.id === clipId);
            const to = idx + dir;
            if (idx < 0 || to < 0 || to >= p.clips.length) return p;
            const clips = [...p.clips];
            const [c] = clips.splice(idx, 1);
            clips.splice(to, 0, c);
            return { ...p, clips };
          }),

        reorderClip: (clipId, toIndex) =>
          mutate((p) => {
            const idx = p.clips.findIndex((c) => c.id === clipId);
            if (idx < 0) return p;
            const to = Math.max(0, Math.min(p.clips.length - 1, toIndex));
            if (to === idx) return p;
            const clips = [...p.clips];
            const [c] = clips.splice(idx, 1);
            clips.splice(to, 0, c);
            return { ...p, clips };
          }),

        trimClip: (clipId, trimIn, trimOut) =>
          mutate((p) => ({
            ...p,
            clips: patchIn(p.clips, clipId, { trimIn, trimOut }),
          })),

        updateClip: (clipId, patch) => mutate((p) => ({ ...p, clips: patchIn(p.clips, clipId, patch) })),

        splitClip: (clipId, atTimelineSec) =>
          mutate((p) => {
            const idx = p.clips.findIndex((c) => c.id === clipId);
            if (idx < 0) return p;
            // find timeline start of this clip
            let start = 0;
            for (let i = 0; i < idx; i++) {
              const t = i + 1 < p.clips.length && p.clips[i + 1].transition >= 0.05
                ? Math.min(p.clips[i + 1].transition, clipLen(p.clips[i]), clipLen(p.clips[i + 1]))
                : 0;
              start += clipLen(p.clips[i]) - t;
            }
            const clip = p.clips[idx];
            const offsetInClip = atTimelineSec - start;
            if (offsetInClip < 0.15 || offsetInClip > clipLen(clip) - 0.15) return p;
            // convert timeline offset back into source seconds (speed-aware)
            const cutSrc = clip.trimIn + offsetInClip * (clip.speed || 1);
            // fades belong to the OUTER edges — the new inner junction gets none
            const left: VEClip = { ...clip, trimOut: cutSrc, transition: clip.transition, fadeOut: 0 };
            const right: VEClip = { ...clip, id: uid(), trimIn: cutSrc, trimOut: clip.trimOut, transition: 0, fadeIn: 0 };
            const clips = [...p.clips];
            clips.splice(idx, 1, left, right);
            return { ...p, clips };
          }),

        duplicateClip: (clipId) =>
          mutate((p) => {
            const idx = p.clips.findIndex((c) => c.id === clipId);
            if (idx < 0) return p;
            const copy: VEClip = { ...p.clips[idx], id: uid(), transition: 0 };
            const clips = [...p.clips];
            clips.splice(idx + 1, 0, copy);
            return { ...p, clips };
          }),

        // ---------- audio track ----------
        addAudioClip: (clip) => mutate((p) => ({ ...p, audioClips: [...p.audioClips, { ...clip, id: uid() }] })),
        updateAudioClip: (id, patch) => mutate((p) => ({ ...p, audioClips: patchIn(p.audioClips, id, patch) })),
        splitAudioClip: (id, atTimelineSec) =>
          mutate((p) => {
            const idx = p.audioClips.findIndex((c) => c.id === id);
            if (idx < 0) return p;
            const a = p.audioClips[idx];
            const offset = atTimelineSec - a.startTime;
            const len = a.trimOut - a.trimIn;
            if (offset < 0.15 || offset > len - 0.15) return p;
            const cutSrc = a.trimIn + offset;
            // inner junction edges get no fades — outer edges keep theirs
            const left: VEAudioClip = { ...a, trimOut: cutSrc, fadeOut: 0 };
            const right: VEAudioClip = { ...a, id: uid(), startTime: atTimelineSec, trimIn: cutSrc, fadeIn: 0 };
            const audioClips = [...p.audioClips];
            audioClips.splice(idx, 1, left, right);
            return { ...p, audioClips };
          }),
        removeAudioClip: (id) => {
          mutate((p) => ({ ...p, audioClips: p.audioClips.filter((c) => c.id !== id) }));
          const sel = get().selected;
          if (sel?.kind === "audio" && sel.id === id) set({ selected: null });
        },

        // ---------- overlay video track (PiP) ----------
        addOverlayClip: (clip) => mutate((p) => ({ ...p, overlayClips: [...(p.overlayClips ?? []), { ...clip, id: uid() }] })),
        updateOverlayClip: (id, patch) => mutate((p) => ({ ...p, overlayClips: patchIn(p.overlayClips ?? [], id, patch) })),
        removeOverlayClip: (id) => {
          mutate((p) => ({ ...p, overlayClips: (p.overlayClips ?? []).filter((c) => c.id !== id) }));
          const sel = get().selected;
          if (sel?.kind === "overlay" && sel.id === id) set({ selected: null });
        },

        // ---------- text track ----------
        addTextClip: (clip) => mutate((p) => ({ ...p, textClips: [...p.textClips, { ...clip, id: uid() }] })),
        updateTextClip: (id, patch) => mutate((p) => ({ ...p, textClips: patchIn(p.textClips, id, patch) })),
        removeTextClip: (id) => {
          mutate((p) => ({ ...p, textClips: p.textClips.filter((c) => c.id !== id) }));
          const sel = get().selected;
          if (sel?.kind === "text" && sel.id === id) set({ selected: null });
        },

        // ---------- image track ----------
        addImageClip: (clip) => mutate((p) => ({ ...p, imageClips: [...p.imageClips, { ...clip, id: uid() }] })),
        updateImageClip: (id, patch) => mutate((p) => ({ ...p, imageClips: patchIn(p.imageClips, id, patch) })),
        removeImageClip: (id) => {
          mutate((p) => ({ ...p, imageClips: p.imageClips.filter((c) => c.id !== id) }));
          const sel = get().selected;
          if (sel?.kind === "image" && sel.id === id) set({ selected: null });
        },

        // ---------- undo/redo ----------
        undo: () => {
          const s = get();
          const cur = s.projects.find((p) => p.id === s.activeProjectId);
          const prevSnap = past.pop();
          if (!cur || !prevSnap) return;
          future.push(JSON.parse(JSON.stringify(cur)));
          set({
            projects: s.projects.map((p) => (p.id === cur.id ? { ...prevSnap } : p)),
            canUndo: past.length > 0,
            canRedo: true,
          });
        },

        redo: () => {
          const s = get();
          const cur = s.projects.find((p) => p.id === s.activeProjectId);
          const nextSnap = future.pop();
          if (!cur || !nextSnap) return;
          past.push(JSON.parse(JSON.stringify(cur)));
          set({
            projects: s.projects.map((p) => (p.id === cur.id ? { ...nextSnap } : p)),
            canUndo: true,
            canRedo: future.length > 0,
          });
        },
      };
    },
    {
      name: "animo-video-editor-v1",
      version: 6,
      partialize: (s) => ({ projects: s.projects, activeProjectId: s.activeProjectId }),
      migrate: (state) => {
        // -> v3: projects gained audio/text/image tracks; clips gained
        // speed + eq + volume + transition defaults.
        const s = state as { projects?: Partial<VEProject>[] };
        for (const p of s.projects ?? []) {
          p.audioClips = p.audioClips ?? [];
          p.textClips = p.textClips ?? [];
          p.imageClips = p.imageClips ?? [];
          p.overlayClips = p.overlayClips ?? [];
          for (const c of p.clips ?? []) {
            if (c.volume === undefined) c.volume = 1;
            if (c.transition === undefined) c.transition = 0;
            if (c.speed === undefined) c.speed = 1;
            if (c.brightness === undefined) c.brightness = 0;
            if (c.contrast === undefined) c.contrast = 1;
            if (c.saturation === undefined) c.saturation = 1;
            if (c.fadeIn === undefined) c.fadeIn = 0;
            if (c.fadeOut === undefined) c.fadeOut = 0;
            if (c.fadeColor === undefined) c.fadeColor = "black";
            // migrate single-effect string -> stackable array
            if (c.effects === undefined) {
              const legacy = (c as unknown as { effect?: string }).effect;
              c.effects = legacy && legacy !== "none" ? [legacy as never] : [];
              delete (c as unknown as Record<string, unknown>).effect;
            }
          }
          const textPos: Record<string, [number, number]> = { top: [0.5, 0.12], center: [0.5, 0.5], bottom: [0.5, 0.88] };
          for (const t of (p.textClips ?? []) as { fx?: number; fy?: number; position?: string; fontFile?: string; fontName?: string; outlineW?: number; outlineColor?: string; shadow?: boolean; boxEnabled?: boolean; boxColor?: string; boxAlpha?: number; boxPad?: number }[]) {
            if (t.fx === undefined) {
              const [fx, fy] = textPos[t.position ?? "bottom"] ?? [0.5, 0.88];
              t.fx = fx;
              t.fy = fy;
            }
            if (t.fontFile === undefined) t.fontFile = "";
            if (t.fontName === undefined) t.fontName = "Default";
            // text effects — legacy titles rendered with a thin black outline
            if (t.outlineW === undefined) t.outlineW = 2;
            if (t.outlineColor === undefined) t.outlineColor = "#000000";
            if (t.shadow === undefined) t.shadow = false;
            if (t.boxEnabled === undefined) t.boxEnabled = false;
            if (t.boxColor === undefined) t.boxColor = "#000000";
            if (t.boxAlpha === undefined) t.boxAlpha = 0.6;
            if (t.boxPad === undefined) t.boxPad = 12;
          }
          const imgPos: Record<string, [number, number]> = {
            center: [0.5, 0.5], "top-left": [0.15, 0.15], "top-right": [0.85, 0.15],
            "bottom-left": [0.15, 0.85], "bottom-right": [0.85, 0.85],
          };
          for (const im of (p.imageClips ?? []) as { fx?: number; fy?: number; position?: string }[]) {
            if (im.fx === undefined) {
              const [fx, fy] = imgPos[im.position ?? "center"] ?? [0.5, 0.5];
              im.fx = fx;
              im.fy = fy;
            }
          }
        }
        return state as never;
      },
    },
  ),
);

export function useActiveProject(): VEProject | null {
  return useEditorStore((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? null);
}
