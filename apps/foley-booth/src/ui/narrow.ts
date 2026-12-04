import { useSyncExternalStore } from "react";

/** Below this width the recording screen uses the compact phone layout (23.10). */
const QUERY = "(max-width: 599px)";
const mq = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia(QUERY)
    : null;

export const isNarrow = (): boolean => mq()?.matches ?? false;

export function useNarrow(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = mq();
      m?.addEventListener("change", cb);
      return () => m?.removeEventListener("change", cb);
    },
    isNarrow,
    () => false,
  );
}
