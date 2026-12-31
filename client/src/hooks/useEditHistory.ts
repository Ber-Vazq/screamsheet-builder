import { useCallback, useState } from "react";
import type { Artifact } from "@shared/artifact";

// Immutable snapshots share images and unchanged blocks. Direct replacement
// establishes a new baseline on load, copy or restore, never across documents.
export function useEditHistory<T extends Artifact>(init: () => T) {
  const [h, set] = useState(() => ({
    past: [] as T[],
    now: init(),
    future: [] as T[],
    at: 0,
    field: null as Element | null,
  }));
  const change = useCallback((value: T | ((t: T) => T)) => {
    const at = Date.now();
    const field =
      typeof document !== "undefined" &&
      document.activeElement?.matches("input:not([type=file]),textarea")
        ? document.activeElement
        : null;
    set((old) => {
      if (typeof value !== "function")
        return { past: [], now: value, future: [], at: 0, field: null };
      const now = value(old.now);
      if (now === old.now) return old;
      const group = field && field === old.field && at - old.at < 650;
      return {
        now,
        past: group ? old.past : [...old.past.slice(-49), old.now],
        future: [],
        at,
        field,
      };
    });
  }, []);
  const undo = useCallback(
    () =>
      set((o) =>
        !o.past.length
          ? o
          : {
              past: o.past.slice(0, -1),
              now: o.past[o.past.length - 1],
              future: [o.now, ...o.future],
              at: 0,
              field: null,
            },
      ),
    [],
  );
  const redo = useCallback(
    () =>
      set((o) =>
        !o.future.length
          ? o
          : {
              past: [...o.past, o.now],
              now: o.future[0],
              future: o.future.slice(1),
              at: 0,
              field: null,
            },
      ),
    [],
  );
  return [
    h.now,
    change,
    { undo, redo, apply:(item:T)=>change(()=>item), canUndo: !!h.past.length, canRedo: !!h.future.length },
  ] as const;
}
