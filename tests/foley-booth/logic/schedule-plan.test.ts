import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  MAX_LAYERS,
  planSchedule,
  type Layer,
  type LayerStore,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const store: fc.Arbitrary<LayerStore> = fc
  .uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), {
    minLength: 1,
    maxLength: MAX_LAYERS,
  })
  .chain((ids) =>
    fc.tuple(
      ...ids.map((id) =>
        fc
          .tuple(
            fc.string({ minLength: 1, maxLength: 8 }),
            fc.array(fc.double({ min: 0, max: 120000, noNaN: true }), {
              maxLength: 20,
            }),
          )
          .map(([voice, hits]): Layer => ({ id, name: id, voice, hits })),
      ),
    ),
  );
const start = fc.double({ min: 0, max: 1e6, noNaN: true });

const expected = (s: LayerStore, t0: number, voiceOf: (l: Layer) => string) =>
  s
    .flatMap((l) =>
      l.hits.map((h) => ({ layer: l.id, voice: voiceOf(l), atMs: t0 + h })),
    )
    .sort((a, b) => a.atMs - b.atMs);

describe("Property 11: Monitor modes", () => {
  // **Validates: Requirements 2.2, 2.7**
  it("silent gives an empty plan", () => {
    fc.assert(
      fc.property(store, start, (s, t0) => {
        expect(planSchedule(s, t0, "silent")).toEqual([]);
      }),
      pbtParams(),
    );
  });

  it("taps gives one click per Hit across all layers at replayStart + clipMs", () => {
    fc.assert(
      fc.property(store, start, (s, t0) => {
        const plan = planSchedule(s, t0, "taps");
        expect(plan.every((p) => p.voice === "click")).toBe(true);
        expect(plan).toEqual(expected(s, t0, () => "click"));
      }),
      pbtParams(),
    );
  });

  it("finished gives one entry per Hit with its layer's own voice at replayStart + clipMs", () => {
    fc.assert(
      fc.property(store, start, (s, t0) => {
        const plan = planSchedule(s, t0, "finished");
        expect(plan).toEqual(expected(s, t0, (l) => l.voice));
      }),
      pbtParams(),
    );
  });

  it("keeps ties in store order", () => {
    const s: LayerStore = [
      { id: "a", name: "a", voice: "step", hits: [100] },
      { id: "b", name: "b", voice: "slam", hits: [100] },
    ];
    expect(planSchedule(s, 5, "finished").map((p) => p.layer)).toEqual([
      "a",
      "b",
    ]);
  });
});
