import { useCallback, useState } from "react";

/**
 * Progression hints the coach answered "not now" to. Kept on this device only:
 * a hint's key names the workout it came from, so the next session brings the
 * question back anyway. Storage may be unavailable (private mode): then "not
 * now" lasts until the page is closed.
 */
const KEY = "mystrong:dismissed-hints";
const LIMIT = 200;

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function useDismissedHints() {
  const [keys, setKeys] = useState(() => new Set(load()));
  const dismiss = useCallback((key: string) => {
    setKeys((prev) => {
      const next = new Set(prev).add(key);
      try {
        localStorage.setItem(KEY, JSON.stringify([...next].slice(-LIMIT)));
      } catch {
        // Not saved; still hidden for now.
      }
      return next;
    });
  }, []);
  return { dismissed: keys, dismiss };
}
