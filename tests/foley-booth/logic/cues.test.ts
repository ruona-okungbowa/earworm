import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  CAPTION_MS,
  LAYER_IDS,
  liveCues,
  type LayerStore,
} from "foley-booth/logic";
import { CAPTIONS } from "foley-booth/story";
import { pbtParams } from "../../helpers/pbt.js";

const times = fc.array(fc.integer({ min: 0, max: 5000 }), { maxLength: 8 });
const store = fc.tuple(times, times, times).map(
  ([footsteps, creak, slam]): LayerStore => ({
    footsteps: footsteps.sort((a, b) => a - b),
    creak: creak.sort((a, b) => a - b),
    slam: slam.sort((a, b) => a - b),
  }),
);
const now = fc.integer({ min: -500, max: 6000 });

describe("cues", () => {
  it("Feature: foley-booth, Property 8: Cues follow the clock", () => {
    // **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
    fc.assert(
      fc.property(store, now, (s, t) => {
        const cues = liveCues(s, t);
        const expected = LAYER_IDS.flatMap((layer) =>
          s[layer]
            .filter((h) => h <= t && t < h + CAPTION_MS)
            .map((h) => `${layer}:${h}`),
        );
        expect(cues.map((c) => `${c.layer}:${c.hitMs}`).sort()).toEqual(
          [...expected].sort(),
        );
        for (const c of cues) {
          expect(c.caption).toBe(CAPTIONS[c.layer]);
          expect(c.pulse).toBeGreaterThanOrEqual(0);
          expect(c.pulse).toBeLessThanOrEqual(1);
        }
        expect(liveCues(s, t)).toEqual(cues);
      }),
      pbtParams(),
    );
  });

  it("has non-empty caption text for every layer", () => {
    for (const layer of LAYER_IDS)
      expect(CAPTIONS[layer].trim().length).toBeGreaterThan(0);
  });
});
