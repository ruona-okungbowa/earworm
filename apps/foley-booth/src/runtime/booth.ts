import type { EventSource, Ms } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import {
  COUNT_STEP_MS,
  SCENE_DURATION_MS,
  acceptHit,
  commitPass,
  clearAll,
  emptyStore,
  planSchedule,
  replayStartFor,
  type CompareMode,
  type LayerId,
  type LayerStore,
} from "../logic/index.js";
import { createSpaceGuard, type SpaceGuard } from "./space-guard.js";
import { LAYER_LABEL } from "../story/index.js";

export type BoothPhase = "setup" | "idle" | "countIn" | "pass" | "replay";
export type InputMode = "mic" | "tap";

export interface BoothSnapshot {
  phase: BoothPhase;
  layer: LayerId;
  /** Audio_Clock time the pass clip starts (count-in ends). Meaningful in countIn and pass. */
  passStartMs: Ms;
  replayStartMs: Ms;
  mode: CompareMode;
  /** Engine time minus the clip start of the running pass or replay; 0 when idle. */
  clipNowMs: Ms;
  countInStartMs: Ms;
  store: LayerStore;
  passHits: readonly Ms[];
  message: string | null;
  inputMode: InputMode;
}

/** The slice of SetupKit the booth uses, so tests can inject fakes. */
export interface BoothKit {
  engine: { now(): Ms };
  gate: { wrap(source: EventSource): EventSource };
  capture: EventSource & { start(): Promise<void>; stop(): Promise<void> };
  /** A fresh Synth and TapSource each call. */
  createPlayback(): { synth: Synth; tap: TapSource };
}

export interface BoothOptions {
  kit: BoothKit;
  /** Defaults to window.requestAnimationFrame. */
  raf?: (cb: () => void) => number;
  /** Defaults to window.cancelAnimationFrame. */
  cancelRaf?: (id: number) => void;
  inputMode?: InputMode;
  /** Defaults to a guard on window, created on the first record. */
  spaceGuard?: SpaceGuard;
}

export interface Booth {
  subscribe(listener: () => void): () => void;
  getSnapshot(): BoothSnapshot;
  /** Leaves setup. */
  start(inputMode: InputMode, message?: string | null): void;
  record(layer: LayerId): void;
  play(mode: CompareMode): void;
  clearAll(): void;
  /** Synchronous and idempotent. Discards a partial pass and keeps the store. */
  stopAll(): void;
}

export const FRIENDLY_TAP = "No microphone. Use Space or tap instead.";

export function createBooth(opts: BoothOptions): Booth {
  const { kit } = opts;
  const raf = opts.raf ?? ((cb) => window.requestAnimationFrame(cb));
  const cancelRaf = opts.cancelRaf ?? ((id) => window.cancelAnimationFrame(id));
  const listeners = new Set<() => void>();

  let snap: BoothSnapshot = {
    phase: "setup",
    layer: "footsteps",
    passStartMs: 0,
    replayStartMs: 0,
    mode: "finished",
    clipNowMs: 0,
    countInStartMs: 0,
    store: emptyStore,
    passHits: [],
    message: null,
    inputMode: opts.inputMode ?? "tap",
  };
  let playback: { synth: Synth; tap: TapSource } | null = null;
  let unsubs: Array<() => void> = [];
  let rafId: number | null = null;
  let run = 0; // bumped on every new run and on stop, to drop late async results

  const publish = (patch: Partial<BoothSnapshot>) => {
    snap = { ...snap, ...patch };
    listeners.forEach((l) => l());
  };

  const unsubscribeInput = () => {
    unsubs.forEach((u) => u());
    unsubs = [];
  };

  let guard: SpaceGuard | undefined = opts.spaceGuard;
  const spaceGuard = (): SpaceGuard => (guard ??= createSpaceGuard(window));

  const endInput = () => {
    unsubscribeInput();
    playback?.tap.stop();
    guard?.release();
    void kit.capture.stop().catch(() => undefined);
  };

  const tick = () => {
    rafId = null;
    const now = kit.engine.now();
    if (snap.phase === "countIn" || snap.phase === "pass") {
      const clip = now - snap.passStartMs;
      if (clip >= SCENE_DURATION_MS) {
        endInput();
        playback?.synth.stop(); // nothing was scheduled; keeps the lifecycle the same
        publish({
          phase: "idle",
          store: commitPass(snap.store, snap.layer, snap.passHits),
          passHits: [],
          clipNowMs: 0,
        });
        return;
      }
      publish({ phase: clip >= 0 ? "pass" : "countIn", clipNowMs: clip });
    } else if (snap.phase === "replay") {
      const clip = now - snap.replayStartMs;
      if (clip >= SCENE_DURATION_MS) {
        // Do not stop the synth: the last sound may still be ringing.
        publish({ phase: "idle", clipNowMs: 0 });
        return;
      }
      publish({ clipNowMs: clip });
    } else return;
    rafId = raf(tick);
  };

  const startLoop = () => {
    if (rafId === null) rafId = raf(tick);
  };

  const discardPass = (patch: Partial<BoothSnapshot> = {}) => {
    run++;
    endInput();
    playback?.synth.stop();
    publish({ phase: "idle", passHits: [], clipNowMs: 0, ...patch });
  };

  return {
    subscribe(l) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    getSnapshot: () => snap,

    start(inputMode, message = null) {
      if (snap.phase === "setup")
        publish({ phase: "idle", inputMode, message });
    },

    record(layer) {
      if (snap.phase !== "idle") return;
      const id = ++run;
      spaceGuard().on();
      playback?.synth.stop();
      playback = kit.createPlayback();
      const pb = playback;
      const now = kit.engine.now();
      const passStartMs = now + 3 * COUNT_STEP_MS;
      publish({
        phase: "countIn",
        layer,
        passStartMs,
        countInStartMs: now,
        passHits: [],
        clipNowMs: now - passStartMs,
        message: null,
      });

      const listenTo = (source: EventSource) => {
        unsubs.push(
          kit.gate.wrap(source).subscribe((e) => {
            if (e.type !== "onset") return;
            const hits = acceptHit(
              snap.passHits,
              e.timestamp,
              passStartMs,
              SCENE_DURATION_MS,
            );
            if (hits !== snap.passHits) publish({ passHits: hits });
          }),
        );
      };
      const startTap = () => {
        listenTo(pb.tap);
        unsubs.push(
          pb.tap.subscribeErrors(() =>
            discardPass({
              message: "Timing is unavailable. Press Esc and try again.",
            }),
          ),
        );
        pb.tap.start();
      };

      if (snap.inputMode === "tap") startTap();
      else {
        kit.capture.start().then(
          () => {
            if (id === run) listenTo(kit.capture);
          },
          () => {
            if (id === run)
              discardPass({ inputMode: "tap", message: FRIENDLY_TAP });
          },
        );
      }
      startLoop();
    },

    play(mode) {
      if (snap.phase !== "idle") return;
      ++run;
      playback?.synth.stop();
      playback = kit.createPlayback();
      const { synth } = playback;
      const replayStartMs = replayStartFor(kit.engine.now());
      const plan = planSchedule(snap.store, replayStartMs, mode);
      publish({
        phase: "replay",
        mode,
        replayStartMs,
        clipNowMs: -(replayStartMs - kit.engine.now()),
        message: null,
      });
      for (const s of plan) {
        synth.schedule(s.voice, s.atMs).catch(() => {
          publish({ message: `Could not play ${LAYER_LABEL[s.layer]}` });
        });
      }
      startLoop();
    },

    clearAll() {
      if (snap.phase === "idle") publish({ store: clearAll() });
    },

    stopAll() {
      run++; // drops a pending capture.start() result
      if (
        snap.phase !== "setup" &&
        (snap.phase !== "idle" || snap.passHits.length)
      ) {
        publish({ phase: "idle", passHits: [], clipNowMs: 0 });
      }
      unsubscribeInput();
      playback?.tap.stop();
      playback?.synth.stop();
      if (rafId !== null) cancelRaf(rafId);
      rafId = null;
      guard?.release();
      void kit.capture
        .stop()
        .catch(() =>
          publish({ message: "The microphone did not close cleanly." }),
        );
    },
  };
}
