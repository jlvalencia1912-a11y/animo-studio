import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { PresentationState } from "../types";

const STATE_EVENT = "animotimer:presentation-state";
const READY_EVENT = "animotimer:presentation-ready";

export async function broadcastPresentationState(state: PresentationState) {
  try {
    await emit(STATE_EVENT, state);
  } catch (err) {
    console.error("Failed to broadcast presentation state", err);
  }
}

export function onPresentationState(
  callback: (state: PresentationState) => void,
): () => void {
  let unlisten: UnlistenFn | undefined;
  const setup = async () => {
    try {
      unlisten = await listen<PresentationState>(STATE_EVENT, (event) => {
        callback(event.payload);
      });
    } catch (err) {
      console.error("Failed to listen for presentation state", err);
    }
  };
  setup();
  return () => {
    unlisten?.();
  };
}

export async function notifyPresentationReady() {
  try {
    await emit(READY_EVENT);
  } catch (err) {
    console.error("Failed to notify presentation ready", err);
  }
}

export function onPresentationReady(
  callback: () => void,
): () => void {
  let unlisten: UnlistenFn | undefined;
  const setup = async () => {
    try {
      unlisten = await listen(READY_EVENT, () => {
        callback();
      });
    } catch (err) {
      console.error("Failed to listen for presentation ready", err);
    }
  };
  setup();
  return () => {
    unlisten?.();
  };
}
