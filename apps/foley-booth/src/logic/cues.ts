import type { Ms } from "@earworm/core";
import { CAPTIONS } from "../story/captions.js";
import { CAPTION_MS, LAYER_IDS, PULSE_MS } from "./constants.js";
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
  return LAYER_IDS.flatMap((layer) =>
    s[layer]
      .filter((hitMs) => hitMs <= clipNowMs && clipNowMs < hitMs + CAPTION_MS)
      .map((hitMs) => ({
        layer,
        caption: CAPTIONS[layer],
        hitMs,
        pulse: Math.max(0, 1 - (clipNowMs - hitMs) / PULSE_MS),
      })),
  );
}
