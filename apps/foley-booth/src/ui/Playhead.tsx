/** Line with a 10px triangle on top. The caller passes clip time read from `engine.now()`; red while recording, blue otherwise. */
export function Playhead(p: {
  playheadMs: number;
  durationMs: number;
  recording?: boolean;
}) {
  // Clamped to the last millisecond so the line stays inside the lane.
  const ms = Math.min(Math.max(p.playheadMs, 0), p.durationMs - 1);
  const color = p.recording ? "var(--fb-record)" : "var(--fb-primary)";
  return (
    <span
      aria-hidden="true"
      data-playhead
      style={{
        position: "absolute",
        left: `${(ms / p.durationMs) * 100}%`,
        top: 0,
        bottom: 0,
        width: 1,
        background: color,
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 0,
          left: -4.5,
          borderLeft: "5px solid transparent",
          borderRight: "5px solid transparent",
          borderTop: `7px solid ${color}`,
        }}
      />
    </span>
  );
}
