import type { Ms } from "@earworm/core";
import type { AudioEngine } from "@earworm/browser";
import { seedFrom } from "../plan.js";

/** The only module that reads Date.now. */
export interface SessionClock {
  /** Wall-clock time at audio-clock zero. */
  wallAtZeroMs: number;
  seed: number;
}

/** Call once, at Begin. */
export function startSessionClock(engine: AudioEngine): SessionClock {
  const wall = Date.now();
  return { wallAtZeroMs: wall - engine.now(), seed: seedFrom(wall) };
}

/** Local "HH:MM" for an audio-clock time. */
export function formatClock(atMs: Ms, wallAtZeroMs: number): string {
  const d = new Date(wallAtZeroMs + atMs);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
