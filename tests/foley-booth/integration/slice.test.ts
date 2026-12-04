import { describe, expect, it } from "vitest";
import type { EarwormEvent, EventSource, Ms } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import {
  COUNT_STEP_MS,
  LOOKAHEAD_MS,
  BUILT_IN_SCENE_MS,
} from "foley-booth/logic";
import { createBooth, type BoothKit } from "foley-booth/runtime";

// Validates: Requirements 1.2, 1.3, 2.1, 2.2, 2.3, 2.5, 3.1
function setup() {
  let nowMs: Ms = 1_000;
  let frame: (() => void) | null = null;
  const synths: Array<{ calls: Array<[string, Ms]>; stopped: boolean }> = [];
  let emit: (e: EarwormEvent) => void = () => undefined;

  const kit: BoothKit = {
    engine: { now: () => nowMs },
    gate: { wrap: (s: EventSource) => s },
    capture: {
      subscribe: () => () => undefined,
      start: async () => undefined,
      stop: async () => undefined,
    },
    createPlayback() {
      const rec = { calls: [] as Array<[string, Ms]>, stopped: false };
      synths.push(rec);
      const synth: Synth = {
        schedule: async (voice, atMs) => {
          rec.calls.push([voice, atMs]);
          return { startMs: atMs, endMs: atMs + 1 };
        },
        registerVoice: () => undefined,
        stop: () => void (rec.stopped = true),
      };
      const tap: TapSource = {
        subscribe(l) {
          emit = l;
          return () => undefined;
        },
        subscribeErrors: () => () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
      return { synth, tap };
    },
  };
  const booth = createBooth({
    kit,
    inputMode: "tap",
    raf: (cb) => ((frame = cb), 1),
    cancelRaf: () => void (frame = null),
    spaceGuard: { on: () => undefined, release: () => undefined },
  });
  const advanceTo = (t: Ms) => {
    nowMs = t;
    const f = frame;
    frame = null;
    f?.();
  };
  const tapAt = (timestamp: Ms) =>
    emit({
      type: "onset",
      timestamp,
      source: "tap",
    } as unknown as EarwormEvent);
  return { booth, synths, advanceTo, tapAt };
}

describe("foley-booth slice: record Footsteps, then Play", () => {
  it("schedules each Hit at replayStartMs + clipMs, keeps a late tap late, and builds a fresh Synth per Play", () => {
    const { booth, synths, advanceTo, tapAt } = setup();
    booth.start("tap");
    booth.record("footsteps");
    const passStart = 1_000 + 3 * COUNT_STEP_MS;
    const clips = [500, 1_234.5, BUILT_IN_SCENE_MS - 100]; // last tap is late, near the end
    for (const c of clips) tapAt(passStart + c);
    advanceTo(passStart + BUILT_IN_SCENE_MS);

    expect(booth.getSnapshot().phase).toBe("idle");
    expect(
      booth.getSnapshot().store.find((l) => l.id === "footsteps")?.hits,
    ).toEqual(clips);

    advanceTo(20_000);
    booth.play("finished");
    const first = synths[synths.length - 1]!;
    const replayStart = 20_000 + LOOKAHEAD_MS;
    expect(booth.getSnapshot().replayStartMs).toBe(replayStart);
    expect(first.calls).toHaveLength(clips.length);
    expect(first.calls.map(([, at]) => at)).toEqual(
      clips.map((c) => replayStart + c),
    );
    expect(first.calls[2]![1] - replayStart).toBe(BUILT_IN_SCENE_MS - 100);

    advanceTo(replayStart + BUILT_IN_SCENE_MS);
    expect(booth.getSnapshot().phase).toBe("idle");
    const count = synths.length;
    booth.play("finished");
    const second = synths[synths.length - 1]!;
    expect(synths).toHaveLength(count + 1);
    expect(second).not.toBe(first);
    expect(first.stopped).toBe(true);
    expect(second.calls).toHaveLength(clips.length);
  });
});
