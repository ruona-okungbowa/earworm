import type { Cue, Layer } from "../logic/index.js";
import { VOICE_RECIPES } from "../story/voices.js";
import { useReducedMotion } from "./reduced-motion.js";

const TAIL_VOICES = new Set(["creak", "rustle-coat", "hiss-candle"]);
const FLASH_MS = 300;

const tailMs = (voice: string) =>
  VOICE_RECIPES.find((r) => r.name === voice)?.durationMs ?? 0;

/** One row of ticks and Pulses. Ticks of every layer show during a pass; only the armed layer records. */
export function Lane(p: {
  layer: Layer;
  durationMs: number;
  color: string;
  cues?: readonly Cue[] | undefined;
  /** Row position, for the alternating background. */
  index?: number;
  armed?: boolean;
  /** Count-in or pass, and this is not the armed layer. */
  dim?: boolean;
  /** Clip time when ticks within 300 ms behind it turn white; null or absent for no flash. */
  flashAtMs?: number | null;
  /** Phone layout: a 36px row with 22px ticks. */
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const ROW_H = p.compact ? 36 : 44;
  const tickH = p.compact ? 22 : 26;
  const tickTop = (ROW_H - tickH) / 2;
  const pct = (ms: number) =>
    `${(Math.min(Math.max(ms, 0), p.durationMs) / p.durationMs) * 100}%`;
  const bg = p.armed
    ? "#1b1d20"
    : (p.index ?? 0) % 2 === 0
      ? "#17181a"
      : "#151617";
  const slam = p.layer.voice === "slam";
  const tail = TAIL_VOICES.has(p.layer.voice) ? tailMs(p.layer.voice) : 0;
  return (
    <div
      role="img"
      aria-label={`${p.layer.name}: ${p.layer.hits.length} hits`}
      style={{
        position: "relative",
        flex: 1,
        height: ROW_H,
        background: bg,
        opacity: p.dim ? 0.45 : 1,
      }}
    >
      {p.layer.hits.map((ms, i) => {
        const flash =
          p.flashAtMs != null &&
          p.flashAtMs >= ms &&
          p.flashAtMs - ms < FLASH_MS;
        const color = flash ? "#fff" : p.color;
        return (
          <span key={i}>
            {tail > 0 && (
              <span
                style={{
                  position: "absolute",
                  left: pct(ms),
                  top: ROW_H / 2 - 2,
                  height: 4,
                  width: `${(tail / p.durationMs) * 100}%`,
                  background: color,
                  opacity: 0.35,
                }}
              />
            )}
            <span
              style={{
                position: "absolute",
                left: pct(ms),
                top: tickTop,
                width: slam ? 4 : 2,
                height: tickH,
                background: color,
              }}
            />
            {slam && (
              <span
                style={{
                  position: "absolute",
                  left: pct(ms),
                  top: tickTop,
                  width: 10,
                  height: 3,
                  background: color,
                }}
              />
            )}
          </span>
        );
      })}
      {(p.cues ?? [])
        .filter((c) => c.layer === p.layer.id)
        .map((c) => (
          <span
            key={c.hitMs}
            data-pulse={p.layer.id}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: pct(c.hitMs),
              top: reduced ? 0 : -4 * c.pulse,
              height: reduced ? ROW_H : ROW_H + 8 * c.pulse,
              width: 9,
              marginLeft: -3,
              border: "2px solid #fff",
              borderRadius: "50%",
              boxSizing: "border-box",
            }}
          />
        ))}
    </div>
  );
}
