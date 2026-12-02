/** Picture times only. The user may hit anywhere. */
export const SCENE = {
  durationMs: 8_000,
  steps: [500, 957, 1414, 1871, 2329, 2786, 3243, 3700],
  creak: { startMs: 3_900, endMs: 5_000 },
  passMs: 5_200,
  slamMs: 6_200,
  candleGuttersMs: 6_800,
  candleOutMs: 7_400,
} as const;

/** [ms, door angle in degrees], linear between keyframes. */
export const doorKeyframes: readonly (readonly [number, number])[] = [
  [0, 0],
  [SCENE.creak.startMs, 0],
  [SCENE.creak.endMs, 70],
  [6_000, 70],
  [SCENE.slamMs, 0],
  [SCENE.durationMs, 0],
];
