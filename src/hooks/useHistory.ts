import { useCallback, useEffect, useState } from "react";

const LIMIT = 100;
const SAME_GESTURE_MS = 600;

interface History<T> {
  past: T[];
  now: T;
  future: T[];
  /** What the latest edit touched and when, or null once a step is closed. */
  lastEdit: { what: string; at: number } | null;
}

export type SetValue<T> = (next: T | ((current: T) => T), options?: { separate?: boolean }) => void;

/**
 * State with undo and redo, including Ctrl/Cmd+Z when the cursor isn't in a text field.
 *
 * `describe` names what differs between two values, or returns "" if nothing does. Quick repeats
 * of the same kind of edit count as one step, so dragging a slider is a single undo.
 */
export function useHistory<T>(initial: () => T, describe: (before: T, after: T) => string) {
  const [history, setHistory] = useState<History<T>>(() => ({ past: [], now: initial(), future: [], lastEdit: null }));

  const set = useCallback<SetValue<T>>(
    (next, options) => {
      const at = performance.now();
      setHistory((h) => {
        const now = typeof next === "function" ? (next as (current: T) => T)(h.now) : next;
        const what = describe(h.now, now);
        if (!what) return h;
        const continues = !options?.separate && h.lastEdit?.what === what && at - h.lastEdit.at < SAME_GESTURE_MS;
        return {
          past: continues ? h.past : [...h.past, h.now].slice(-LIMIT),
          now,
          future: [],
          lastEdit: options?.separate ? null : { what, at },
        };
      });
    },
    [describe],
  );

  const undo = useCallback(
    () =>
      setHistory((h) =>
        h.past.length
          ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], lastEdit: null }
          : h,
      ),
    [],
  );

  const redo = useCallback(
    () =>
      setHistory((h) =>
        h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), lastEdit: null } : h,
      ),
    [],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const typing = e.target instanceof HTMLInputElement && (e.target.type === "text" || e.target.type === "number");
      if (typing) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  return { value: history.now, set, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
