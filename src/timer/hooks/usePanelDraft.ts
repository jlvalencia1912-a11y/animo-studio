import { useState, useEffect, useCallback, useRef } from "react";

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function usePanelDraft<T extends object>(
  current: T,
  apply: (patch: Partial<T>) => void,
  autoApply: boolean,
) {
  const [draft, setDraft] = useState<T>(current);
  const [hasChanges, setHasChanges] = useState(false);
  const draftRef = useRef(draft);

  useEffect(() => {
    if (!deepEqual(current, draftRef.current)) {
      draftRef.current = current;
      setDraft(current);
      setHasChanges(false);
    }
  }, [current]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const update = useCallback(
    (patch: Partial<T>) => {
      setDraft((prev) => {
        const next = { ...prev, ...patch } as T;
        draftRef.current = next;
        return next;
      });
      setHasChanges(true);
      if (autoApply) {
        apply(patch);
      }
    },
    [apply, autoApply],
  );

  const commit = useCallback(() => {
    apply(draft);
    setHasChanges(false);
  }, [apply, draft]);

  const revert = useCallback(() => {
    setDraft(current);
    draftRef.current = current;
    setHasChanges(false);
  }, [current]);

  return { draft, setDraft, setHasChanges, update, commit, revert, hasChanges };
}
