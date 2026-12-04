import { segment } from "@earworm/core";
import type {
  Mark,
  Ms,
  OnsetEvent,
  PitchEvent,
  ReleaseEvent,
} from "@earworm/core";

/** One shared config for every hum and hold (Requirement 11.9). */
const HUM_CONFIG = { steadiness: 80, maxGap: 60, minDuration: 300 } as const;

const MIN_VOICED_RATIO = 0.8;
const MAX_FOLDED_CENTS = 300;

export interface HumInput {
  voicedMs: number;
  midi: number | null; // null in tap mode
}
export type HumVerdict =
  | { ok: true }
  | { ok: false; reason: "too-short" | "off-note" };

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

const sumMs = (marks: Mark[]): number =>
  marks.reduce((t, m) => t + m.duration, 0);

export function summarisePitch(
  events: PitchEvent[],
  frameIntervalMs: number,
  gatedSpans?: Array<[Ms, Ms]>,
): HumInput {
  const r = segment(
    gatedSpans
      ? { kind: "pitch", events, gatedSpans }
      : { kind: "pitch", events },
    { ...HUM_CONFIG, frameInterval: frameIntervalMs },
  );
  if (!r.ok) return { voicedMs: 0, midi: null };
  const marks = r.value;
  const inMarks = events.filter((e) =>
    marks.some((m) => e.timestamp >= m.start && e.timestamp <= m.start + m.duration),
  );
  return {
    voicedMs: sumMs(marks),
    midi: inMarks.length ? median(inMarks.map((e) => e.midi)) : null,
  };
}

export function summariseHold(
  events: Array<OnsetEvent | ReleaseEvent>,
): HumInput {
  const r = segment({ kind: "tap", events }, HUM_CONFIG);
  return { voicedMs: r.ok ? sumMs(r.value) : 0, midi: null };
}

/** Distance in cents between two notes, folded to the nearest octave. */
export function foldedCents(midi: number, noteMidi: number): number {
  const d = (midi - noteMidi) * 100;
  return Math.abs(d - 1200 * Math.round(d / 1200));
}

export function judgeHum(
  input: HumInput,
  target: { seconds: number; noteMidi: number },
): HumVerdict {
  if (input.voicedMs < MIN_VOICED_RATIO * target.seconds * 1000)
    return { ok: false, reason: "too-short" };
  if (
    input.midi !== null &&
    foldedCents(input.midi, target.noteMidi) > MAX_FOLDED_CENTS
  )
    return { ok: false, reason: "off-note" };
  return { ok: true };
}
