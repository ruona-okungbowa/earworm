import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  LAYER_IDS,
  clearAll,
  commitPass,
  emptyStore,
  type LayerId,
  type LayerStore,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const hits = fc.array(fc.double({ min: 0, max: 7999, noNaN: true }), {
  maxLength: 20,
});
const layer = fc.constantFrom<LayerId>(...LAYER_IDS);
const store: fc.Arbitrary<LayerStore> = fc.record({
  footsteps: hits,
  creak: hits,
  slam: hits,
});

describe("Feature: foley-booth layer store", () => {
  it("Feature: foley-booth, Property 2: Layer independence", () => {
    // Validates: Requirements 3.1, 3.2, 3.3, 6.4
    fc.assert(
      fc.property(store, layer, layer, hits, (s, a, b, h) => {
        const before = structuredClone(s);
        const next = commitPass(s, a, h);
        expect(next[a]).toEqual([...h].sort((x, y) => x - y));
        for (const other of LAYER_IDS.filter((l) => l !== a)) {
          expect(next[other]).toBe(s[other]);
        }
        if (a !== b) expect(next[b]).toEqual(before[b]);
        // The input store is not mutated, so a discarded pass (no commit) leaves it unchanged.
        expect(s).toEqual(before);
        expect(clearAll()).toEqual({ footsteps: [], creak: [], slam: [] });
        expect(clearAll()).toEqual(emptyStore);
      }),
      pbtParams(),
    );
  });
});
