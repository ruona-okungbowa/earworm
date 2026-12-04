import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BUILT_IN_SCENE_MS,
  MAX_IMPORTED_VIDEO_MS,
  needsResync,
  pictureDurationMs,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt";

describe("picture helpers", () => {
  // Validates: Requirements 12.2
  it("gives the duration for both kinds", () => {
    expect(pictureDurationMs({ kind: "scene" })).toBe(BUILT_IN_SCENE_MS);
    expect(pictureDurationMs({ kind: "video", objectUrl: "blob:x", durationMs: 4321 })).toBe(4321);
    expect(MAX_IMPORTED_VIDEO_MS).toBe(120_000);
  });

  // Validates: Requirements 12.5
  it("resyncs only above the 40 ms threshold", () => {
    expect(needsResync(1040, 1000)).toBe(false);
    expect(needsResync(1041, 1000)).toBe(true);
    expect(needsResync(959, 1000)).toBe(true);
  });

  it("needsResync is symmetric", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 200_000, noNaN: true }),
        fc.double({ min: 0, max: 200_000, noNaN: true }),
        (a, b) => {
          expect(needsResync(a, b)).toBe(needsResync(b, a));
        },
      ),
      pbtParams(),
    );
  });
});
