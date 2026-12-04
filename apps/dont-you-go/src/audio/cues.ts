// Pure cue plans (Requirements 4.3, 8.2, 9.1, 10.1, 10.3, 13.3, 17.2, 19.1). No clock reads.
import { intervalsToPattern } from "@earworm/core";
import type { Pattern } from "@earworm/core";
import { DEFAULT_NOTE_MIDI, WAKE_PATTERNS } from "../progression.js";
import type { KnockPatternId } from "../progression.js";
import type { RunPlan } from "../plan.js";
import { CAPTIONS } from "../story/script.js";
import type { CueClass } from "./gain.js";

export type CueId =
  | "kitchen-tick"
  | "hive-wake"
  | "hive-answer"
  | "hive-name"
  | "hive-hum"
  | "creak"
  | "chime";

export interface CueArgs {
  /** Which wake knock to play. Defaults to `even3`. */
  pattern?: KnockPatternId;
  /** Pan override. Defaults to the seeded pan from the plan (clock, hive 1) or 0. */
  pan?: -1 | 0 | 1;
  /** The player's Name_Pattern, for `hive-name`. */
  name?: Pattern;
  /** Stored note, for `hive-hum`. Defaults to the default note. */
  noteMidi?: number;
}

export interface ScheduledSound {
  offsetMs: number;
  voice: string;
  durationMs?: number;
  frequency?: number;
  gain: number;
  cls: CueClass;
  caption: string;
  pan: -1 | 0 | 1;
}

export interface CuePlan {
  sounds: ScheduledSound[];
  /** True when the cue can sound while a Listener is open: <= 400 ms each, starts >= 600 ms apart. */
  overlapsListening: boolean;
}

type Pan = -1 | 0 | 1;

const KNOCK_MS = 120;
const KNOCK_GAIN = 0.3;
const ANSWER_MS = 300;
const ANSWER_OFFSETS = [0, 900, 1800];
const TICK_OFFSETS = [0, 1000, 2000];
const TICK_GAIN = 0.25;
const CREAK_MS = 300;
const HUM_FIRST_MS = 1500; // plays before the Listener opens, so exempt from 400 ms
const SIDE = { [-1]: "L", 0: "C", 1: "R" } as const;

const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

const one = (s: Omit<ScheduledSound, "offsetMs" | "cls">): ScheduledSound => ({
  offsetMs: 0,
  cls: "normal",
  ...s,
});

export function planCue(id: CueId, args: CueArgs, plan: RunPlan): CuePlan {
  switch (id) {
    case "kitchen-tick": {
      const pan: Pan = args.pan ?? plan.clockPan;
      const caption =
        pan < 0
          ? CAPTIONS.clockTickLeft
          : pan > 0
            ? CAPTIONS.clockTickRight
            : CAPTIONS.clockTickCentre;
      return {
        sounds: TICK_OFFSETS.map((offsetMs) => ({
          ...one({ voice: `tick-${SIDE[pan]}`, gain: TICK_GAIN, caption, pan }),
          offsetMs,
        })),
        overlapsListening: true,
      };
    }
    case "hive-answer": {
      const pan: Pan = args.pan ?? plan.hive1Pan;
      return {
        sounds: ANSWER_OFFSETS.map((offsetMs) => ({
          ...one({
            voice: "hive",
            durationMs: ANSWER_MS,
            frequency: 110,
            gain: 0.2,
            caption: CAPTIONS.hiveAnswer,
            pan,
          }),
          offsetMs,
        })),
        overlapsListening: true,
      };
    }
    case "hive-name": {
      // The stored name replayed on the keyknock voice, before the Listener opens.
      const t0 = args.name?.[0] ?? 0;
      return {
        sounds: (args.name ?? []).map((t) => ({
          ...one({
            voice: "keyknock",
            durationMs: KNOCK_MS,
            gain: KNOCK_GAIN,
            caption: CAPTIONS.hiveKnocksName,
            pan: 0,
          }),
          offsetMs: t - t0,
        })),
        overlapsListening: false,
      };
    }
    case "hive-hum":
      return {
        sounds: [
          one({
            voice: "hive",
            durationMs: HUM_FIRST_MS,
            frequency: midiHz(args.noteMidi ?? DEFAULT_NOTE_MIDI),
            gain: 0.2,
            caption: CAPTIONS.hiveHumsNote,
            pan: args.pan ?? plan.hive1Pan,
          }),
        ],
        overlapsListening: false,
      };
    case "creak": {
      const pan: Pan = args.pan ?? 0;
      return {
        sounds: [
          one({
            voice: `creak-${SIDE[pan]}`,
            durationMs: CREAK_MS,
            gain: 0.25,
            caption: CAPTIONS.creak,
            pan,
          }),
        ],
        overlapsListening: true,
      };
    }
    case "chime":
      // Built-in bell (900 ms). Plays on the mic check screen only, with no Listener open.
      return {
        sounds: [
          one({ voice: "bell", gain: 0.25, caption: CAPTIONS.chime, pan: 0 }),
        ],
        overlapsListening: false,
      };
    case "hive-wake": {
      const hits = intervalsToPattern(WAKE_PATTERNS[args.pattern ?? "even3"]);
      const caption = CAPTIONS.hiveWake.replace(
        "{pattern}",
        hits.map(() => "●").join(" "),
      );
      const pan: Pan = args.pan ?? plan.hive1Pan;
      return {
        sounds: hits.map((offsetMs) => ({
          ...one({
            voice: "knock",
            durationMs: KNOCK_MS,
            gain: KNOCK_GAIN,
            caption,
            pan,
          }),
          offsetMs,
        })),
        overlapsListening: true,
      };
    }
  }
}
