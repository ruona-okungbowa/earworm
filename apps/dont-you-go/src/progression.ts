// The only file holding beat data (GDD §5.2a, §5.9). Pure: no clock reads.

export const CANDLE_START_MS = 22 * 60_000;
export const STRIKE_COST_MS = 45_000;
export const CLEAN_HIVE_BONUS_MS = 30_000;
export const STRIKES_PER_HIVE = 3;
export const MAX_TICK_DELTA_MS = 250; // a long stall never drains the candle

// A3. The judge folds octaves, so one value covers A2 and A3 (GDD §5.3).
export const DEFAULT_NOTE_MIDI = 57;

export const THRESHOLDS = {
  knockAccept: 0.6,
  knockAmbiguous: 0.4,
  maxCountError: 1,
  ambiguousReplays: 2,
  humVoicedFraction: 0.8,
  humMaxCents: 300,
  finalMin: 0.55,
  finalMargin: 0.1,
  wasItYouBelowMs: 250,
  listener: {
    debounceMs: 120,
    quietCloseMs: 2000,
    idleCloseMs: 10_000,
    extraHits: 2,
  },
  onsetThresholdDb: 10,
  onsetThresholdNoisyDb: 14,
  noisyFloorDb: -40,
  gateTailMs: 250,
} as const;

export type KnockPatternId = "even3" | "five";
/** Intervals between hits in ms; `intervalsToPattern()` makes the Pattern. */
export const WAKE_PATTERNS: Record<KnockPatternId, readonly number[]> = {
  even3: [600, 600],
  // Gaps are measured start to start and must be >= 600 ms (Req 13.3, user decision), so five is stretched.
  five: [900, 600, 600, 900],
};

export interface Distractor {
  atStillMs: number;
  voice: "creak";
  pan: -1 | 0 | 1;
}

export type StepSpec =
  | { kind: "nameCue"; hearAgain: number }
  | { kind: "humCue" }
  | { kind: "wake"; pattern: KnockPatternId; hearAgain: number }
  | { kind: "tell"; seconds: number }
  | {
      kind: "still";
      seconds: number;
      answers: boolean;
      resist: boolean;
      askWasItYou: boolean;
      distractors: readonly Distractor[];
    };

export type HiveId = "hive1" | "hive2" | "hive3";

export type BeatSpec =
  | { id: "prologue-hum"; kind: "hum"; seconds: 2; strikesLive: false }
  | {
      id: "prologue-name";
      kind: "name";
      minHits: 3;
      maxHits: 6;
      strikesLive: false;
    }
  | {
      id: "kitchen";
      kind: "clock";
      seconds: 8;
      strikesLive: false;
      distractors: readonly Distractor[];
    }
  | { id: HiveId; kind: "hive"; steps: readonly StepSpec[]; strikesLive: true }
  | { id: "notebook"; kind: "notebook" }
  | {
      id: "last-hive";
      kind: "last";
      silenceSeconds: 20;
      silenceCutoffCandleMs: 120_000;
    };

export const BEATS: readonly BeatSpec[] = [
  { id: "prologue-hum", kind: "hum", seconds: 2, strikesLive: false },
  {
    id: "prologue-name",
    kind: "name",
    minHits: 3,
    maxHits: 6,
    strikesLive: false,
  },
  {
    id: "kitchen",
    kind: "clock",
    seconds: 8,
    strikesLive: false,
    distractors: [],
  },
  {
    id: "hive1",
    kind: "hive",
    strikesLive: true,
    steps: [
      { kind: "wake", pattern: "even3", hearAgain: 2 },
      { kind: "tell", seconds: 2 },
      {
        kind: "still",
        seconds: 6,
        answers: true,
        resist: false,
        askWasItYou: true,
        distractors: [],
      },
    ],
  },
  {
    id: "hive2",
    kind: "hive",
    strikesLive: true,
    steps: [
      { kind: "nameCue", hearAgain: 1 },
      {
        kind: "still",
        seconds: 6,
        answers: false,
        resist: true,
        askWasItYou: false,
        distractors: [],
      },
      { kind: "tell", seconds: 3 },
    ],
  },
  {
    id: "hive3",
    kind: "hive",
    strikesLive: true,
    steps: [
      { kind: "humCue" },
      { kind: "wake", pattern: "five", hearAgain: 0 },
      { kind: "tell", seconds: 4 },
      {
        kind: "still",
        seconds: 10,
        answers: true,
        resist: false,
        askWasItYou: true,
        // Two creaks, the second one closer (GDD §5.2a, hive 4 row).
        distractors: [
          { atStillMs: 3000, voice: "creak", pan: -1 },
          { atStillMs: 7000, voice: "creak", pan: 1 },
        ],
      },
    ],
  },
  { id: "notebook", kind: "notebook" },
  {
    id: "last-hive",
    kind: "last",
    silenceSeconds: 20,
    silenceCutoffCandleMs: 120_000,
  },
];

export const HIVE_COUNT: number = BEATS.filter((b) => b.kind === "hive").length;
