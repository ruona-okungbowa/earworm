import type { EarwormEvent, EventSource, Ms, Pattern, Unsubscribe } from "@earworm/core";
import { THRESHOLDS } from "./progression.js";

export interface ListenConfig {
  openAtMs: Ms; // cue end + gate tail, from play()
  targetHits: number;
  debounceMs?: number;
  quietCloseMs?: number;
  idleCloseMs?: number;
  extraHits?: number;
}
export type ListenClose = "quiet" | "idle" | "max";
export interface ListenState {
  hits: readonly Ms[];
  closedBy: ListenClose | null;
}
export type ListenInput = { type: "event"; e: EarwormEvent } | { type: "tick"; nowMs: Ms };

export interface Ticker {
  subscribe(fn: (nowMs: Ms) => void): Unsubscribe;
}

export function openListen(): ListenState {
  return { hits: [], closedBy: null };
}

export function listenStep(s: ListenState, i: ListenInput, cfg: ListenConfig): ListenState {
  if (s.closedBy) return s;
  const d = THRESHOLDS.listener;
  const last = s.hits[s.hits.length - 1];
  if (i.type === "event") {
    const t = i.e.timestamp;
    if (i.e.type !== "onset" || t < cfg.openAtMs) return s;
    if (last !== undefined && t - last < (cfg.debounceMs ?? d.debounceMs)) return s;
    const hits = [...s.hits, t];
    const max = cfg.targetHits + (cfg.extraHits ?? d.extraHits);
    return { hits, closedBy: hits.length >= max ? "max" : null };
  }
  if (last !== undefined) {
    return i.nowMs - last >= (cfg.quietCloseMs ?? d.quietCloseMs) ? { ...s, closedBy: "quiet" } : s;
  }
  return i.nowMs - cfg.openAtMs >= (cfg.idleCloseMs ?? d.idleCloseMs) ? { ...s, closedBy: "idle" } : s;
}

/** `done` stays pending after `cancel()`: the caller dropped the task and nothing awaits it. */
export function listen(
  source: EventSource,
  ticker: Ticker,
  cfg: ListenConfig,
): { done: Promise<{ hits: Pattern; closedBy: ListenClose }>; cancel(): void } {
  let state = openListen();
  let off: Unsubscribe[] = [];
  let ended = false;
  let resolve!: (r: { hits: Pattern; closedBy: ListenClose }) => void;
  const done = new Promise<{ hits: Pattern; closedBy: ListenClose }>((r) => (resolve = r));

  const cancel = (): void => {
    ended = true;
    off.forEach((f) => f());
    off = [];
  };
  const feed = (i: ListenInput): void => {
    if (ended) return;
    state = listenStep(state, i, cfg);
    if (state.closedBy) {
      cancel();
      resolve({ hits: state.hits, closedBy: state.closedBy });
    }
  };

  // Sources may emit synchronously on subscribe, so check `ended` before each step.
  off.push(source.subscribe((e) => feed({ type: "event", e })));
  if (!ended) off.push(ticker.subscribe((nowMs) => feed({ type: "tick", nowMs })));
  // A synchronous close during the ticker subscribe ran cancel() before its unsubscribe was stored.
  if (ended) cancel();
  return { done, cancel };
}
