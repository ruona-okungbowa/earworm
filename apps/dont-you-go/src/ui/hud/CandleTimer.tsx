import { useInputLevel } from "@earworm/ui";
import type { ActiveSource } from "../../runtime/input.js";

const WAX_MAX = 470;
const CANDLE_MIN = 22;
const reduced = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Wax height = 470 × minutes left / 22 (ui-spec). Minutes are rounded up so "0 minutes" means out. */
export function CandleTimer({
  candleMs,
  input,
}: {
  candleMs: number;
  input: ActiveSource;
}) {
  const level = useInputLevel(input);
  const minutes = Math.ceil(Math.max(0, candleMs) / 60_000);
  const wax = (WAX_MAX * Math.max(0, candleMs)) / 60_000 / CANDLE_MIN;
  // The flame leans on input level; reduced motion freezes it.
  const scale = reduced() ? 1 : 1 + 0.5 * level;
  return (
    <div
      className="dyg-candle"
      role="img"
      aria-label={`Candle: ${minutes} minutes left`}
    >
      <div className="dyg-candle__wax" style={{ height: wax }} />
      <div
        className="dyg-candle__flame"
        style={{
          bottom: 60 + wax,
          transform: `scaleY(${scale})`,
          transformOrigin: "bottom",
        }}
      />
      <div className="dyg-candle__label">{minutes} min</div>
    </div>
  );
}
