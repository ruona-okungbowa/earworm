import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  MAX_LAYERS,
  addLayer,
  armedIndexAfterDelete,
  clearAll,
  commitPass,
  defaultStore,
  deleteLayer,
  setVoice,
  type Layer,
  type LayerStore,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const hits = fc.array(fc.double({ min: 0, max: 7999, noNaN: true }), {
  maxLength: 20,
});
const voice = fc.constantFrom("step", "creak", "slam", "click", "knock");
const layers: fc.Arbitrary<Layer[]> = fc
  .uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), {
    minLength: 1,
    maxLength: MAX_LAYERS,
  })
  .chain((ids) =>
    fc.tuple(
      ...ids.map((id) =>
        fc
          .tuple(voice, hits)
          .map(([v, h]): Layer => ({ id, name: `n-${id}`, voice: v, hits: h })),
      ),
    ),
  );
const store: fc.Arbitrary<LayerStore> = layers;
const pick = (s: LayerStore, n: number) => s[n % s.length]!;

/** Every layer except `id` is the same object contents, with the same hits array reference. */
const othersUntouched = (before: LayerStore, after: LayerStore, id: string) => {
  for (const l of before.filter((x) => x.id !== id)) {
    const a = after.find((x) => x.id === l.id)!;
    expect(a.hits).toBe(l.hits);
    expect(a.voice).toBe(l.voice);
  }
};

describe("Feature: foley-booth layer store", () => {
  it("Feature: foley-booth, Property 2: Layer independence", () => {
    // **Validates: Requirements 3.1, 3.2, 3.3, 6.4, 11.3, 11.6, 11.8, 11.9**
    fc.assert(
      fc.property(
        store,
        fc.nat(),
        hits,
        voice,
        fc.string({ minLength: 1, maxLength: 6 }),
        (s, n, h, v, newId) => {
          const before = structuredClone(s);
          const target = pick(s, n);

          const committed = commitPass(s, target.id, h);
          expect(committed.find((l) => l.id === target.id)!.hits).toEqual(
            [...h].sort((x, y) => x - y),
          );
          othersUntouched(s, committed, target.id);

          const revoiced = setVoice(s, target.id, v);
          const rv = revoiced.find((l) => l.id === target.id)!;
          expect(rv.voice).toBe(v);
          expect(rv.hits).toBe(target.hits);
          othersUntouched(s, revoiced, target.id);

          if (!s.some((l) => l.id === newId)) {
            const added = addLayer(s, v, newId);
            othersUntouched(s, added, newId);
            for (const l of s) {
              expect(added.find((x) => x.id === l.id)!.hits).toBe(l.hits);
            }
          }

          const deleted = deleteLayer(s, target.id);
          othersUntouched(s, deleted, target.id);

          const cleared = clearAll(s);
          expect(cleared.map((l) => [l.id, l.name, l.voice])).toEqual(
            s.map((l) => [l.id, l.name, l.voice]),
          );
          for (const l of cleared) expect(l.hits).toEqual([]);

          // No operation mutates its input, so a discarded pass leaves the store unchanged.
          expect(s).toEqual(before);
        },
      ),
      pbtParams(),
    );
  });

  type Op =
    | { kind: "add"; voice: string }
    | { kind: "delete"; n: number }
    | { kind: "arm"; n: number };
  const op: fc.Arbitrary<Op> = fc.oneof(
    voice.map((v): Op => ({ kind: "add", voice: v })),
    fc.nat().map((n): Op => ({ kind: "delete", n })),
    fc.nat().map((n): Op => ({ kind: "arm", n })),
  );

  it("Feature: foley-booth, Property 7: Layer count and arming stay in bounds", () => {
    // **Validates: Requirements 11.1, 11.3, 11.4, 11.7, 11.8, 11.9**
    fc.assert(
      fc.property(fc.array(op, { maxLength: 40 }), (ops) => {
        let s = defaultStore();
        let armed = s[0]!.id;
        let next = 0;
        for (const o of ops) {
          if (o.kind === "add") {
            const id = `x${next++}`;
            const r = addLayer(s, o.voice, id);
            if (s.length >= MAX_LAYERS) {
              expect(r).toBe(s);
            } else {
              expect(r).toHaveLength(s.length + 1);
              const last = r[r.length - 1]!;
              expect(last).toMatchObject({ id, voice: o.voice, hits: [] });
              expect(last.name.length).toBeGreaterThan(0);
              expect(r.slice(0, -1)).toEqual(s);
              armed = id;
            }
            s = r;
          } else if (o.kind === "delete") {
            const i = o.n % s.length;
            const r = deleteLayer(s, s[i]!.id);
            if (s.length === 1) {
              expect(r).toBe(s);
            } else {
              expect(r).toHaveLength(s.length - 1);
              if (s[i]!.id === armed) {
                armed = r[armedIndexAfterDelete(r.length, i)]!.id;
              }
            }
            s = r;
          } else {
            armed = s[o.n % s.length]!.id;
          }
          expect(s.length).toBeGreaterThanOrEqual(1);
          expect(s.length).toBeLessThanOrEqual(MAX_LAYERS);
          expect(s.filter((l) => l.id === armed)).toHaveLength(1);
          expect(new Set(s.map((l) => l.id)).size).toBe(s.length);
        }
      }),
      pbtParams(),
    );
  });

  it("armedIndexAfterDelete keeps the index if a layer occupies it, else the last", () => {
    // **Validates: Requirements 11.7**
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 7 }), fc.nat(), (length, d) => {
        const deletedIndex = d % (length + 1);
        expect(armedIndexAfterDelete(length, deletedIndex)).toBe(
          deletedIndex < length ? deletedIndex : length - 1,
        );
      }),
      pbtParams(),
    );
  });

  it("defaultStore is Footsteps, Door creak, Door slam in that order", () => {
    // **Validates: Requirements 11.1**
    const s = defaultStore();
    expect(s.map((l) => l.voice)).toEqual(["step", "creak", "slam"]);
    expect(s.every((l) => l.hits.length === 0)).toBe(true);
    expect(new Set(s.map((l) => l.id)).size).toBe(3);
  });
});
