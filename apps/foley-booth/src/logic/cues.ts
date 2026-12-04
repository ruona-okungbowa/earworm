import type { Ms } from "@earworm/core";
import { CAPTIONS } from "../story/captions.js";
import { CAPTION_MS, PULSE_MS } from "./constants.js";
import type { LayerId, LayerStore } from "./types.js";

export interface Cue {
  layer: LayerId;
  caption: string;
  hitMs: Ms;
  /** 1 to 0 */
  pulse: number;
}

/** Cues whose Hit satisfies hitMs <= clipNowMs < hitMs + CAPTION_MS. Pure: time is a parameter. */
export function liveCues(s: LayerStore, clipNowMs: Ms): Cue[] {
  return s.flatMap((layer) =>
    layer.hits
      .filter((hitMs) => hitMs <= clipNowMs && clipNowMs < hitMs + CAPTION_MS)
      .map((hitMs) => ({
        layer: layer.id,
        // Voices without caption data yet (task 15) fall back to their id.
        caption: CAPTIONS[layer.voice] ?? `[${layer.voice}]`,
        hitMs,
        pulse: Math.max(0, 1 - (clipNowMs - hitMs) / PULSE_MS),
      })),
  );
}
