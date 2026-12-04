// Seeded run plan (Requirements 16.11, 17.1-17.6). Pure: the seed is a parameter, no clock reads.
import { intervalsToPattern, match } from "@earworm/core";
import type { Pattern } from "@earworm/core";

type Pan = -1 | 0 | 1;

export interface RunPlan {
  seed: number;
  clockPan: Pan;
  hive1Pan: Pan;
  granPool: Readonly<Record<4 | 5, readonly Pattern[]>>;
}

// Long and short structure ("long, short, short, long"). Hit count = intervals + 1.
const GRAN_INTERVALS: Record<4 | 5, readonly (readonly number[])[]> = {
  4: [
    [700, 350, 700],
    [800, 400, 800],
    [650, 300, 650],
  ],
  5: [
    [700, 350, 350, 700],
    [800, 400, 400, 800],
    [650, 300, 300, 650],
  ],
};

/** Integer hash of the session start time (murmur3 finaliser). */
export function seedFrom(sessionStartMs: number): number {
  let h = Math.floor(sessionStartMs) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rotate = <T>(xs: readonly T[], by: number): readonly T[] =>
  xs.map((_, i) => xs[(i + by) % xs.length] as T);

export function planRun(seed: number): RunPlan {
  const rnd = mulberry32(seed);
  const pan = (): Pan => (Math.floor(rnd() * 3) - 1) as Pan;
  const clockPan = pan();
  const hive1Pan = pan();
  const by = Math.floor(rnd() * 3);
  const pool = (n: 4 | 5): readonly Pattern[] =>
    rotate(GRAN_INTERVALS[n], by).map((iv) => intervalsToPattern(iv));
  return { seed, clockPan, hive1Pan, granPool: { 4: pool(4), 5: pool(5) } };
}

/** Gran's knock: the other hit count (5 if the name has 4, else 4), least like the name. */
export function pickGran(plan: RunPlan, name: Pattern): Pattern {
  const variants = plan.granPool[name.length === 4 ? 5 : 4];
  let best = variants[0] as Pattern;
  let bestScore = match(name, best).score;
  for (const v of variants.slice(1)) {
    const s = match(name, v).score;
    if (s < bestScore) {
      best = v;
      bestScore = s;
    }
  }
  return best;
}
