import { useInputLevel } from "@earworm/ui";
import type { ActiveSource } from "../../runtime/input.js";

const BARS = 12;

/** Level only, never a waveform. */
export function MicMeter({ input }: { input: ActiveSource }) {
  const lit = Math.round(useInputLevel(input) * BARS);
  return (
    <div className="dyg-micmeter" role="meter" aria-label="Mic input" aria-valuemin={0} aria-valuemax={BARS} aria-valuenow={lit}>
      <svg width="20" height="26" viewBox="0 0 20 26" aria-hidden="true">
        <rect x="6" y="1" width="8" height="15" rx="4" />
        <path d="M2 12 a8 8 0 0 0 16 0 M10 20 V25" />
      </svg>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className={i < lit ? "dyg-micmeter__bar dyg-micmeter__bar--lit" : "dyg-micmeter__bar"} />
      ))}
      <span className="dyg-micmeter__label">MIC INPUT</span>
    </div>
  );
}
