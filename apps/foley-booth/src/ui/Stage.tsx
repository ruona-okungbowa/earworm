import type { Ref } from "react";
import { sceneFrame, type Cue } from "../logic/index.js";
import { useReducedMotion } from "./reduced-motion.js";

/** The silent scene, drawn from the clip time. It is also the tap pointerTarget. */
export function Stage(p: {
  clipNowMs: number;
  svgRef: Ref<SVGSVGElement>;
  cues?: readonly Cue[];
}) {
  const reduced = useReducedMotion();
  const f = sceneFrame(p.clipNowMs);
  const figX = 40 + f.figureX * 220;
  const legSwing = f.stride * 8;
  return (
    <svg
      ref={p.svgRef}
      viewBox="0 0 400 200"
      role="img"
      aria-label="Silent scene: a figure walks to a door. Tap here or press Space during a pass."
      style={{
        width: "100%",
        maxWidth: 640,
        background: "#111",
        touchAction: "none",
      }}
    >
      <rect x="0" y="170" width="400" height="30" fill="#222" />
      <g transform={`translate(330 170) rotate(${-f.doorAngleDeg})`}>
        <rect x="-40" y="-120" width="40" height="120" fill="#6b4a2b" />
      </g>
      {f.figureVisible && (
        <g transform={`translate(${figX} 170)`} stroke="#ddd" strokeWidth="4">
          <line x1="0" y1="-70" x2="0" y2="-30" />
          <line x1="0" y1="-30" x2={-legSwing} y2="0" />
          <line x1="0" y1="-30" x2={legSwing} y2="0" />
          <circle cx="0" cy="-80" r="10" fill="#ddd" />
        </g>
      )}
      {!f.candleOut && (
        <ellipse
          cx="40"
          cy="60"
          rx="6"
          ry="10"
          fill="#ffb347"
          opacity={f.candle}
        />
      )}
      {/* Pulse: a dashed ring (shape) that shrinks and fades; static when motion is reduced. */}
      {(p.cues ?? []).map((c, i) => (
        <circle
          key={`${c.layer}-${c.hitMs}`}
          data-pulse={c.layer}
          cx={60 + i * 40}
          cy="25"
          r={reduced ? 14 : 8 + 12 * c.pulse}
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          strokeDasharray="4 3"
          opacity={reduced ? 1 : Math.max(c.pulse, 0.3)}
        />
      ))}
    </svg>
  );
}
