import type { Pulse } from "../../runtime/director.js";

export const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Hollow ring for house sounds, filled gold dot for the player's (Req 19.3). Reduced motion: opacity step, no scaling (Req 19.12). */
export function Pulses({ pulses }: { pulses: readonly Pulse[] }) {
  const still = reducedMotion();
  return (
    <div className="dyg-pulses" aria-hidden="true" data-reduced={still}>
      {pulses.map((p) =>
        p.kind === "house" ? (
          <span
            key={p.id}
            className="dyg-pulse dyg-pulse--ring"
            style={{ left: 720 + p.pan * 420 }}
          />
        ) : (
          <span key={p.id} className="dyg-pulse dyg-pulse--dot" />
        ),
      )}
    </div>
  );
}
