import type { Ms } from "@earworm/core";

export const clipMs = (timestamp: Ms, passStartMs: Ms): Ms =>
  timestamp - passStartMs;

/** Appends the clip time when 0 <= clip < durationMs, else returns `hits` unchanged. No debounce. */
export function acceptHit(
  hits: readonly Ms[],
  timestamp: Ms,
  passStartMs: Ms,
  durationMs: Ms,
): readonly Ms[] {
  const clip = clipMs(timestamp, passStartMs);
  return clip >= 0 && clip < durationMs ? [...hits, clip] : hits;
}
