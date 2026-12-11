// Central remote/keyboard navigation logic — ONE code path shared by keys
// pressed in the operator window and keys forwarded from the audience
// window. Everything is driven by the persisted remote config: the operator
// picks which keys mean what and which control mode the remote is in.
import { useAppStore } from "../store";
import { useEngineStore } from "../engine/store";
import { next, prev } from "../lib/player";
import type { RemoteKey } from "../store";

function matches(list: RemoteKey[], key: string, code: string): boolean {
  return list.some((k) => k.key === key || (k.code !== "" && k.code === code));
}

/** Process one remote/keyboard button. Returns true when the key was
 *  claimed by a remote action (caller should preventDefault). */
export function handleRemoteKey(key: string, code: string): boolean {
  // Bare modifier presses are leakage, not buttons — never actionable.
  if (["Shift", "Control", "Alt", "Meta"].includes(key)) return false;
  const rc = useAppStore.getState().remote;
  const st = useEngineStore.getState();

  // The hide/show toggle works in every mode — it's the clicker's third
  // button, not a navigation key.
  if (rc.hideKeys.length && matches(rc.hideKeys, key, code)) {
    if (st.live.isLive) st.lyricsToggleHidden();
    return true;
  }

  const isNext = matches(rc.nextKeys, key, code);
  const isPrev = matches(rc.prevKeys, key, code);
  if (!isNext && !isPrev) return false;

  switch (rc.mode) {
    case "media":
      if (isNext) next();
      else prev();
      return true;
    case "lyrics": {
      if (!st.live.isLive || !st.live.lyrics) return true;
      // Swallowed at the very end: in lyrics mode → must NEVER fall through
      // to the deck, or a press after fade-out would skip a slide.
      if (isNext && st.live.lyrics.index >= st.live.lyrics.lines.length) return true;
      if (isNext) st.liveNext();
      else st.livePrev();
      return true;
    }
    case "presentation": {
      if (!st.live.isLive) return true;
      if (isNext) st.liveNextDeck();
      else st.livePrevDeck();
      return true;
    }
    default: {
      // auto — lyrics own the keys while visible, deck otherwise (the
      // store's liveNext/livePrev already implement exactly that).
      if (!st.live.isLive) return true;
      if (isNext) st.liveNext();
      else st.livePrev();
      return true;
    }
  }
}
