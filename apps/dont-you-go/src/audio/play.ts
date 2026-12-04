// Every scheduled sound goes through play() (Requirements 13.1, 13.2, 22.6). Time is a parameter; no clock reads.
import type { Ms } from "@earworm/core";
import type { AudioEngine, Synth } from "@earworm/browser";
import type { CuePlan } from "./cues.js";
import { clampGain } from "./gain.js";

export interface PlayContext {
  synth: Synth;
  engine: AudioEngine;
  master: () => number;
  scares: () => boolean;
  onSpeaking: (span: { startMs: Ms; untilMs: Ms }) => void;
}

/** Gate tail (GDD §5.9): the house is "speaking" this long after the last sound ends. */
export const SPEAKING_TAIL_MS = 250;

// A KitError is a plain object with a string `code`, not an Error instance.
const isKitError = (e: unknown): boolean =>
  typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string";

export async function play(
  ctx: PlayContext,
  plan: CuePlan,
  atMs: Ms,
): Promise<{ startMs: Ms; endMs: Ms; speakingUntilMs: Ms }> {
  let startMs = atMs;
  let endMs = atMs;
  let scheduled = false;
  for (const s of plan.sounds) {
    const gain = clampGain(s.gain, s.cls, ctx.scares(), ctx.master());
    try {
      // Never `ungated`: only the Bed is ungated.
      const r = await ctx.synth.schedule(s.voice, atMs + s.offsetMs, {
        gain,
        ...(s.durationMs !== undefined && { durationMs: s.durationMs }),
        ...(s.frequency !== undefined && { frequency: s.frequency }),
      });
      startMs = scheduled ? Math.min(startMs, r.startMs) : r.startMs;
      endMs = scheduled ? Math.max(endMs, r.endMs) : r.endMs;
      scheduled = true;
    } catch (e) {
      if (!isKitError(e)) throw e;
      // Skip this sound; the Listener still opens.
    }
  }
  const speakingUntilMs = endMs + SPEAKING_TAIL_MS;
  if (scheduled) ctx.onSpeaking({ startMs, untilMs: speakingUntilMs });
  return { startMs, endMs, speakingUntilMs };
}
