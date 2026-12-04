import type {
  EarwormEvent,
  EventSource,
  Ms,
  PitchEvent,
  Unsubscribe,
} from "@earworm/core";

export interface TapHouseGate extends EventSource {
  /** Called with the span `play()` reports: [cue start, endMs + gate tail]. */
  addSpan(startMs: Ms, untilMs: Ms): void;
}

/** The kit's gate.wrap(tap) passes everything, so tap onset and release inside a speaking span are dropped here. */
export function tapHouseGate(tap: EventSource): TapHouseGate {
  const spans: Array<[Ms, Ms]> = [];
  return {
    addSpan: (startMs, untilMs) => {
      spans.push([startMs, untilMs]);
    },
    subscribe: (listener) =>
      tap.subscribe((e: EarwormEvent) => {
        if (
          (e.type === "onset" || e.type === "release") &&
          spans.some(([s, u]) => e.timestamp >= s && e.timestamp <= u)
        ) {
          return;
        }
        listener(e);
      }),
  };
}

export type InputMode = "mic" | "tap";

export interface ActiveSource extends EventSource {
  readonly mode: InputMode;
  setMode(mode: InputMode): void;
}

/** One stable EventSource for the Listener and silence tasks; setMode re-points existing subscribers. */
export function createActiveSource(
  sources: Record<InputMode, EventSource>,
  initial: InputMode = "mic",
): ActiveSource {
  let mode = initial;
  const subs = new Map<(e: EarwormEvent) => void, Unsubscribe>();
  const attach = (l: (e: EarwormEvent) => void) => sources[mode].subscribe(l);
  return {
    get mode() {
      return mode;
    },
    setMode(next) {
      if (next === mode) return;
      mode = next;
      for (const [l, off] of subs) {
        off();
        subs.set(l, attach(l));
      }
    },
    subscribe(l) {
      subs.set(l, attach(l));
      return () => {
        subs.get(l)?.();
        subs.delete(l);
      };
    },
  };
}

/** Collects PitchEvents from a source while a hum task is open (mic mode). */
export function collectPitch(source: EventSource): {
  events: PitchEvent[];
  stop: Unsubscribe;
} {
  const events: PitchEvent[] = [];
  const stop = source.subscribe((e) => {
    if (e.type === "pitch") events.push(e);
  });
  return { events, stop };
}
