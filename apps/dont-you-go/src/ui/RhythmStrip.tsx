import type { Pattern } from "@earworm/core";

const W = 480;
const PAD = 24;

/** Gold dots at their real timing. shortcut: one row (yours); the It/You parchment rows come with the hive screens. */
export function RhythmStrip({
  pattern,
  label,
  inline = false,
}: {
  pattern: Pattern;
  label: string;
  /** Flow in the page at 240 wide instead of the stage-centred 480 strip. */
  inline?: boolean;
}) {
  const w = inline ? 240 : W;
  const t0 = pattern[0] ?? 0;
  const span = (pattern[pattern.length - 1] ?? 0) - t0;
  const x = (t: number) =>
    span > 0 ? PAD + ((t - t0) / span) * (w - 2 * PAD) : w / 2;
  return (
    <svg
      role="img"
      aria-label={label}
      width={w}
      height={60}
      style={
        inline
          ? undefined
          : { position: "absolute", left: (1440 - W) / 2, top: 580 }
      }
    >
      {pattern.map((t, i) => (
        <circle
          key={i}
          cx={x(t)}
          cy={30}
          r={11}
          fill="var(--gold)"
          style={{ filter: "drop-shadow(0 0 6px var(--gold))" }}
        />
      ))}
    </svg>
  );
}
