import type { EarwormEvent, Ms } from "@earworm/core";

export interface SilenceConfig {
  requiredMs: number;
  askWasItYou: boolean;
}
export type SilenceStatus = "running" | "asking" | "kept" | "broken";
export interface SilenceState {
  status: SilenceStatus;
  elapsedMs: number;
  lastTickMs: Ms | null;
  open: { startMs: Ms; viaTap: boolean } | null;
  askedOnce: boolean;
  notMeAtMs: readonly Ms[];
  brokenAtMs: Ms | null;
  pendingOnsetMs: Ms | null; // mic onset waiting up to 120 ms for its sound-start
  lastSoundStartMs: Ms | null; // lets an onset that follows its sound-start be ignored
}
export type SilenceInput =
  | { type: "tick"; nowMs: Ms; speaking: boolean }
  | { type: "event"; e: EarwormEvent }
  | { type: "answer"; itWasMe: boolean };

const LONG_BREAK_MS = 250;
const ONSET_PAIR_MS = 120;

export function startSilence(nowMs: Ms): SilenceState {
  return {
    status: "running",
    elapsedMs: 0,
    lastTickMs: nowMs,
    open: null,
    askedOnce: false,
    notMeAtMs: [],
    brokenAtMs: null,
    pendingOnsetMs: null,
    lastSoundStartMs: null,
  };
}

// A finished break: long or non-first breaks end the task; the first short one may ask.
function endBreak(
  s: SilenceState,
  startMs: Ms,
  lengthMs: number,
  cfg: SilenceConfig,
): SilenceState {
  const cleared = { ...s, open: null, pendingOnsetMs: null };
  if (lengthMs >= LONG_BREAK_MS || s.askedOnce || !cfg.askWasItYou) {
    return { ...cleared, status: "broken", brokenAtMs: startMs };
  }
  return { ...cleared, status: "asking", askedOnce: true };
}

export function silenceStep(
  s: SilenceState,
  i: SilenceInput,
  cfg: SilenceConfig,
): SilenceState {
  if (s.status === "kept" || s.status === "broken") return s;
  if (i.type === "answer") {
    if (s.status !== "asking") return s;
    const at = s.lastTickMs;
    return i.itWasMe
      ? { ...s, status: "running", elapsedMs: 0 }
      : {
          ...s,
          status: "running",
          notMeAtMs: at === null ? s.notMeAtMs : [...s.notMeAtMs, at],
        };
  }
  if (i.type === "tick") {
    const dt = s.lastTickMs === null ? 0 : Math.max(0, i.nowMs - s.lastTickMs);
    let n: SilenceState = { ...s, lastTickMs: i.nowMs };
    if (n.status !== "running") return n;
    if (n.open && i.nowMs - n.open.startMs >= LONG_BREAK_MS) {
      return { ...n, status: "broken", brokenAtMs: n.open.startMs, open: null };
    }
    if (
      n.pendingOnsetMs !== null &&
      i.nowMs - n.pendingOnsetMs >= ONSET_PAIR_MS
    ) {
      n = endBreak(n, n.pendingOnsetMs, 0, cfg);
      if (n.status !== "running") return n;
    }
    const elapsedMs = i.speaking ? n.elapsedMs : n.elapsedMs + dt;
    return {
      ...n,
      elapsedMs,
      status: elapsedMs >= cfg.requiredMs ? "kept" : n.status,
    };
  }
  if (s.status !== "running") return s; // asking: input is paused
  const { e } = i;
  if (e.type === "sound-start") {
    if (s.open) return s;
    const startMs = s.pendingOnsetMs ?? e.timestamp;
    return {
      ...s,
      open: { startMs, viaTap: false },
      pendingOnsetMs: null,
      lastSoundStartMs: e.timestamp,
    };
  }
  if (e.type === "sound-end") {
    return s.open && !s.open.viaTap
      ? endBreak(s, s.open.startMs, e.duration, cfg)
      : s;
  }
  if (e.type === "onset") {
    if (e.source === "tap")
      return s.open
        ? s
        : { ...s, open: { startMs: e.timestamp, viaTap: true } };
    const paired =
      s.open ||
      s.pendingOnsetMs !== null ||
      (s.lastSoundStartMs !== null &&
        e.timestamp - s.lastSoundStartMs <= ONSET_PAIR_MS);
    return paired ? s : { ...s, pendingOnsetMs: e.timestamp };
  }
  if (e.type === "release" && s.open?.viaTap) {
    return endBreak(s, s.open.startMs, e.timestamp - s.open.startMs, cfg);
  }
  return s;
}
