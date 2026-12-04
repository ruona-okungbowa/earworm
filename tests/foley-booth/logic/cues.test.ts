import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CAPTION_MS, liveCues, type LayerStore } from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const times = fc.array(fc.integer({ min: 0, max: 5000 }), { maxLength: 8 });
const store: fc.Arbitrary<LayerStore> = fc
  .array(fc.tuple(times, fc.constantFrom("step", "creak", "slam", "click")), {
    minLength: 1,
    maxLength: 8,
  })
  .map((ls) =>
    ls.map(([h, voice], i) => ({
      id: `L${i}`,
      name: `layer ${i}`,
      voice,
      hits: h.sort((a, b) => a - b),
    })),
  );
const now = fc.integer({ min: -500, max: 6000 });

describe("cues", () => {
  it("Feature: foley-booth, Property 12: Cues follow the clock", () => {
    // **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
    fc.assert(
      fc.property(store, now, (s, t) => {
        const cues = liveCues(s, t);
        const expected = s.flatMap((layer) =>
          layer.hits
            .filter((h) => h <= t && t < h + CAPTION_MS)
            .map((h) => `${layer.id}:${h}`),
        );
        expect(cues.map((c) => `${c.layer}:${c.hitMs}`).sort()).toEqual(
          [...expected].sort(),
        );
        for (const c of cues) {
          expect(c.caption.trim().length).toBeGreaterThan(0);
          expect(c.pulse).toBeGreaterThanOrEqual(0);
          expect(c.pulse).toBeLessThanOrEqual(1);
        }
        expect(liveCues(s, t)).toEqual(cues);
      }),
      pbtParams(),
    );
  });
});
