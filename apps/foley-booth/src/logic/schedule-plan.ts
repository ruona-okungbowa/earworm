import type { Ms } from "@earworm/core";
import { LAYER_VOICE } from "../story/voices.js";
import { LAYER_IDS, LOOKAHEAD_MS } from "./constants.js";
import type { CompareMode, LayerStore, ScheduledSound } from "./types.js";

export const replayStartFor = (nowMs: Ms): Ms => nowMs + LOOKAHEAD_MS;

/** silent: []. yours: every Hit with voice "click". finished: each Hit with its layer voice.
 *  atMs = replayStartMs + clipMs, no rounding. Sorted by atMs, ties in LAYER_IDS order. */
export function planSchedule(
  s: LayerStore,
  replayStartMs: Ms,
  mode: CompareMode,
): ScheduledSound[] {
  if (mode === "silent") return [];
  // Array.sort is stable, so ties keep LAYER_IDS order.
  return LAYER_IDS.flatMap((layer) =>
    s[layer].map((clip) => ({
      layer,
      voice: mode === "yours" ? "click" : LAYER_VOICE[layer],
      atMs: replayStartMs + clip,
    })),
  ).sort((a, b) => a.atMs - b.atMs);
}
