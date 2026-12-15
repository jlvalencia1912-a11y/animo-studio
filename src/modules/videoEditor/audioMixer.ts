// VIDEO EDITOR MODULE — preview audio mixer. Web Audio API engine for
// independent audio clips: each file is decoded once into a sample-accurate
// buffer, played through gain nodes with smooth ramped envelopes. No volume
// stepping, no rate-nudge steering, no dropped seeks — the distortion and
// static of the HTMLAudioElement approach are structurally impossible here.
import { useEffect, useRef } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useEditorStore } from "./editorStore";
import type { VEAudioClip } from "./types";

interface ActiveNode {
  src: AudioBufferSourceNode;
  gain: GainNode;
  startCtxTime: number;
  startOffset: number; // source-file seconds where playback began
}

/** Drives all independent audio clips in sync with the timeline.
 *  Fully imperative — never re-renders. */
export function useAudioMixer(audioClips: VEAudioClip[]) {
  const active = useRef(new Map<string, ActiveNode>());

  useEffect(() => {
    const ctx = new AudioContext();
    const nodes = active.current;
    const buffers = new Map<string, AudioBuffer | null>();
    const pending = new Map<string, Promise<AudioBuffer | null>>();

    const ensureBuffer = (path: string): AudioBuffer | null => {
      const cached = buffers.get(path);
      if (cached) return cached;
      if (!pending.has(path)) {
        pending.set(
          path,
          fetch(convertFileSrc(path))
            .then((r) => {
              if (!r.ok) throw new Error(`fetch ${r.status}`);
              return r.arrayBuffer();
            })
            .then((ab) => ctx.decodeAudioData(ab))
            .then((buf) => {
              buffers.set(path, buf);
              return buf;
            })
            .catch(() => {
              buffers.set(path, null);
              return null;
            }),
        );
      }
      return null;
    };

    const stopNode = (id: string, immediate = false) => {
      const n = nodes.get(id);
      if (!n) return;
      nodes.delete(id);
      try {
        if (immediate) {
          n.src.stop();
        } else {
          // tiny ramp-out — stopping a node cold clicks
          n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
          n.src.stop(ctx.currentTime + 0.06);
        }
      } catch { /* already stopped */ }
      n.src.onended = null;
      setTimeout(() => {
        try { n.src.disconnect(); n.gain.disconnect(); } catch { /* gone */ }
      }, 200);
    };

    const startNode = (clipId: string, buf: AudioBuffer, offset: number): ActiveNode | null => {
      if (offset >= buf.duration - 0.01) return null;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 0; // envelope is applied by the sync loop right after
      src.connect(gain).connect(ctx.destination);
      src.start(0, Math.max(0, offset));
      const node: ActiveNode = { src, gain, startCtxTime: ctx.currentTime, startOffset: Math.max(0, offset) };
      src.onended = () => {
        if (nodes.get(clipId) === node) nodes.delete(clipId);
      };
      nodes.set(clipId, node);
      return node;
    };

    const sync = () => {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const st = useEditorStore.getState();
      const ph = st.playhead;
      const isPlaying = st.playing;
      const live = new Set<string>();

      for (const a of audioClips) {
        live.add(a.id);
        const len = Math.max(0.1, a.trimOut - a.trimIn);
        const start = a.startTime;
        const end = start + len;
        const inWindow = ph >= start && ph < end;
        const audible = isPlaying && inWindow && !a.muted && a.volume > 0;

        const node = nodes.get(a.id);
        if (!audible) {
          if (node) stopNode(a.id);
          continue;
        }

        const buf = ensureBuffer(a.sourcePath);
        if (!buf) continue; // still decoding — silence for a beat, then it joins

        const expected = a.trimIn + (ph - start);

        if (!node) {
          startNode(a.id, buf, expected);
          continue;
        }

        // drift check: the audio clock free-runs sample-accurately, so any
        // real divergence means the user seeked/scrubbed — restart cleanly.
        const nodePos = node.startOffset + (ctx.currentTime - node.startCtxTime);
        if (Math.abs(nodePos - expected) > 0.3 || nodePos >= a.trimOut - 0.02) {
          stopNode(a.id, true);
          startNode(a.id, buf, expected);
          continue;
        }

        // volume envelope — smooth 20ms ramps, no zipper noise possible
        const pos = ph - start;
        let g = 1;
        if (a.fadeIn > 0 && pos < a.fadeIn) g = Math.min(g, Math.max(0, pos / a.fadeIn));
        if (a.fadeOut > 0 && pos > len - a.fadeOut) g = Math.min(g, Math.max(0, (len - pos) / a.fadeOut));
        node.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, a.volume * g)), ctx.currentTime, 0.02);
      }

      // new nodes start silent — apply their envelope immediately this tick
      for (const a of audioClips) {
        const node = nodes.get(a.id);
        if (!node) continue;
        const len = Math.max(0.1, a.trimOut - a.trimIn);
        const pos = ph - a.startTime;
        let g = 1;
        if (a.fadeIn > 0 && pos < a.fadeIn) g = Math.min(g, Math.max(0, pos / a.fadeIn));
        if (a.fadeOut > 0 && pos > len - a.fadeOut) g = Math.min(g, Math.max(0, (len - pos) / a.fadeOut));
        const target = a.muted ? 0 : Math.max(0, Math.min(1, a.volume * g));
        node.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
      }

      // deleted clips — stop their nodes
      for (const id of [...nodes.keys()]) {
        if (!live.has(id)) stopNode(id, true);
      }
    };

    const iv = setInterval(sync, 50);
    return () => {
      clearInterval(iv);
      for (const id of [...nodes.keys()]) stopNode(id, true);
      ctx.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioClips]);
}
