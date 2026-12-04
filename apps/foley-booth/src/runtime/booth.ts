import type { EventSource, Ms } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import {
  COUNT_STEP_MS,
  pictureDurationMs,
  type PictureSource,
  acceptHit,
  commitPass,
  clearAll,
  defaultStore,
  addLayer,
  deleteLayer,
  setVoice,
  nameOf,
  armedIndexAfterDelete,
  MAX_LAYERS,
  planSchedule,
  replayStartFor,
  type MonitorMode,
  type LayerId,
  type LayerStore,
} from "../logic/index.js";
import {
  downloadFile,
  renderExport,
  type ExportError,
  type ExportFile,
  type ExportOptions,
} from "./export.js";
import { releasePictureSource } from "./picture-source.js";
import { createSpaceGuard, type SpaceGuard } from "./space-guard.js";

export type BoothPhase =
  | "setup"
  | "idle"
  | "countIn"
  | "pass"
  | "replay"
  | "exporting";
export type InputMode = "mic" | "tap";

/** How the last run ended; the UI words it. Cleared by the next run and by any layer edit. */
export type Outcome =
  | { kind: "replayDone" }
  | { kind: "passDone"; layerId: LayerId; hits: number }
  | { kind: "passCancelled"; layerId: LayerId; previousHits: number }
  /** The text is `message`. */
  | { kind: "exported" }
  | { kind: "exportStopped" };

export interface BoothSnapshot {
  outcome: Outcome | null;
  phase: BoothPhase;
  armedLayerId: LayerId;
  /** Audio_Clock time the pass clip starts (count-in ends). Meaningful in countIn and pass. */
  passStartMs: Ms;
  replayStartMs: Ms;
  mode: MonitorMode;
  /** Engine time minus the clip start of the running pass or replay; 0 when idle. */
  clipNowMs: Ms;
  countInStartMs: Ms;
  store: LayerStore;
  passHits: readonly Ms[];
  message: string | null;
  inputMode: InputMode;
  picture: PictureSource;
  /** Set only while phase is "exporting". */
  exportProgress: { doneMs: Ms; totalMs: Ms } | null;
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
  /** Defaults to renderExport. */
  exporter?: typeof renderExport;
  /** Defaults to an object URL and a temporary anchor. */
  download?: (file: ExportFile) => void;
}

export interface Booth {
  subscribe(listener: () => void): () => void;
  getSnapshot(): BoothSnapshot;
  /** Leaves setup. */
  start(inputMode: InputMode, message?: string | null): void;
  /** Records the given layer, or the armed one. Idle only. */
  record(id?: LayerId): void;
  /** The four layer edits below run only while idle. */
  armLayer(id: LayerId): void;
  addLayer(voice: string): void;
  deleteLayer(id: LayerId): void;
  changeVoice(id: LayerId, voice: string): void;
  play(mode: MonitorMode): void;
  /** Idle only. Takes effect on the next Pass. */
  setInputMode(mode: InputMode): void;
  clearAll(): void;
  /** Swaps the picture. Idle only. Returns false and changes nothing when a layer holds Hits and
   *  `confirmed` is not true: the UI asks the user, then calls again with true. The previous source
   *  is released on a swap; a refused `next` stays the caller's to release. */
  setPicture(next: PictureSource, confirmed?: boolean): boolean;
  /** Synchronous and idempotent. Discards a partial pass and keeps the store. */
  stopAll(): void;
  /** Idle only. Renders, then downloads each file. Call only from the user's Export press. */
  startExport(opts: ExportOptions): void;
  /** Cancels a running export at once: no download, status line says cancelled. */
  cancelExport(): void;
}

const sizeOf = (n: number): string =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1048576).toFixed(1)} MB`;

export const FRIENDLY_TAP = "No microphone. Use Space or tap instead.";

export function createBooth(opts: BoothOptions): Booth {
  const { kit } = opts;
  const raf = opts.raf ?? ((cb) => window.requestAnimationFrame(cb));
  const cancelRaf = opts.cancelRaf ?? ((id) => window.cancelAnimationFrame(id));
  const listeners = new Set<() => void>();

  let snap: BoothSnapshot = {
    phase: "setup",
    armedLayerId: "footsteps",
    passStartMs: 0,
    replayStartMs: 0,
    mode: "finished",
    clipNowMs: 0,
    countInStartMs: 0,
    store: defaultStore(),
    passHits: [],
    message: null,
    outcome: null,
    inputMode: opts.inputMode ?? "tap",
    picture: { kind: "scene" },
    exportProgress: null,
  };
  let playback: { synth: Synth; tap: TapSource } | null = null;
  let unsubs: Array<() => void> = [];
  let rafId: number | null = null;
  let layerSeq = 0; // ids for added layers
  let exportRun = 0; // bumped on every export start and cancel; a running export polls it
  let run = 0; // bumped on every new run and on stop, to drop late async results

  const publish = (patch: Partial<BoothSnapshot>) => {
    // A layer edit makes an old outcome line stale.
    if ("store" in patch && !("outcome" in patch))
      patch = { ...patch, outcome: null };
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
      if (clip >= pictureDurationMs(snap.picture)) {
        endInput();
        playback?.synth.stop(); // nothing was scheduled; keeps the lifecycle the same
        publish({
          phase: "idle",
          store: commitPass(snap.store, snap.armedLayerId, snap.passHits),
          passHits: [],
          clipNowMs: 0,
          outcome: {
            kind: "passDone",
            layerId: snap.armedLayerId,
            hits: snap.passHits.length,
          },
        });
        return;
      }
      publish({ phase: clip >= 0 ? "pass" : "countIn", clipNowMs: clip });
    } else if (snap.phase === "replay") {
      const clip = now - snap.replayStartMs;
      if (clip >= pictureDurationMs(snap.picture)) {
        // Do not stop the synth: the last sound may still be ringing.
        publish({
          phase: "idle",
          clipNowMs: 0,
          outcome: { kind: "replayDone" },
        });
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

  const cancelExport = () => {
    if (snap.phase !== "exporting") return;
    exportRun++;
    publish({
      phase: "idle",
      exportProgress: null,
      message: "Export cancelled.",
      outcome: { kind: "exportStopped" },
    });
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

    record(armed = snap.armedLayerId) {
      if (snap.phase !== "idle" || !snap.store.some((l) => l.id === armed))
        return;
      const id = ++run;
      spaceGuard().on();
      playback?.synth.stop();
      playback = kit.createPlayback();
      const pb = playback;
      const now = kit.engine.now();
      const passStartMs = now + 3 * COUNT_STEP_MS;
      publish({
        phase: "countIn",
        armedLayerId: armed,
        passStartMs,
        countInStartMs: now,
        passHits: [],
        clipNowMs: now - passStartMs,
        message: null,
        outcome: null,
      });

      const listenTo = (source: EventSource) => {
        unsubs.push(
          kit.gate.wrap(source).subscribe((e) => {
            if (e.type !== "onset") return;
            const hits = acceptHit(
              snap.passHits,
              e.timestamp,
              passStartMs,
              pictureDurationMs(snap.picture),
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
        outcome: null,
      });
      for (const s of plan) {
        synth.schedule(s.voice, s.atMs).catch(() => {
          publish({ message: `Could not play ${nameOf(snap.store, s.layer)}` });
        });
      }
      startLoop();
    },

    armLayer(id) {
      if (snap.phase === "idle" && snap.store.some((l) => l.id === id))
        publish({ armedLayerId: id });
    },

    addLayer(voice) {
      if (snap.phase !== "idle" || snap.store.length >= MAX_LAYERS) return;
      const id = `layer-${++layerSeq}`;
      publish({ store: addLayer(snap.store, voice, id), armedLayerId: id });
    },

    deleteLayer(id) {
      const i = snap.store.findIndex((l) => l.id === id);
      if (snap.phase !== "idle" || i < 0 || snap.store.length <= 1) return;
      const store = deleteLayer(snap.store, id);
      publish({
        store,
        armedLayerId:
          snap.armedLayerId === id
            ? store[armedIndexAfterDelete(store.length, i)]!.id
            : snap.armedLayerId,
      });
    },

    changeVoice(id, voice) {
      if (snap.phase === "idle")
        publish({ store: setVoice(snap.store, id, voice) });
    },

    setInputMode(mode) {
      if (snap.phase === "idle") publish({ inputMode: mode });
    },

    clearAll() {
      if (snap.phase === "idle") publish({ store: clearAll(snap.store) });
    },

    setPicture(next, confirmed = false) {
      if (snap.phase !== "idle") return false;
      const hasHits = snap.store.some((l) => l.hits.length > 0);
      if (hasHits && !confirmed) return false;
      releasePictureSource(snap.picture);
      publish({
        picture: next,
        store: hasHits ? clearAll(snap.store) : snap.store,
      });
      return true;
    },

    startExport(eo) {
      if (snap.phase !== "idle") return;
      const id = ++exportRun;
      const totalMs = pictureDurationMs(snap.picture);
      const live = () => id === exportRun;
      publish({
        phase: "exporting",
        exportProgress: { doneMs: 0, totalMs },
        message: null,
        outcome: null,
      });
      (opts.exporter ?? renderExport)(
        snap.store,
        totalMs,
        snap.picture,
        eo,
        (doneMs, t) =>
          live() && publish({ exportProgress: { doneMs, totalMs: t } }),
        () => !live(),
      ).then(
        (files) => {
          if (!live()) return; // cancelled: discard the result
          files.forEach(opts.download ?? downloadFile);
          const size = files.reduce((n, f) => n + f.blob.size, 0);
          const name =
            files.length === 1 ? files[0]!.fileName : `${files.length} files`;
          publish({
            phase: "idle",
            exportProgress: null,
            message: `Exported ${name} · ${sizeOf(size)}`,
            outcome: { kind: "exported" },
          });
        },
        (e: ExportError) => {
          if (!live()) return;
          publish({
            phase: "idle",
            exportProgress: null,
            message: e?.message ?? "Export failed.",
            outcome: { kind: "exportStopped" },
          });
        },
      );
    },

    cancelExport,

    stopAll() {
      cancelExport();
      run++; // drops a pending capture.start() result
      if (
        snap.phase !== "setup" &&
        (snap.phase !== "idle" || snap.passHits.length)
      ) {
        const wasPass = snap.phase === "countIn" || snap.phase === "pass";
        publish({
          phase: "idle",
          passHits: [],
          clipNowMs: 0,
          ...(wasPass && {
            outcome: {
              kind: "passCancelled" as const,
              layerId: snap.armedLayerId,
              previousHits:
                snap.store.find((l) => l.id === snap.armedLayerId)?.hits
                  .length ?? 0,
            },
          }),
        });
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
