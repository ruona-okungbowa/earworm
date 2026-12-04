import type { MonitorMode } from "../logic/index.js";
import type { BoothPhase, InputMode } from "../runtime/index.js";

export interface StatusBarProps {
  phase: BoothPhase;
  inputMode: InputMode;
  /** Name of the armed layer, for the pass hints. */
  layerName: string;
  /** Monitor mode of the running replay. */
  monitor: MonitorMode;
  /** Live line: the count-in step, "Recording: tap now" or the input notice. */
  message: string | null;
}

const MONITOR_LABEL: Record<MonitorMode, string> = {
  silent: "Silent",
  taps: "Taps",
  finished: "Finished",
};

export function keyboardHint(
  phase: BoothPhase,
  inputMode: InputMode,
  layerName = "layer",
  monitor: MonitorMode = "finished",
): string {
  const hit = inputMode === "tap" ? "Space = hit" : "hit your sound";
  switch (phase) {
    case "setup":
      return "Choose how to tap the beat.";
    case "countIn":
      return `Pre-roll · ${hit} · Esc cancels, previous take kept`;
    case "pass":
      return `Recording ${layerName} · ${inputMode === "tap" ? "Space or click the picture = hit" : "hit your sound"} · Esc cancels, previous take kept`;
    case "replay":
      return `Playing · Monitor: ${MONITOR_LABEL[monitor]} · Esc stops`;
    case "exporting":
      return "Esc to cancel the export";
    case "idle":
      return "Space = play · R = record armed layer · 1–8 = arm layer · Esc = stop";
  }
}

export function StatusBar(p: StatusBarProps) {
  return (
    <footer aria-label="Status bar">
      <span>{keyboardHint(p.phase, p.inputMode, p.layerName, p.monitor)}</span>
      {p.message && <span role="status">{p.message}</span>}
      <span style={{ marginLeft: "auto" }}>
        On-device · no audio recorded or sent
      </span>
    </footer>
  );
}
