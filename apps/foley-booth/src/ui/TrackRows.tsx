import {
  MAX_LAYERS,
  type Cue,
  type LayerId,
  type LayerStore,
} from "../logic/index.js";
import { AddLayerMenu } from "./AddLayerMenu.js";
import { Lane } from "./Lane.js";
import { Playhead } from "./Playhead.js";
import { Ruler } from "./Ruler.js";
import { TrackHeader } from "./TrackHeader.js";

/** Shared by the inspector, track header, lane and captions. The first five follow the wireframe. */
const COLORS = [
  "#C8A35C",
  "#6FA3C8",
  "#C8746F",
  "#8DB07A",
  "#A58BC8",
  "#5FC4B8",
  "#D4C95E",
  "#D98BB0",
];
export const layerColor = (index: number) => COLORS[index % COLORS.length]!;

/** Text for the shared confirm dialog (task 19.6). */
export const clearAllMessage = (layerCount: number) =>
  `Remove all hits from ${layerCount} ${layerCount === 1 ? "layer" : "layers"}? The layers and their voices stay.`;

/** Ruler, one header + lane per layer, the playhead, then Add layer and Clear all. */
export function TrackRows(p: {
  store: LayerStore;
  armedId: LayerId;
  durationMs: number;
  playheadMs: number;
  cues?: readonly Cue[];
  /** Booth phase; drives the dimming, red playhead and tick flash. Without it the timeline looks idle. */
  phase?: string;
  onArm: (id: LayerId) => void;
  onChangeVoice: (id: LayerId, voice: string) => void;
  onDelete: (id: LayerId) => void;
  /** Appends a layer with the chosen voice and arms it. */
  onAddLayer: (voice: string) => void;
  onPreview: (voice: string) => void;
  /** The caller asks for confirmation with `clearAllMessage(p.store.length)`. */
  onClearAll: () => void;
  /** Phone recording layout: 104px headers, 36px lanes, no controls and no Add layer row. */
  compact?: boolean;
}) {
  const HEADER_W = p.compact ? 104 : 240;
  const running = p.phase === "countIn" || p.phase === "pass";
  const edge = { borderBottom: "1px solid var(--fb-edge)" };
  return (
    <div>
      <div style={{ position: "relative" }}>
        <div
          style={{
            display: "flex",
            height: p.compact ? 20 : 24,
            background: "var(--fb-panel)",
            ...edge,
          }}
        >
          <div
            style={{
              boxSizing: "border-box",
              flex: `0 0 ${HEADER_W}px`,
              width: HEADER_W,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 10px",
              borderRight: "1px solid var(--fb-edge)",
              fontSize: 10,
              letterSpacing: "0.1em",
              color: "var(--fb-muted)",
            }}
          >
            <span>LAYERS</span>
            {!p.compact && (
              <span
                style={{
                  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                  letterSpacing: 0,
                }}
              >
                {p.store.length} of {MAX_LAYERS}
              </span>
            )}
          </div>
          <Ruler durationMs={p.durationMs} compact={p.compact ?? false} />
        </div>
        {/* No arm radios in the phone layout, so no radiogroup either. */}
        <div
          {...(p.compact ? {} : { role: "radiogroup", "aria-label": "Layers" })}
        >
          {p.store.map((layer, i) => {
            const armed = layer.id === p.armedId;
            const dim = running && !armed;
            return (
              <div key={layer.id} style={{ display: "flex", ...edge }}>
                <TrackHeader
                  layer={layer}
                  color={layerColor(i)}
                  armed={armed}
                  running={running}
                  dim={dim}
                  compact={p.compact ?? false}
                  canDelete={p.store.length > 1}
                  onArm={() => p.onArm(layer.id)}
                  onChangeVoice={(v) => p.onChangeVoice(layer.id, v)}
                  onPreview={p.onPreview}
                  onDelete={() => p.onDelete(layer.id)}
                />
                <Lane
                  layer={layer}
                  durationMs={p.durationMs}
                  color={layerColor(i)}
                  cues={p.cues}
                  index={i}
                  armed={armed}
                  dim={dim}
                  compact={p.compact ?? false}
                  flashAtMs={
                    p.phase === "replay" || (p.phase === "pass" && armed)
                      ? p.playheadMs
                      : null
                  }
                />
              </div>
            );
          })}
        </div>
        {/* Overlay covers the lane column of the ruler and every layer row. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: HEADER_W,
            right: 0,
            pointerEvents: "none",
          }}
        >
          <Playhead
            playheadMs={p.playheadMs}
            durationMs={p.durationMs}
            recording={running}
          />
        </div>
      </div>
      {!p.compact && (
        <div style={{ display: "flex", height: 32, ...edge }}>
          <div
            style={{
              boxSizing: "border-box",
              flex: `0 0 ${HEADER_W}px`,
              width: HEADER_W,
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "0 8px",
              background: "var(--fb-panel)",
              borderRight: "1px solid var(--fb-edge)",
            }}
          >
            <AddLayerMenu
              layerCount={p.store.length}
              inUse={new Set(p.store.map((l) => l.voice))}
              onAdd={p.onAddLayer}
              onPreview={p.onPreview}
            />
            <button
              type="button"
              onClick={p.onClearAll}
              style={{
                height: 24,
                padding: "0 8px",
                border: 0,
                color: "var(--fb-muted)",
                textDecoration: "underline",
              }}
            >
              Clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
