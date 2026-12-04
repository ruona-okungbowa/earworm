import type { HiveStatus } from "../../machine.js";
import { STRIKES_PER_HIVE } from "../../progression.js";

export type HiveView = HiveStatus | "current" | "notYet";
const WORD: Record<HiveView, string> = {
  untold: "untold",
  told: "told",
  left: "left",
  current: "current",
  notYet: "not yet",
};

/** Three marks; each used strike gets a gold slash. */
export function Tally({ hive, strikes }: { hive: number; strikes: number }) {
  return (
    <div
      className="dyg-tally"
      role="img"
      aria-label={`Hive ${hive + 1}: ${strikes} of ${STRIKES_PER_HIVE} strikes`}
    >
      {Array.from({ length: STRIKES_PER_HIVE }, (_, i) => (
        <span key={i} className={i < strikes ? "dyg-tally__mark dyg-tally__mark--used" : "dyg-tally__mark"} />
      ))}
    </div>
  );
}

/** `current` is the hive being played (null in Act I: every hive shows "not yet"). */
export function HiveRow({
  hives,
  current,
  strikes,
}: {
  hives: readonly HiveStatus[];
  current: number | null;
  strikes: readonly number[];
}) {
  return (
    <div className="dyg-hiverow">
      {hives.map((h, i) => {
        const view: HiveView =
          current === null ? "notYet" : i === current && h === "untold" ? "current" : h;
        return (
          <div key={i} className="dyg-hiverow__item">
            <svg
              className={`dyg-skep dyg-skep--${view}`}
              role="img"
              aria-label={`Hive ${i + 1}: ${WORD[view]}`}
              width="48"
              height="48"
              viewBox="0 0 48 48"
            >
              <path d="M8 42 C8 18 16 6 24 6 C32 6 40 18 40 42 Z M12 30 H36 M10 38 H38 M24 42 V36" />
            </svg>
            {i === current && <Tally hive={i} strikes={strikes[i] ?? 0} />}
          </div>
        );
      })}
    </div>
  );
}
