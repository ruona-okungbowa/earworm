// Director: holds the game store and interprets machine effects for every task kind.
import type {
  EarwormEvent,
  Ms,
  OnsetEvent,
  ReleaseEvent,
  Unsubscribe,
} from "@earworm/core";
import { planRun } from "../plan.js";
import { planCue } from "../audio/cues.js";
import type { Bed } from "../audio/bed.js";
import { play } from "../audio/play.js";
import { judgeHum, summariseHold, summarisePitch } from "../judge/hum.js";
import { judgeKnock } from "../judge/knock.js";
import { silenceStep, startSilence } from "../judge/silence.js";
import type { SilenceConfig, SilenceInput } from "../judge/silence.js";
import { judgeFinal } from "../judge/final.js";
import { listen } from "../listen.js";
import { initialState, reduce } from "../machine.js";
import type { Effect, GameEvent, GameState, TaskSpec } from "../machine.js";
import { DEFAULT_NOTE_MIDI, THRESHOLDS } from "../progression.js";
import type { Distractor } from "../progression.js";
import { collectPitch, createActiveSource, tapHouseGate } from "./input.js";
import type { ActiveSource } from "./input.js";
import type { Session } from "./session.js";
import { formatClock, startSessionClock } from "./session-clock.js";
import { CAPTIONS } from "../story/script.js";
import type { Ticker } from "./ticker.js";

/** One visible beat of a sound: a hollow ring for the house, a gold dot for the player (Req 19.3). */
export interface Pulse {
  id: number;
  kind: "house" | "player";
  /** -1 left to 1 right. */
  pan: number;
  atMs: Ms;
}

/** How long a pulse stays in the feed; the CSS animation fits inside it. */
export const PULSE_MS = 900;
/** Knocks closer together than this count as one run in the caption's {n}. */
const RUN_GAP_MS = 1500;

export interface DirectorSnapshot {
  state: GameState;
  /** Pulses that have started and not yet faded. */
  pulses: readonly Pulse[];
  /** True while a cue (plus gate tail) is sounding: the HUD shows "The house is speaking." */
  speaking: boolean;
  /** Latest cue caption, e.g. "[the hive knocks back: ● ● ●]". */
  caption: string | null;
}

export interface Director {
  getSnapshot(): DirectorSnapshot;
  subscribe(fn: () => void): Unsubscribe;
  dispatch(e: GameEvent): void;
  /** Local "HH:MM" for an audio-clock time, from the session clock (the one wall-clock read). */
  formatClock(atMs: Ms): string;
  /** The one source the game listens to; follows state.mode. */
  readonly input: ActiveSource;
  dispose(): void;
}

export interface DirectorOptions {
  session: Session;
  ticker: Ticker;
  master?: () => number;
  /** Ambient bed; the director starts it on first gameplay and follows the act. main.tsx stops it. */
  bed?: () => Bed;
  /** Called on the `stopAll` effect (Leave). stop.ts supplies the real teardown. */
  onStopAll?: () => void;
}

interface CueEnd {
  endMs: Ms;
  speakingUntilMs: Ms;
}

export function createDirector(opts: DirectorOptions): Director {
  const { session, ticker } = opts;
  const { engine } = session;
  const houseTap = tapHouseGate(session.gatedTap);
  const input = createActiveSource({ mic: session.gatedMic, tap: houseTap });
  const wall = startSessionClock(engine);

  let state = initialState();
  let speaking = false;
  let speakingUntil: Ms = 0;
  let caption: string | null = null;
  let pulses: Pulse[] = [];
  let pendingPulses: Pulse[] = [];
  let pulseId = 0;
  let runCount = 0;
  let lastKnockMs = -Infinity;
  let lastHumPulseMs = -Infinity;
  let snap: DirectorSnapshot = { state, pulses, speaking, caption };
  // Cues play one after another: each starts at the previous one's endMs.
  let tail: Promise<CueEnd> = Promise.resolve({ endMs: 0, speakingUntilMs: 0 });
  /** Resolves with the end of the whole cue queue (last speakingUntilMs). */
  const cueDone = (): Promise<Ms> => tail.then((r) => r.speakingUntilMs);
  let answerHook: ((itWasMe: boolean) => void) | null = null;
  let cancelTask: () => void = () => {};
  let token = 0; // bumps on every new task, so a stale result is dropped
  const listeners = new Set<() => void>();

  const publish = (): void => {
    snap = { state, pulses, speaking, caption };
    listeners.forEach((l) => l());
  };

  // Bed plays from the mic check on (the noise floor is measured with it running).
  const PRE_GAME = ["title", "contentNote", "micExplainer", "tapPath", "left"];
  function syncBed(): void {
    const p = state.phase;
    if (!opts.bed || PRE_GAME.includes(p.kind)) return;
    const act =
      p.kind === "actCard"
        ? p.act
        : p.kind === "notebook" || p.kind === "lastHive"
          ? 3
          : p.kind === "hive" ||
              p.kind === "hiveTold" ||
              p.kind === "hiveLeaves"
            ? 2
            : 1;
    const level = 0.5 * Math.min(1, opts.master?.() ?? 1);
    if (act === bedAct && level === bedLevel) return; // dispatch runs every tick
    const bed = opts.bed();
    if (bedAct === null) bed.start();
    bed.setMaster(level);
    bed.setAct(act);
    bedAct = act;
    bedLevel = level;
  }
  let bedAct: 1 | 2 | 3 | null = null;
  let bedLevel = -1;

  const dispatch = (e: GameEvent): void => {
    // The answer also un-pauses the silence judge that asked.
    if (e.type === "WAS_IT_YOU") answerHook?.(e.itWasMe);
    const r = reduce(state, e);
    state = r.state;
    if (state.mode) input.setMode(state.mode);
    syncBed();
    publish();
    r.effects.forEach(run);
  };

  function runCue(eff: Extract<Effect, { type: "cue" }>): void {
    const plan = planCue(eff.id, eff.args ?? {}, state.plan ?? planRun(0));
    const ctx = {
      synth: session.synth,
      engine,
      master: opts.master ?? (() => 1),
      scares: () => state.scares ?? false,
      onSpeaking: ({ startMs, untilMs }: { startMs: Ms; untilMs: Ms }) => {
        houseTap.addSpan(startMs, untilMs);
        speakingUntil = Math.max(speakingUntil, untilMs);
        speaking = true;
        publish();
      },
    };
    tail = tail
      .then((prev) => {
        const first = plan.sounds[0];
        if (first) caption = first.caption;
        const at = Math.max(engine.now(), prev.endMs);
        for (const s of plan.sounds)
          pendingPulses.push({
            id: ++pulseId,
            kind: "house",
            pan: s.pan ?? 0,
            atMs: at + s.offsetMs,
          });
        return play(ctx, plan, at);
      })
      .catch(() => ({ endMs: engine.now(), speakingUntilMs: engine.now() }));
  }

  function runTask(task: TaskSpec): void {
    cancelTask();
    const mine = ++token;
    const live = (): boolean => mine === token;
    const offs: Unsubscribe[] = [];
    let ended = false;
    cancelTask = () => {
      ended = true;
      offs.forEach((f) => f());
      offs.length = 0;
    };
    const finish = (e: GameEvent): void => {
      if (ended || !live()) return;
      cancelTask();
      dispatch(e);
    };

    /**
     * Silence judge shared by still and final tasks. Ticks pause while the house speaks.
     * A first short break asks "Was it you?": the machine is told, and the timer stays paused until WAS_IT_YOU.
     */
    const watchSilence = (
      cfg: SilenceConfig,
      distractors: readonly Distractor[],
      restartOnBreak: boolean,
    ): void => {
      let s = startSilence(engine.now());
      const fired = new Set<number>();
      const feed = (i: SilenceInput): void => {
        if (ended || !live()) return;
        const before = s.status;
        s = silenceStep(s, i, cfg);
        if (s.status === "kept")
          return finish({
            type: "SILENCE_RESULT",
            status: "kept",
            atMs: engine.now(),
          });
        if (s.status === "broken") {
          if (!restartOnBreak)
            return finish({
              type: "SILENCE_RESULT",
              status: "broken",
              atMs: s.brokenAtMs ?? engine.now(),
            });
          s = startSilence(engine.now());
          return;
        }
        if (s.status === "asking" && before !== "asking")
          dispatch({ type: "ASK_WAS_IT_YOU" });
        if (i.type === "tick")
          distractors.forEach((d, ix) => {
            if (fired.has(ix) || s.elapsedMs < d.atStillMs) return;
            fired.add(ix);
            runCue({ type: "cue", id: d.voice, args: { pan: d.pan } });
          });
      };
      answerHook = (itWasMe) => feed({ type: "answer", itWasMe });
      offs.push(
        () => {
          answerHook = null;
        },
        input.subscribe((e) => feed({ type: "event", e })),
        ticker.subscribe((nowMs) =>
          feed({ type: "tick", nowMs, speaking: nowMs <= speakingUntil }),
        ),
      );
    };

    if (task.kind === "knock" || task.kind === "name") {
      const isName = task.kind === "name";
      // The Listener opens after the last queued cue's speakingUntilMs.
      void cueDone().then((cueEnd) => {
        if (ended || !live()) return;
        const openAtMs = Math.max(cueEnd, engine.now());
        const l = listen(input, ticker, {
          openAtMs,
          targetHits: isName ? task.maxHits : task.target.length,
          ...(isName && { extraHits: 0 }),
        });
        offs.push(l.cancel);
        void l.done.then(({ hits }) => {
          const atMs = engine.now();
          if (isName) return finish({ type: "NAME_RESULT", hits, atMs });
          finish({
            type: "KNOCK_RESULT",
            verdict: judgeKnock(task.target, hits, state.task.ambiguousUsed)
              .verdict,
          });
        });
      });
      return;
    }

    if (task.kind === "final") {
      const target = Math.max(task.name.length, task.gran.length);
      const open = (): void => {
        if (ended || !live()) return;
        const l = listen(input, ticker, {
          openAtMs: engine.now(),
          targetHits: target,
          extraHits: 0,
        });
        offs.push(l.cancel);
        // No hits means the idle timer closed it: listen again, so the silence countdown can finish.
        void l.done.then(({ hits }) =>
          hits.length === 0
            ? open()
            : finish({
                type: "FINAL_RESULT",
                verdict: judgeFinal(hits, task.name, task.gran),
              }),
        );
      };
      open();
      // The task is only sent once the countdown is on screen, so silence never counts earlier (Req 16.9).
      if (task.silenceSeconds !== null)
        watchSilence(
          { requiredMs: task.silenceSeconds * 1000, askWasItYou: false },
          [],
          true,
        );
      return;
    }

    if (task.kind === "hum") {
      // Hold task: press and release on the tap source.
      const startMs = engine.now();
      const deadline =
        startMs + THRESHOLDS.listener.idleCloseMs + task.seconds * 1000;
      if (input.mode === "mic") {
        const pitch = collectPitch(input);
        offs.push(pitch.stop);
        const micVerdict = (): GameEvent => {
          const sum = summarisePitch(pitch.events, session.frameIntervalMs());
          const verdict = judgeHum(sum, {
            seconds: task.seconds,
            noteMidi: state.noteMidi ?? DEFAULT_NOTE_MIDI,
          });
          return {
            type: "HUM_RESULT",
            verdict,
            midi: sum.midi,
            atMs: engine.now(),
          };
        };
        offs.push(
          ticker.subscribe((now) => {
            if (now >= deadline) finish(micVerdict());
          }),
        );
        return;
      }
      const held: Array<OnsetEvent | ReleaseEvent> = [];
      const verdictNow = (): GameEvent => {
        const verdict = judgeHum(summariseHold(held), {
          seconds: task.seconds,
          noteMidi: state.noteMidi ?? DEFAULT_NOTE_MIDI,
        });
        return { type: "HUM_RESULT", verdict, midi: null, atMs: engine.now() };
      };
      offs.push(
        input.subscribe((e: EarwormEvent) => {
          if (e.type === "onset" && e.source === "tap") held.push(e);
          else if (e.type === "release") {
            held.push(e);
            finish(verdictNow());
          }
        }),
        ticker.subscribe((now) => {
          if (now >= deadline) finish(verdictNow());
        }),
      );
      return;
    }

    // task.kind === "still": starts after the queued cues (hive-hum, name knock), so the timer begins clean.
    void cueDone().then(() => {
      if (ended || !live()) return;
      watchSilence(
        { requiredMs: task.seconds * 1000, askWasItYou: task.askWasItYou },
        task.distractors,
        false,
      );
    });
  }

  function run(eff: Effect): void {
    switch (eff.type) {
      case "cue":
        return runCue(eff);
      case "task":
        return runTask(eff.task);
      case "cancelTask":
        token++;
        return cancelTask();
      case "stopAll":
        token++;
        cancelTask();
        offTick();
        offInput();
        opts.onStopAll?.();
    }
  }

  // Every detected input gets a gold dot and a caption (Req 19.1). Tap onsets show as taps, mic onsets as knocks.
  const offInput = input.subscribe((e: EarwormEvent) => {
    if (e.type === "onset") {
      runCount = e.timestamp - lastKnockMs <= RUN_GAP_MS ? runCount + 1 : 1;
      lastKnockMs = e.timestamp;
      caption = (
        e.source === "tap" ? CAPTIONS.yourTap : CAPTIONS.yourKnock
      ).replace("{n}", String(runCount));
    } else if (e.type === "pitch" && e.timestamp - lastHumPulseMs >= PULSE_MS) {
      lastHumPulseMs = e.timestamp;
      caption = CAPTIONS.yourHum;
    } else return;
    pendingPulses.push({
      id: ++pulseId,
      kind: "player",
      pan: 0,
      atMs: e.timestamp,
    });
    publish();
  });

  const offTick = ticker.subscribe((nowMs) => {
    if (pendingPulses.length || pulses.length) {
      const next = [
        ...pulses,
        ...pendingPulses.filter((p) => p.atMs <= nowMs),
      ].filter((p) => nowMs - p.atMs < PULSE_MS);
      pendingPulses = pendingPulses.filter((p) => p.atMs > nowMs);
      pulses = next;
    }
    const now = nowMs <= speakingUntil;
    if (now !== speaking) {
      speaking = now;
      publish(); // TICK below publishes too; this keeps the flag right for the first frame
    }
    dispatch({ type: "TICK", nowMs });
  });

  return {
    getSnapshot: () => snap,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    dispatch,
    formatClock: (atMs) => formatClock(atMs, wall.wallAtZeroMs),
    input,
    dispose() {
      token++;
      cancelTask();
      offTick();
      offInput();
    },
  };
}
