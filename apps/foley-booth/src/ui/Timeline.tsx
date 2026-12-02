import {
  LAYER_IDS,
  SCENE_DURATION_MS,
  type Cue,
  type LayerStore,
} from "../logic/index.js";
import { useReducedMotion } from "./reduced-motion.js";
import { LAYER_LABEL } from "../story/index.js";

/** Three rows of ticks. Other layers' ticks stay visible during a pass and make no sound. */
export function Timeline(p: {
  store: LayerStore;
  playheadMs: number;
  cues?: readonly Cue[];
}) {
  const reduced = useReducedMotion();
  const pct = (ms: number) =>
    `${(Math.min(Math.max(ms, 0), SCENE_DURATION_MS) / SCENE_DURATION_MS) * 100}%`;
  return (
    <div>
      {LAYER_IDS.map((id) => (
        <div
          key={id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            margin: "4px 0",
          }}
        >
          <span style={{ width: 100 }}>{LAYER_LABEL[id]}</span>
          <div
            role="img"
            aria-label={`${LAYER_LABEL[id]}: ${p.store[id].length} hits`}
            style={{
              position: "relative",
              flex: 1,
              height: 20,
              background: "#222",
            }}
          >
            {p.store[id].map((ms, i) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: pct(ms),
                  top: 0,
                  width: 3,
                  height: 20,
                  background: "#ffb347",
                }}
              />
            ))}
            {(p.cues ?? [])
              .filter((c) => c.layer === id)
              .map((c) => (
                <span
                  key={c.hitMs}
                  data-pulse={id}
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: pct(c.hitMs),
                    top: reduced ? 0 : -4 * c.pulse,
                    height: reduced ? 20 : 20 + 8 * c.pulse,
                    width: 9,
                    marginLeft: -3,
                    border: "2px solid #fff",
                    borderRadius: "50%",
                    boxSizing: "border-box",
                  }}
                />
              ))}
            <span
              style={{
                position: "absolute",
                left: pct(p.playheadMs),
                top: 0,
                width: 1,
                height: 20,
                background: "#fff",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
