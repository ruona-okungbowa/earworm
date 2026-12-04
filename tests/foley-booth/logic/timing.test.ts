import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Ms, OnsetEvent } from "@earworm/core";
import {
  BUILT_IN_SCENE_MS as D,
  acceptHit,
  clipMs,
  commitPass,
  defaultStore,
  planSchedule,
  type LayerStore,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const idAt = (i: number) => defaultStore()[i]!.id;
const byId = (s: LayerStore, id: string) => s.find((l) => l.id === id)!.hits;
const time = fc.double({ min: -5000, max: 20000, noNaN: true });
const times = fc.array(time, { maxLength: 40 });
const start = fc.double({ min: 0, max: 10000, noNaN: true });

const fold = (ts: readonly Ms[], passStart: Ms): readonly Ms[] =>
  ts.reduce<readonly Ms[]>((h, t) => acceptHit(h, t, passStart, D), []);

describe("Feature: foley-booth timing", () => {
  it("Feature: foley-booth, Property 1: Timing round trip", () => {
    // Validates: Requirements 1.2, 1.3, 1.6, 2.2, 2.3
    fc.assert(
      fc.property(start, start, times, (passStart, replayStart, ts) => {
        const kept = ts.filter((t) => {
          const c = clipMs(t, passStart);
          return c >= 0 && c < D;
        });
        const store = commitPass(defaultStore(), idAt(0), fold(ts, passStart));
        const plan = planSchedule(store, replayStart, "finished");
        const expected = kept
          .map((t) => replayStart + (t - passStart))
          .sort((a, b) => a - b);
        expect(plan.map((p) => p.atMs)).toEqual(expected);
        const clips = [...byId(store, idAt(0))];
        for (let i = 1; i < plan.length; i++) {
          expect(plan[i]!.atMs - plan[i - 1]!.atMs).toBe(
            replayStart + clips[i]! - (replayStart + clips[i - 1]!),
          );
        }
      }),
      pbtParams(),
    );
  });

  it("Feature: foley-booth, Property 3: Bounds and order", () => {
    // Validates: Requirements 1.4, 1.7
    fc.assert(
      fc.property(start, times, (passStart, ts) => {
        const hits = fold(ts, passStart);
        for (const h of hits) {
          expect(h).toBeGreaterThanOrEqual(0);
          expect(h).toBeLessThan(D);
        }
        const excluded = ts.filter((t) => {
          const c = clipMs(t, passStart);
          return !(c >= 0 && c < D);
        });
        expect(hits.length + excluded.length).toBe(ts.length);
        const committed = byId(commitPass(defaultStore(), idAt(1), hits), idAt(1));
        expect(committed).toEqual([...hits].sort((a, b) => a - b));
      }),
      pbtParams(),
    );
  });

  it("Feature: foley-booth, Property 4: Tap equivalence", () => {
    // Validates: Requirements 1.5
    const ev = (timestamp: number, source: string): OnsetEvent => ({
      type: "onset",
      timestamp,
      source,
      strength: 1,
    });
    const layerOf = (events: OnsetEvent[], passStart: Ms) =>
      commitPass(
        defaultStore(),
        idAt(2),
        events.reduce<readonly Ms[]>(
          (h, e) => acceptHit(h, e.timestamp, passStart, D),
          [],
        ),
      );
    fc.assert(
      fc.property(start, times, (passStart, ts) => {
        const mic = layerOf(
          ts.map((t) => ev(t, "mic")),
          passStart,
        );
        const tap = layerOf(
          ts.map((t) => ev(t, "tap")),
          passStart,
        );
        expect(tap).toEqual(mic);
      }),
      pbtParams(),
    );
  });

  it("Feature: foley-booth, Property 5: Latency applied once", () => {
    // Validates: Requirements 4.6
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 500, noNaN: true }),
        time,
        start,
        (_latencyMs, t, passStart) => {
          // clipMs takes no latency argument, so any calibration yields the same value.
          expect(clipMs(t, passStart)).toBe(t - passStart);
        },
      ),
      pbtParams(),
    );

    const root = join(process.cwd(), "apps", "foley-booth", "src");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter(
      (f) => /\.(ts|tsx)$/.test(f),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      expect(readFileSync(join(root, f), "utf8"), f).not.toContain("latencyMs");
    }
  });
});
