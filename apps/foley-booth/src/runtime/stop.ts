import type { BoothPhase } from "./booth.js";

/** Calls stopAll on Escape while a pass or replay runs, and when the tab is hidden. Returns an uninstall function. */
export function installStopHandlers(
  win: Window,
  doc: Document,
  stopAll: () => void,
  getPhase: () => BoothPhase,
): () => void {
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && getPhase() !== "idle") stopAll();
  };
  const onVisibility = (): void => {
    if (doc.visibilityState === "hidden") stopAll();
  };
  win.addEventListener("keydown", onKey);
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
    win.removeEventListener("keydown", onKey);
    doc.removeEventListener("visibilitychange", onVisibility);
  };
}
