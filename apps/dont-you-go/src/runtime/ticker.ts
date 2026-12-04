import type { Ms, Unsubscribe } from "@earworm/core";
import type { AudioEngine } from "@earworm/browser";

export interface Ticker {
  subscribe(fn: (nowMs: Ms) => void): Unsubscribe;
  stop(): void;
}

/** rAF loop emitting engine.now(). Runs only while someone is subscribed. */
export function createTicker(engine: AudioEngine): Ticker {
  const subs = new Set<(nowMs: Ms) => void>();
  let raf = 0;
  const loop = () => {
    raf = 0;
    if (subs.size === 0) return;
    const now = engine.now();
    for (const fn of [...subs]) fn(now);
    if (subs.size > 0) raf = requestAnimationFrame(loop);
  };
  return {
    subscribe(fn) {
      subs.add(fn);
      if (!raf) raf = requestAnimationFrame(loop);
      return () => {
        subs.delete(fn);
      };
    },
    stop() {
      subs.clear();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
