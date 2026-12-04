import { useEffect, useRef, type Ref } from "react";
import {
  needsResync,
  sceneFrame,
  type Cue,
  type PictureSource,
} from "../logic/index.js";
import { useReducedMotion } from "./reduced-motion.js";

/** The silent scene, drawn from the clip time. It is also the tap pointerTarget. */
export function Stage(p: {
  clipNowMs: number;
  svgRef: Ref<SVGSVGElement>;
  cues?: readonly Cue[];
  picture?: PictureSource;
  /** True during a pass or replay. */
  running?: boolean;
}) {
  const reduced = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const video = p.picture?.kind === "video" ? p.picture : null;
  // The clip time on the Audio_Clock leads; the video is corrected only past 40 ms of drift.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    if (p.running && p.clipNowMs >= 0) {
      if (needsResync(v.currentTime * 1000, p.clipNowMs))
        v.currentTime = p.clipNowMs / 1000;
      if (v.paused) void v.play().catch(() => undefined);
    } else {
      v.pause();
      if (v.currentTime !== 0) v.currentTime = 0;
    }
  }, [p.clipNowMs, p.running, video]);
  const f = sceneFrame(p.clipNowMs);
  // Foreground at the start, far and small at the door (Booth, Recording, Replay artboards).
  const fx = f.figureX;
  const figTransform = `translate(${780 + 20 * fx} ${900 - 272 * fx}) scale(${1 - 0.58 * fx})`;
  const legSwing = f.stride * 14;
  const open = f.doorAngleDeg > 0;
  return (
    <div className="fb-stage">
      {video && (
        <video
          ref={videoRef}
          src={video.objectUrl}
          muted
          playsInline
          preload="auto"
          aria-label="Imported video"
          className="fb-stage__video"
        />
      )}
      <svg
        ref={p.svgRef}
        viewBox="0 0 1600 900"
        role="img"
        aria-label="Silent scene: a figure walks to a door. Tap here or press Space during a pass."
        className="fb-stage__svg"
        style={{ background: video ? "transparent" : "#0b0c0e" }}
      >
        {!video && (
          <>
            <rect width="1600" height="900" fill="#0B0C0E" />
            <polygon points="0,0 1600,0 1100,300 500,300" fill="#121316" />
            <polygon points="0,900 1600,900 1100,620 500,620" fill="#1A1A1B" />
            <polygon points="0,0 500,300 500,620 0,900" fill="#16161A" />
            <polygon
              points="1600,0 1100,300 1100,620 1600,900"
              fill="#111215"
            />
            <rect x="500" y="300" width="600" height="320" fill="#0D0E10" />
            {open ? (
              <>
                <rect
                  x="720"
                  y="380"
                  width="160"
                  height="240"
                  fill="#050506"
                  stroke="#2A2724"
                  strokeWidth="4"
                />
                <polygon
                  points="720,380 762,396 762,606 720,620"
                  fill="#24211E"
                />
              </>
            ) : (
              <rect
                x="720"
                y="380"
                width="160"
                height="240"
                fill="#24211E"
                stroke="#2A2724"
                strokeWidth="4"
              />
            )}
            <rect x="228" y="500" width="24" height="60" fill="#D8D1C2" />
            {!f.candleOut && (
              <>
                <circle
                  cx="240"
                  cy="470"
                  r="150"
                  fill="#E9A23B"
                  opacity={0.07 * f.candle}
                />
                <ellipse
                  cx="240"
                  cy="486"
                  rx="9"
                  ry="18"
                  fill="#E9A23B"
                  opacity={f.candle}
                />
              </>
            )}
            {f.figureVisible && (
              <g transform={figTransform} fill="#3A3631">
                <circle cx="0" cy="-300" r="34" />
                <rect x="-46" y="-262" width="92" height="170" rx="30" />
                <rect
                  x={-38 - legSwing}
                  y="-100"
                  width="30"
                  height="100"
                  rx="12"
                />
                <rect
                  x={8 + legSwing}
                  y="-100"
                  width="30"
                  height="100"
                  rx="12"
                />
              </g>
            )}
          </>
        )}
        {/* Pulse: a dashed ring (shape) that shrinks and fades; static when motion is reduced. */}
        {(p.cues ?? []).map((c, i) => (
          <circle
            key={`${c.layer}-${c.hitMs}`}
            data-pulse={c.layer}
            cx={80 + i * 90}
            cy="70"
            r={reduced ? 32 : 18 + 28 * c.pulse}
            fill="none"
            stroke="#fff"
            strokeWidth="6"
            strokeDasharray="10 8"
            opacity={reduced ? 1 : Math.max(c.pulse, 0.3)}
          />
        ))}
      </svg>
    </div>
  );
}
