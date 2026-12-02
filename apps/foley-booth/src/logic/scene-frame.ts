import type { Ms } from "@earworm/core";
import { doorKeyframes, SCENE } from "../story/scene.js";

export interface SceneFrame {
  figureX: number; // 0 to 1
  stride: number; // 0 to 1
  figureVisible: boolean;
  doorAngleDeg: number; // 0 to 70
  candle: number; // 0.4 to 1
  candleOut: boolean;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

function lerpKeys(keys: readonly (readonly [number, number])[], t: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]!;
    if (t <= t1) {
      const [t0, v0] = keys[i - 1]!;
      return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return keys[keys.length - 1]![1];
}

const FIGURE_KEYS = [
  [0, 0],
  [SCENE.steps[0], 0],
  [SCENE.steps[7], 0.8],
  [SCENE.passMs, 1],
] as const;

/** Pure function of `clipMs`, clamped to [0, D]. */
export function sceneFrame(clipMs: Ms): SceneFrame {
  const t = clamp(clipMs, 0, SCENE.durationMs);

  let stride = 0;
  for (let i = 0; i < SCENE.steps.length - 1; i++) {
    const a = SCENE.steps[i]!;
    const b = SCENE.steps[i + 1]!;
    if (t >= a && t < b) stride = Math.abs(Math.sin((Math.PI * (t - a)) / (b - a)));
  }

  const flicker = 0.7 + 0.2 * Math.sin(t / 37) + 0.1 * Math.sin(t / 91);
  const gutter = clamp(
    (t - SCENE.candleGuttersMs) / (SCENE.candleOutMs - SCENE.candleGuttersMs),
    0,
    1,
  );

  return {
    figureX: lerpKeys(FIGURE_KEYS, t),
    stride,
    figureVisible: t < SCENE.passMs,
    doorAngleDeg: lerpKeys(doorKeyframes, t),
    candle: 0.4 + (flicker - 0.4) * (1 - gutter),
    candleOut: t >= SCENE.candleOutMs,
  };
}
