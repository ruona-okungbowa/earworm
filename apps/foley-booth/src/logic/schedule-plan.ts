import type { Ms } from "@earworm/core";
import { LOOKAHEAD_MS } from "./constants.js";
import type { MonitorMode, LayerStore, ScheduledSound } from "./types.js";

export const replayStartFor = (nowMs: Ms): Ms => nowMs + LOOKAHEAD_MS;

/** silent: []. taps: every Hit with voice "click". finished: each Hit with its layer voice.
 *  atMs = replayStartMs + clipMs, no rounding. Sorted by atMs, ties in store order. */
export function planSchedule(
  s: LayerStore,
  replayStartMs: Ms,
  mode: MonitorMode,
): ScheduledSound[] {
  if (mode === "silent") return [];
  // Array.sort is stable, so ties keep store order.
  return s
    .flatMap((layer) =>
      layer.hits.map((clip) => ({
        layer: layer.id,
        voice: mode === "taps" ? "click" : layer.voice,
        atMs: replayStartMs + clip,
      })),
    )
    .sort((a, b) => a.atMs - b.atMs);
}
