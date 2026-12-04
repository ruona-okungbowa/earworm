const TICKS = 33; // 32 intervals; every fourth tick is major and labelled

/** `m:ss` from a picture time, as the ruler labels read. */
export const rulerLabel = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** 33 tick marks with a label at each major tick. Decorative: the timecode readout carries the same information. */
export function Ruler(p: { durationMs: number; compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-ruler
      style={{
        position: "relative",
        flex: 1,
        height: "100%",
        fontSize: 10,
        color: "var(--fb-muted)",
        fontFamily: "ui-monospace, Menlo, Consolas, monospace",
      }}
    >
      {Array.from({ length: TICKS }, (_, i) => {
        // Compact (phone): only the labels at the start, middle and end, no tick marks.
        if (p.compact && i % 16 !== 0) return null;
        const major = i % 4 === 0;
        const last = i === TICKS - 1;
        const edge = last
          ? { right: 0 }
          : { left: `${(i / (TICKS - 1)) * 100}%` };
        return (
          <span key={i}>
            {!p.compact && (
              <span
                style={{
                  position: "absolute",
                  bottom: 0,
                  width: 1,
                  height: major ? 8 : 4,
                  background: "var(--fb-line-strong)",
                  ...edge,
                }}
              />
            )}
            {major && (
              <span
                style={{
                  position: "absolute",
                  top: 3,
                  ...(last
                    ? { right: 4 }
                    : { left: `calc(${(i / (TICKS - 1)) * 100}% + 4px)` }),
                }}
              >
                {rulerLabel((p.durationMs * i) / (TICKS - 1))}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
