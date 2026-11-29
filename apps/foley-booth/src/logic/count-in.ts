import type { Ms } from "@earworm/core";
import { COUNT_STEP_MS } from "./constants.js";

/** 3, 2, 1, or null before the count starts or once it has finished. */
export function countInStep(nowMs: Ms, countInStartMs: Ms): 3 | 2 | 1 | null {
  const t = nowMs - countInStartMs;
  if (t < 0 || t >= 3 * COUNT_STEP_MS) return null;
  return (3 - Math.floor(t / COUNT_STEP_MS)) as 3 | 2 | 1;
}
