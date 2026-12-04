const R = 154;
const C = 2 * Math.PI * R;

/** 320 px ring; the arc fills as the hum is held. Prologue only. */
export function HumRing({ done, total }: { done: number; total: number }) {
  const frac = Math.min(1, Math.max(0, done / total));
  return (
    <div
      className="dyg-humring"
      role="progressbar"
      aria-label="Hum"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.floor(done)}
    >
      <svg width="320" height="320" viewBox="0 0 320 320" aria-hidden="true">
        <circle cx="160" cy="160" r={R} className="dyg-humring__track" />
        <circle
          cx="160"
          cy="160"
          r={R}
          className="dyg-humring__arc"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          transform="rotate(-90 160 160)"
        />
      </svg>
      <span className="dyg-humring__secs">{Math.floor(done)}</span>
    </div>
  );
}
