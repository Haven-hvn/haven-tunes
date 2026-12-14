import { useEffect, useRef, type RefObject } from 'react';

/**
 * Per-key scroll save/restore for a scrollable container (session storage).
 * Saves debounced (+ flushed on unmount/key change) and restores once the
 * content reports `ready`, retrying briefly while content streams in; any
 * user scroll input cancels the restore. Best-effort throughout.
 */
export function useScrollRestore<T extends HTMLElement>(
  ref: RefObject<T | null>,
  key: string,
  ready: boolean,
): void {
  const restoredForRef = useRef<string | null>(null);

  // Save: attach whenever the container exists under this key.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let saveTimer: number | undefined;
    const save = () => {
      try {
        sessionStorage.setItem(key, String(Math.round(el.scrollTop)));
      } catch {
        // ignore unavailable storage
      }
    };
    const onScroll = () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(save, 200);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      window.clearTimeout(saveTimer);
      save();
    };
  }, [ref, key, ready]);

  // Restore: once per key, after content reports ready.
  useEffect(() => {
    if (!ready || restoredForRef.current === key) return;
    const el = ref.current;
    if (!el) return;
    let saved = 0;
    try {
      const v = Number(sessionStorage.getItem(key));
      saved = Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      saved = 0;
    }
    restoredForRef.current = key;
    if (saved <= 0 || el.scrollTop > 0) return;

    let cancelled = false;
    let tries = 0;
    const userMoved = () => {
      cancelled = true;
    };
    window.addEventListener('wheel', userMoved, { passive: true });
    window.addEventListener('touchmove', userMoved, { passive: true });
    const timer = window.setInterval(() => {
      if (cancelled || tries++ > 30) {
        window.clearInterval(timer);
        return;
      }
      const max = el.scrollHeight - el.clientHeight;
      el.scrollTop = Math.min(saved, Math.max(0, max));
      if (Math.abs(el.scrollTop - saved) < 8) window.clearInterval(timer);
    }, 100);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('wheel', userMoved);
      window.removeEventListener('touchmove', userMoved);
    };
  }, [ref, key, ready]);
}
