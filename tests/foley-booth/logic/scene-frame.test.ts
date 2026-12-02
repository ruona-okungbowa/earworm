import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sceneFrame } from "foley-booth/logic";
import { SCENE } from "foley-booth/story";
import { pbtParams } from "../../helpers/pbt";

const D = SCENE.durationMs;

describe("Feature: foley-booth, Property 6: Scene determinism", () => {
  // Validates: Requirements 9.1
  it("gives deep-equal frames for the same clipMs, including outside [0, D]", () => {
    fc.assert(
      fc.property(fc.double({ min: -20_000, max: 20_000, noNaN: true }), (t) => {
        expect(sceneFrame(t)).toEqual(sceneFrame(t));
      }),
      pbtParams(),
    );
  });

  it("clamps values outside [0, D] to the frame at the nearest end", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 50_000, noNaN: true }), (extra) => {
        expect(sceneFrame(-extra)).toEqual(sceneFrame(0));
        expect(sceneFrame(D + extra)).toEqual(sceneFrame(D));
      }),
      pbtParams(),
    );
  });
});

describe("scene picture cues land at SCENE times", () => {
  // Validates: Requirements 9.3
  it("opens the door from creak.startMs", () => {
    expect(sceneFrame(SCENE.creak.startMs).doorAngleDeg).toBe(0);
    expect(sceneFrame(SCENE.creak.startMs + 100).doorAngleDeg).toBeGreaterThan(0);
    expect(sceneFrame(SCENE.creak.endMs).doorAngleDeg).toBe(70);
  });

  it("slams the door shut at slamMs", () => {
    expect(sceneFrame(SCENE.slamMs - 100).doorAngleDeg).toBeGreaterThan(0);
    expect(sceneFrame(SCENE.slamMs).doorAngleDeg).toBe(0);
  });

  it("gutters the candle after candleGuttersMs and puts it out at candleOutMs", () => {
    const before = sceneFrame(SCENE.candleGuttersMs - 1);
    const mid = sceneFrame((SCENE.candleGuttersMs + SCENE.candleOutMs) / 2);
    expect(before.candleOut).toBe(false);
    expect(mid.candle).toBeLessThan(0.7);
    expect(sceneFrame(SCENE.candleOutMs - 1).candleOut).toBe(false);
    expect(sceneFrame(SCENE.candleOutMs).candleOut).toBe(true);
    expect(sceneFrame(SCENE.candleOutMs).candle).toBeCloseTo(0.4, 5);
  });
});
