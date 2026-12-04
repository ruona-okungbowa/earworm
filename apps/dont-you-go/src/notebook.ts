import type { Ms, Pattern } from "@earworm/core";
import { NOTEBOOK } from "./story/script.js";

export type SessionEvent =
  | { type: "name"; atMs: Ms; hits: number; pattern: Pattern }
  | { type: "clock-stopped"; atMs: Ms }
  | { type: "hum"; atMs: Ms; midi: number | null }
  | { type: "not-me"; atMs: Ms }
  | { type: "answered-name"; atMs: Ms };

export interface NotebookLine {
  atMs: Ms;
  text: string;
  dots?: Pattern;
  circled?: boolean;
}

const NOTES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

/** Pitch class of a MIDI number, sharps only: 67 -> "G", 66 -> "F#". */
export function noteName(midi: number): string {
  return NOTES[((Math.round(midi) % 12) + 12) % 12]!;
}

const fill = (tpl: string, vars: Record<string, string>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

// shortcut: no line for GDD scare 1 ("Three knocks at the back door"), SessionEvent has no kind for it; add one when the machine logs it.
export function buildNotebook(
  log: readonly SessionEvent[],
  nowMs: Ms,
  opts: { mode: "mic" | "tap"; fmt: (atMs: Ms) => string },
): NotebookLine[] {
  const { mode, fmt } = opts;
  const lines: NotebookLine[] = log.map((e): NotebookLine => {
    const t = fmt(e.atMs);
    switch (e.type) {
      case "name":
        return {
          atMs: e.atMs,
          text: fill(NOTEBOOK.name, { t, n: String(e.hits) }),
          dots: e.pattern,
        };
      case "clock-stopped":
        return { atMs: e.atMs, text: fill(NOTEBOOK.clock1, { t }) };
      case "hum":
        return {
          atMs: e.atMs,
          circled: true,
          text:
            mode === "tap" || e.midi === null
              ? fill(NOTEBOOK.hold, { t })
              : fill(NOTEBOOK.hum, { t, note: noteName(e.midi) }),
        };
      case "not-me":
        return { atMs: e.atMs, text: fill(NOTEBOOK.notMe, { t }) };
      case "answered-name":
        return { atMs: e.atMs, text: fill(NOTEBOOK.hive3Failed, { t }) };
    }
  });
  lines.sort((a, b) => a.atMs - b.atMs);
  lines.push({ atMs: nowMs, text: fill(NOTEBOOK.final, { now: fmt(nowMs) }) });
  return lines;
}
