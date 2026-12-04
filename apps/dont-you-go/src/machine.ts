// Game state machine (early version). Pure: every time arrives on an event.
import { intervalsToPattern } from "@earworm/core";
import type { Ms, Pattern } from "@earworm/core";
import type { CueArgs, CueId } from "./audio/cues.js";
import type { FinalVerdict } from "./judge/final.js";
import type { HumVerdict } from "./judge/hum.js";
import type { KnockVerdict } from "./judge/knock.js";
import type { SessionEvent } from "./notebook.js";
import { pickGran, planRun } from "./plan.js";
import type { RunPlan } from "./plan.js";
import {
  BEATS,
  CANDLE_START_MS,
  CLEAN_HIVE_BONUS_MS,
  DEFAULT_NOTE_MIDI,
  HIVE_COUNT,
  MAX_TICK_DELTA_MS,
  STRIKES_PER_HIVE,
  STRIKE_COST_MS,
  WAKE_PATTERNS,
} from "./progression.js";
import type {
  BeatSpec,
  Distractor,
  KnockPatternId,
  StepSpec,
} from "./progression.js";

export type TaskSpec =
  | { kind: "hum"; seconds: number }
  | { kind: "name"; minHits: number; maxHits: number }
  | {
      kind: "final";
      name: Pattern;
      gran: Pattern;
      silenceSeconds: number | null;
    }
  | { kind: "knock"; target: Pattern }
  | {
      kind: "still";
      seconds: number;
      answers: boolean;
      resist: boolean;
      askWasItYou: boolean;
      distractors: readonly Distractor[];
    };

export type Ending = "told" | "swarm" | "unrung";
export type HiveStatus = "untold" | "told" | "left";

export type Phase =
  | { kind: "title" }
  | { kind: "contentNote" }
  | { kind: "micExplainer" }
  | { kind: "tapPath" }
  | { kind: "micCheck" }
  | { kind: "intro" }
  | { kind: "humNote"; attempts: number }
  | { kind: "knockName"; attempts: number }
  | { kind: "nameStored" }
  | { kind: "actCard"; act: 1 | 2 | 3 }
  | { kind: "kitchen" }
  | { kind: "clockStopped"; atMs: Ms }
  | { kind: "hive"; step: number }
  | { kind: "hiveTold" }
  | { kind: "hiveLeaves" }
  | { kind: "backDoor" }
  | { kind: "notebook" }
  | { kind: "lastHive" }
  | { kind: "ending"; ending: Ending }
  | { kind: "about"; from: Ending }
  | { kind: "left" };

export interface TaskCounters {
  ambiguousUsed: number;
  hearAgainUsed: number;
  unclearTries: number;
}

export interface GameState {
  phase: Phase;
  mode: "mic" | "tap" | null;
  scares: boolean | null;
  plan: RunPlan | null;
  name: Pattern | null;
  noteMidi: number | null;
  candleMs: number;
  lastTickMs: Ms | null;
  paused: boolean;
  hives: readonly HiveStatus[];
  hiveIx: number;
  strikes: readonly number[];
  task: TaskCounters;
  /** The last-hive silence option (L45) is on screen; silence counts only from then. */
  countdownShown: boolean;
  /** A first short break asked "Was it you?"; the silence timer stays paused until WAS_IT_YOU. */
  askingWasItYou: boolean;
  log: readonly SessionEvent[];
  endingsFound: readonly Ending[];
  ending: Ending | null;
}

export type GameEvent =
  | { type: "BEGIN" }
  | { type: "SCARE_CHOSEN"; scares: boolean }
  | { type: "MODE_CHOSEN"; mode: "mic" | "tap"; seed: number; atMs: Ms }
  | { type: "MIC_DENIED" }
  | { type: "CONTINUE" }
  | { type: "HUM_RESULT"; verdict: HumVerdict; midi: number | null; atMs: Ms }
  | { type: "NAME_RESULT"; hits: Pattern; atMs: Ms }
  | { type: "KNOCK_RESULT"; verdict: KnockVerdict }
  | { type: "SILENCE_RESULT"; status: "kept" | "broken"; atMs: Ms }
  | { type: "ASK_WAS_IT_YOU" }
  | { type: "WAS_IT_YOU"; itWasMe: boolean; atMs: Ms }
  | { type: "FINAL_RESULT"; verdict: FinalVerdict }
  | { type: "HEAR_AGAIN" }
  | { type: "HIDDEN" }
  | { type: "VISIBLE" }
  | { type: "TICK"; nowMs: Ms }
  | { type: "LEAVE" }
  | { type: "RETURN_LAST_HIVE" }
  | { type: "BEGIN_AGAIN"; seed: number }
  | { type: "ABOUT" }
  | { type: "BACK" };

export type Effect =
  | { type: "cue"; id: CueId; args?: CueArgs }
  | { type: "task"; task: TaskSpec }
  | { type: "cancelTask" }
  | { type: "stopAll" };

type Result = { state: GameState; effects: Effect[] };

const NO_TASK: TaskCounters = {
  ambiguousUsed: 0,
  hearAgainUsed: 0,
  unclearTries: 0,
};
const HUM_ATTEMPTS = 2;

export function initialState(): GameState {
  return {
    phase: { kind: "title" },
    mode: null,
    scares: null,
    plan: null,
    name: null,
    noteMidi: null,
    candleMs: CANDLE_START_MS,
    lastTickMs: null,
    paused: false,
    hives: Array<HiveStatus>(HIVE_COUNT).fill("untold"),
    hiveIx: 0,
    strikes: Array<number>(HIVE_COUNT).fill(0),
    task: NO_TASK,
    countdownShown: false,
    askingWasItYou: false,
    log: [],
    endingsFound: [],
    ending: null,
  };
}

const hiveBeats = BEATS.filter(
  (b): b is Extract<BeatSpec, { kind: "hive" }> => b.kind === "hive",
);
const humBeat = BEATS.find(
  (b): b is Extract<BeatSpec, { kind: "hum" }> => b.kind === "hum",
);
const kitchenBeat = BEATS.find(
  (b): b is Extract<BeatSpec, { kind: "clock" }> => b.kind === "clock",
);
const lastBeat = BEATS.find(
  (b): b is Extract<BeatSpec, { kind: "last" }> => b.kind === "last",
);
const nameBeat = BEATS.find(
  (b): b is Extract<BeatSpec, { kind: "name" }> => b.kind === "name",
);

const to = (
  s: GameState,
  patch: Partial<GameState>,
  effects: Effect[] = [],
): Result => ({
  state: { ...s, ...patch },
  effects,
});

const humTask = (seconds: number): Effect => ({
  type: "task",
  task: { kind: "hum", seconds },
});

function wakeEffects(s: GameState, id: KnockPatternId): Effect[] {
  return [
    {
      type: "cue",
      id: "hive-wake",
      args: { pattern: id, pan: s.plan?.hive1Pan ?? 0 },
    },
    {
      type: "task",
      task: { kind: "knock", target: intervalsToPattern(WAKE_PATTERNS[id]) },
    },
  ];
}

function stepEffects(s: GameState, step: StepSpec): Effect[] {
  switch (step.kind) {
    case "wake":
      return wakeEffects(s, step.pattern);
    case "tell":
      return [humTask(step.seconds)];
    case "still":
      return [
        ...(step.answers ? [{ type: "cue", id: "hive-answer" } as const] : []),
        {
          type: "task",
          task: {
            kind: "still",
            seconds: step.seconds,
            answers: step.answers,
            resist: step.resist,
            askWasItYou: step.askWasItYou,
            distractors: step.distractors,
          },
        },
      ];
    case "nameCue":
      return [
        {
          type: "cue",
          id: "hive-name",
          ...(s.name && { args: { name: s.name } }),
        },
      ];
    case "humCue":
      return [
        {
          type: "cue",
          id: "hive-hum",
          ...(s.noteMidi !== null && { args: { noteMidi: s.noteMidi } }),
        },
      ];
  }
}

const currentStep = (s: GameState): StepSpec | undefined =>
  s.phase.kind === "hive"
    ? hiveBeats[s.hiveIx]?.steps[s.phase.step]
    : undefined;

/** Enters step `ix` of the current hive with fresh task counters. */
function enterStep(s: GameState, ix: number): Result {
  const next = {
    ...s,
    phase: { kind: "hive", step: ix } as Phase,
    task: NO_TASK,
    askingWasItYou: false,
  };
  const step = hiveBeats[s.hiveIx]?.steps[ix];
  if (!step) return { state: next, effects: [] };
  // A cue-only step plays, then hands to the next step; the director holds the Listener until the cue ends.
  if (step.kind === "nameCue" || step.kind === "humCue") {
    const r = enterStep(s, ix + 1);
    return {
      state: r.state,
      effects: [...stepEffects(next, step), ...r.effects],
    };
  }
  return { state: next, effects: stepEffects(next, step) };
}

function finishHive(s: GameState): Result {
  const clean = (s.strikes[s.hiveIx] ?? 0) === 0;
  const hives = s.hives.map((h, i) => (i === s.hiveIx ? "told" : h));
  // The told line (L26) shows first; CONTINUE then moves on.
  return to(
    s,
    {
      hives,
      phase: { kind: "hiveTold" },
      candleMs: s.candleMs + (clean ? CLEAN_HIVE_BONUS_MS : 0),
    },
    [{ type: "cancelTask" }],
  );
}

function afterHive(s: GameState): Result {
  // Every hive left: the Swarm ending, Act III skipped (Req 12.5).
  if (s.hives.every((h) => h === "left")) return endWith(s, "swarm");
  if (s.hiveIx + 1 < hiveBeats.length)
    return enterStep({ ...s, hiveIx: s.hiveIx + 1 }, 0);
  return to(s, { phase: { kind: "backDoor" } });
}

/** Sets the ending once; a second call changes nothing (Req 12.8). */
function endWith(s: GameState, ending: Ending): Result {
  if (s.ending !== null) return to(s, {});
  return to(
    s,
    {
      phase: { kind: "ending", ending },
      ending,
      task: NO_TASK,
      endingsFound: s.endingsFound.includes(ending)
        ? s.endingsFound
        : [...s.endingsFound, ending],
    },
    [
      { type: "cancelTask" },
      ...(ending === "unrung"
        ? [{ type: "cue", id: "kitchen-tick" } as const]
        : []),
    ],
  );
}

function finalTask(s: GameState): Effect {
  const name = s.name ?? [];
  return {
    type: "task",
    task: {
      kind: "final",
      name,
      gran: pickGran(s.plan ?? planRun(0), name),
      silenceSeconds: s.countdownShown
        ? (lastBeat?.silenceSeconds ?? 20)
        : null,
    },
  };
}

/** The silence option shows at once when the candle is low (Req 16.10). */
function lastHive(s: GameState): Result {
  const n: GameState = {
    ...s,
    phase: { kind: "lastHive" },
    task: NO_TASK,
    countdownShown: s.candleMs < (lastBeat?.silenceCutoffCandleMs ?? 120_000),
  };
  return { state: n, effects: [finalTask(n)] };
}

// The candle runs from the kitchen clock on, in every gameplay phase.
const TICKING = new Set<Phase["kind"]>([
  "kitchen",
  "clockStopped",
  "hive",
  "hiveTold",
  "hiveLeaves",
  "backDoor",
  "notebook",
  "lastHive",
]);
const ticks = (p: Phase): boolean =>
  p.kind === "actCard" ? p.act > 1 : TICKING.has(p.kind);

/** One strike on the current hive (strikes are live in hive beats only). */
function strike(s: GameState, extra: SessionEvent[] = []): Result {
  const count = (s.strikes[s.hiveIx] ?? 0) + 1;
  const strikes = s.strikes.map((n, i) => (i === s.hiveIx ? count : n));
  const base = {
    ...s,
    strikes,
    candleMs: Math.max(0, s.candleMs - STRIKE_COST_MS),
    log: [...s.log, ...extra],
  };
  if (count >= STRIKES_PER_HIVE) {
    const hives = s.hives.map((h, i) => (i === s.hiveIx ? "left" : h));
    return to(base, { hives, phase: { kind: "hiveLeaves" } }, [
      { type: "cancelTask" },
    ]);
  }
  return enterStep(base, s.phase.kind === "hive" ? s.phase.step : 0);
}

function nextStep(s: GameState): Result {
  const ix = s.phase.kind === "hive" ? s.phase.step + 1 : 0;
  return hiveBeats[s.hiveIx] && ix < hiveBeats[s.hiveIx]!.steps.length
    ? enterStep(s, ix)
    : finishHive(s);
}

function kitchen(s: GameState): Result {
  return to(
    s,
    { phase: { kind: "kitchen" }, task: NO_TASK, askingWasItYou: false },
    [
      { type: "cue", id: "kitchen-tick" },
      {
        type: "task",
        task: {
          kind: "still",
          seconds: kitchenBeat?.seconds ?? 8,
          answers: false,
          resist: false,
          askWasItYou: true,
          distractors: kitchenBeat?.distractors ?? [],
        },
      },
    ],
  );
}

const AFTER_ENDING = new Set<GameEvent["type"]>([
  "RETURN_LAST_HIVE",
  "BEGIN_AGAIN",
  "ABOUT",
  "BACK",
  "LEAVE",
  "TICK",
  "HIDDEN",
  "VISIBLE",
]);

export function reduce(s: GameState, e: GameEvent): Result {
  if (s.ending !== null && !AFTER_ENDING.has(e.type)) return to(s, {});
  const r = step(s, e);
  // Candle at zero ends the current beat with Unrung (Req 12.6).
  if (r.state.candleMs > 0 || r.state.ending !== null || !ticks(r.state.phase))
    return r;
  const end = endWith(r.state, "unrung");
  return { state: end.state, effects: [...r.effects, ...end.effects] };
}

function step(s: GameState, e: GameEvent): Result {
  const p = s.phase;
  switch (e.type) {
    case "LEAVE":
      return to(s, { phase: { kind: "left" } }, [
        { type: "cancelTask" },
        { type: "stopAll" },
      ]);

    case "RETURN_LAST_HIVE":
      if (p.kind !== "ending") return to(s, {});
      return lastHive({ ...s, ending: null });

    case "BEGIN_AGAIN": {
      if (p.kind !== "ending") return to(s, {});
      // Keeps the input choice and endingsFound; clears name, note, log and strikes, and reseeds.
      return to(
        s,
        {
          ...initialState(),
          mode: s.mode,
          scares: s.scares,
          plan: planRun(e.seed),
          lastTickMs: s.lastTickMs,
          paused: s.paused,
          endingsFound: s.endingsFound,
          phase: { kind: "intro" },
        },
        [{ type: "cancelTask" }],
      );
    }

    case "ABOUT":
      return p.kind === "ending"
        ? to(s, { phase: { kind: "about", from: p.ending } })
        : to(s, {});

    case "BACK":
      return p.kind === "about"
        ? to(s, { phase: { kind: "ending", ending: p.from } })
        : to(s, {});

    case "HIDDEN":
      return to(s, { paused: true });

    case "VISIBLE":
      // Reset the tick base so the hidden gap never reaches the candle.
      return to(s, { paused: false, lastTickMs: null });

    case "ASK_WAS_IT_YOU":
      return p.kind === "kitchen" || p.kind === "hive"
        ? to(s, { askingWasItYou: true })
        : to(s, {});

    case "WAS_IT_YOU":
      // Neither answer costs anything. "It was me" restarts the count in the judge, not here.
      return (p.kind === "kitchen" || p.kind === "hive") && !e.itWasMe
        ? to(s, {
            askingWasItYou: false,
            log: [...s.log, { type: "not-me", atMs: e.atMs }],
          })
        : to(s, { askingWasItYou: false });

    case "TICK": {
      const last = s.lastTickMs;
      const delta =
        last === null
          ? 0
          : Math.min(Math.max(e.nowMs - last, 0), MAX_TICK_DELTA_MS);
      const live = ticks(p) && !s.paused;
      return to(s, {
        lastTickMs: e.nowMs,
        candleMs: live ? Math.max(0, s.candleMs - delta) : s.candleMs,
      });
    }

    case "BEGIN":
      return p.kind === "title"
        ? to(s, { phase: { kind: "contentNote" } })
        : to(s, {});

    case "SCARE_CHOSEN":
      return p.kind === "contentNote"
        ? to(s, { scares: e.scares, phase: { kind: "micExplainer" } })
        : to(s, {});

    case "MODE_CHOSEN":
      if (p.kind !== "micExplainer") return to(s, {});
      return to(s, {
        mode: e.mode,
        plan: planRun(e.seed),
        phase: { kind: e.mode === "tap" ? "tapPath" : "micCheck" },
      });

    case "MIC_DENIED":
      return p.kind === "micExplainer" || p.kind === "micCheck"
        ? to(s, {
            mode: "tap",
            plan: s.plan ?? planRun(0),
            phase: { kind: "tapPath" },
          })
        : to(s, {});

    case "CONTINUE":
      switch (p.kind) {
        case "tapPath":
        case "micCheck":
          return to(s, { phase: { kind: "intro" } });
        case "intro":
          return to(s, { phase: { kind: "humNote", attempts: 0 } }, [
            humTask(humBeat?.seconds ?? 2),
          ]);
        case "nameStored":
          return to(s, { phase: { kind: "actCard", act: 1 } });
        case "clockStopped":
          return to(s, { phase: { kind: "actCard", act: 2 } });
        case "actCard":
          if (p.act === 1) return kitchen(s);
          if (p.act === 2) return enterStep({ ...s, hiveIx: 0 }, 0);
          return to(s, { phase: { kind: "notebook" } });
        case "backDoor":
          return to(s, { phase: { kind: "actCard", act: 3 } });
        case "notebook":
          return lastHive(s);
        case "hiveTold":
        case "hiveLeaves":
          return afterHive(s);
        default:
          return to(s, {});
      }

    case "HUM_RESULT": {
      if (p.kind === "humNote") {
        const failed = !e.verdict.ok;
        // Two failed attempts store the default note. A failed hum is never a strike.
        if (failed && p.attempts + 1 < HUM_ATTEMPTS) {
          return to(
            s,
            { phase: { kind: "humNote", attempts: p.attempts + 1 } },
            [humTask(humBeat?.seconds ?? 2)],
          );
        }
        const midi = failed || s.mode === "tap" ? null : e.midi;
        const note = midi ?? DEFAULT_NOTE_MIDI;
        return to(
          s,
          {
            noteMidi: note,
            phase: { kind: "knockName", attempts: 0 },
            log: [...s.log, { type: "hum", atMs: e.atMs, midi }],
          },
          [
            {
              type: "task",
              task: {
                kind: "name",
                minHits: nameBeat?.minHits ?? 3,
                maxHits: nameBeat?.maxHits ?? 6,
              },
            },
          ],
        );
      }
      const step = currentStep(s);
      if (step?.kind !== "tell") return to(s, {});
      return e.verdict.ok
        ? nextStep(s)
        : enterStep(s, (p as { step: number }).step); // free retry
    }

    case "NAME_RESULT": {
      if (p.kind !== "knockName") return to(s, {});
      const min = nameBeat?.minHits ?? 3;
      const max = nameBeat?.maxHits ?? 6;
      if (e.hits.length < min) {
        return to(
          s,
          { phase: { kind: "knockName", attempts: p.attempts + 1 } },
          [
            {
              type: "task",
              task: { kind: "name", minHits: min, maxHits: max },
            },
          ],
        );
      }
      const hits = e.hits.slice(0, max);
      const t0 = hits[0] as number;
      const pattern = hits.map((h) => h - t0);
      return to(s, {
        name: pattern,
        phase: { kind: "nameStored" },
        log: [
          ...s.log,
          { type: "name", atMs: e.atMs, hits: hits.length, pattern },
        ],
      });
    }

    case "KNOCK_RESULT": {
      const step = currentStep(s);
      if (step?.kind !== "wake") return to(s, {});
      if (e.verdict === "accept") return nextStep(s);
      if (e.verdict === "ambiguous" && s.task.ambiguousUsed < 2) {
        const n = {
          ...s,
          task: { ...s.task, ambiguousUsed: s.task.ambiguousUsed + 1 },
        };
        return { state: n, effects: stepEffects(n, step) };
      }
      return strike(s);
    }

    case "HEAR_AGAIN": {
      const step = currentStep(s);
      // Hive 1 replays the wake knock; hive 2 replays its name cue and restarts the still task.
      const prev =
        p.kind === "hive" ? hiveBeats[s.hiveIx]?.steps[p.step - 1] : undefined;
      const src =
        step?.kind === "wake" ? step : prev?.kind === "nameCue" ? prev : null;
      if (!step || !src || s.task.hearAgainUsed >= src.hearAgain)
        return to(s, {});
      const n = {
        ...s,
        task: { ...s.task, hearAgainUsed: s.task.hearAgainUsed + 1 },
      };
      return {
        state: n,
        effects: [
          ...(src === prev ? stepEffects(n, src) : []),
          ...stepEffects(n, step),
        ],
      };
    }

    case "FINAL_RESULT": {
      if (p.kind !== "lastHive") return to(s, {});
      if (e.verdict.kind === "told") return endWith(s, "told");
      if (e.verdict.kind === "swarm") return endWith(s, "swarm");
      // "Who?": try again, and from now on the silence option is on screen.
      const n: GameState = {
        ...s,
        task: { ...s.task, unclearTries: s.task.unclearTries + 1 },
        countdownShown: true,
      };
      return { state: n, effects: [finalTask(n)] };
    }

    case "SILENCE_RESULT": {
      if (p.kind === "lastHive")
        return e.status === "kept" && s.countdownShown
          ? endWith(s, "unrung")
          : to(s, {});
      if (p.kind === "kitchen") {
        // Practice: a break resets the 8 s with no strike (Req 6.5).
        return e.status === "kept"
          ? to(
              s,
              {
                phase: { kind: "clockStopped", atMs: e.atMs },
                log: [...s.log, { type: "clock-stopped", atMs: e.atMs }],
              },
              [{ type: "cancelTask" }],
            )
          : kitchen(s);
      }
      const step = currentStep(s);
      if (step?.kind !== "still") return to(s, {});
      if (e.status === "kept") return nextStep(s);
      return strike(
        s,
        step.resist ? [{ type: "answered-name", atMs: e.atMs }] : [],
      );
    }
  }
}
