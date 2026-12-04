import { afterEach, describe, expect, it } from "vitest";
import type { EarwormEvent, EventSource, Ms } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import { COUNT_STEP_MS } from "foley-booth/logic";
import {
  createBooth,
  installStopHandlers,
  type BoothKit,
} from "foley-booth/runtime";

// Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5
function setup() {
  let nowMs: Ms = 1_000;
  let frame: (() => void) | null = null;
  let emit: (e: EarwormEvent) => void = () => undefined;
  const log = { synthStops: 0, tapStops: 0, captureStops: 0, released: 0 };
  const kit: BoothKit = {
    engine: { now: () => nowMs },
    gate: { wrap: (s: EventSource) => s },
    capture: {
      subscribe: () => () => undefined,
      start: async () => undefined,
      stop: async () => void log.captureStops++,
    },
    createPlayback() {
      const synth: Synth = {
        schedule: async (_v, atMs) => ({ startMs: atMs, endMs: atMs + 1 }),
        registerVoice: () => undefined,
        stop: () => void log.synthStops++,
      };
      const tap: TapSource = {
        subscribe(l) {
          emit = l;
          return () => void (emit = () => undefined);
        },
        subscribeErrors: () => () => undefined,
        start: () => undefined,
        stop: () => void log.tapStops++,
      };
      return { synth, tap };
    },
  };
  const booth = createBooth({
    kit,
    inputMode: "tap",
    raf: (cb) => ((frame = cb), 1),
    cancelRaf: () => void (frame = null),
    spaceGuard: { on: () => undefined, release: () => void log.released++ },
  });
  const uninstall = installStopHandlers(
    window,
    document,
    booth.stopAll,
    () => booth.getSnapshot().phase,
  );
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
  booth.start("tap");
  return { booth, log, uninstall, advanceTo, tapAt, now: () => nowMs };
}

const esc = () =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
const hideTab = () => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "hidden",
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

let uninstall: (() => void) | null = null;
afterEach(() => {
  uninstall?.();
  uninstall = null;
  delete (document as { visibilityState?: unknown }).visibilityState;
});

const triggers: Array<[string, () => void]> = [
  ["Esc", esc],
  ["a hidden tab", hideTab],
];

describe("foley-booth stop", () => {
  for (const [name, trigger] of triggers) {
    it(`${name} during a pass stops at once, discards the partial pass and keeps the store`, () => {
      const t = setup();
      uninstall = t.uninstall;
      t.booth.record("footsteps");
      const passStart = 1_000 + 3 * COUNT_STEP_MS;
      t.advanceTo(passStart + 100);
      t.tapAt(passStart + 500);
      expect(t.booth.getSnapshot().passHits).toEqual([500]);
      const storeBefore = t.booth.getSnapshot().store;
      const clockBefore = t.now();

      trigger();

      const s = t.booth.getSnapshot();
      expect(t.now() - clockBefore).toBeLessThanOrEqual(100);
      expect(s.phase).toBe("idle");
      expect(s.passHits).toEqual([]);
      expect(s.store).toBe(storeBefore);
      expect(t.log).toMatchObject({
        synthStops: 1,
        tapStops: 1,
        captureStops: 1,
        released: 1,
      });
      // A late frame or tap must not revive the pass.
      t.advanceTo(passStart + 5_000);
      t.tapAt(passStart + 900);
      expect(t.booth.getSnapshot().passHits).toEqual([]);
      expect(t.booth.getSnapshot().phase).toBe("idle");
    });

    it(`${name} during a replay stops at once and keeps the store`, () => {
      const t = setup();
      uninstall = t.uninstall;
      t.booth.play("finished");
      expect(t.booth.getSnapshot().phase).toBe("replay");
      const storeBefore = t.booth.getSnapshot().store;
      const stopsBefore = t.log.synthStops;

      trigger();

      expect(t.booth.getSnapshot().phase).toBe("idle");
      expect(t.booth.getSnapshot().store).toBe(storeBefore);
      expect(t.log.synthStops).toBe(stopsBefore + 1);
    });
  }

  it("stopAll is idempotent", () => {
    const t = setup();
    uninstall = t.uninstall;
    t.booth.record("footsteps");
    t.booth.stopAll();
    t.booth.stopAll();
    expect(t.booth.getSnapshot().phase).toBe("idle");
  });

  it("Esc while idle does nothing", () => {
    const t = setup();
    uninstall = t.uninstall;
    esc();
    expect(t.log.synthStops).toBe(0);
    expect(t.log.captureStops).toBe(0);
  });
});
