import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const mq = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia(QUERY)
    : null;

/** True when the user asks for less motion. Only the pulse animation reads it. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = mq();
      m?.addEventListener("change", cb);
      return () => m?.removeEventListener("change", cb);
    },
    () => mq()?.matches ?? false,
    () => false,
  );
}
