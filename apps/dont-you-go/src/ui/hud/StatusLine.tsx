import type { HiveStatus } from "../../machine.js";

export function StatusLine({
  hives,
  candleMs,
}: {
  hives: readonly HiveStatus[];
  candleMs: number;
}) {
  const n = (k: HiveStatus) => hives.filter((h) => h === k).length;
  const minutes = Math.ceil(Math.max(0, candleMs) / 60_000);
  return (
    <div className="dyg-status" role="status">
      <p>
        Hives: {n("told")} told, {n("left")} left, {n("untold")} untold
      </p>
      <p>Candle: {minutes} minutes</p>
    </div>
  );
}
