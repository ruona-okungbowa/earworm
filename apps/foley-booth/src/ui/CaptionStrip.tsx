import type { Cue } from "../logic/index.js";

/**
 * Caption text for the live sounds, below the picture. Text only, never an icon alone.
 * Stays in the accessibility tree (Req 5.4, 8.5), unlike the wireframe's aria-hidden.
 */
export function CaptionStrip(p: {
  cues: readonly Cue[];
  /** Layer colour for the bar before each caption. */
  colorOf?: ((layer: string) => string) | undefined;
}) {
  return (
    <p aria-live="polite" data-testid="caption" className="fb-captions">
      {p.cues.slice(-2).map((c) => (
        <span key={`${c.layer}-${c.hitMs}`} className="fb-captions__item">
          <span
            className="fb-captions__bar"
            aria-hidden="true"
            style={{ background: p.colorOf?.(c.layer) ?? "var(--fb-muted)" }}
          />
          {c.caption}
        </span>
      ))}
    </p>
  );
}
