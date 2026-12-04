import type { Layer } from "../logic/types.js";
import { VOICE_MENU_LABEL } from "../story/captions.js";

export interface InspectorProps {
  /** The Armed_Layer. */
  layer: Layer;
  /** The layer's colour, from `layerColor`. */
  color?: string;
}

/** Clip time in seconds to 3 decimals; the stored ms value is only divided, never rounded to a grid. */
export const formatHitSeconds = (ms: number): string => (ms / 1000).toFixed(3);

const MONO = "ui-monospace, Menlo, Consolas, monospace";
const caps = {
  fontSize: 10,
  letterSpacing: "0.1em",
  color: "var(--fb-muted)",
} as const;
const cell = {
  flex: 1,
  padding: "8px 12px",
  border: "1px solid var(--fb-edge)",
  borderRadius: 4,
} as const;

/** Read-only (Req 11.10, 11.11): no edit controls. Record and delete live in the toolbar and track header. */
export function Inspector({
  layer,
  color = "var(--fb-muted)",
}: InspectorProps) {
  const n = layer.hits.length;
  return (
    <aside aria-label="Layer inspector">
      <div style={{ ...caps, padding: "10px 12px" }}>LAYER</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 12px",
        }}
      >
        <span
          aria-hidden="true"
          style={{ width: 4, height: 20, borderRadius: 2, background: color }}
        />
        <h2 style={{ flex: 1, margin: 0, fontSize: 15, fontWeight: 700 }}>
          {layer.name}
        </h2>
        <span style={{ fontSize: 12, color: "var(--fb-muted)" }}>
          {n} {n === 1 ? "hit" : "hits"}
        </span>
      </div>
      <div style={{ ...caps, padding: "12px 12px 4px" }}>Voice</div>
      <div style={{ padding: "0 12px", fontSize: 13 }}>
        {VOICE_MENU_LABEL[layer.voice] ?? layer.voice}
      </div>
      <div style={{ display: "flex", gap: 8, padding: 12 }}>
        <div style={cell}>
          <div style={caps}>TIMING</div>
          <div style={{ fontSize: 13 }}>As performed</div>
        </div>
        <div style={cell}>
          <div style={caps}>GRID / SNAP</div>
          <div style={{ fontSize: 13 }}>None</div>
        </div>
      </div>
      {n === 0 ? (
        <p style={{ padding: "0 12px", color: "var(--fb-muted)" }}>No take</p>
      ) : (
        <table
          aria-label="Hit times in seconds"
          style={{ width: "100%", borderCollapse: "collapse" }}
        >
          <thead>
            <tr style={caps}>
              <th
                scope="col"
                style={{ textAlign: "left", padding: "4px 12px" }}
              >
                HIT
              </th>
              <th
                scope="col"
                style={{ textAlign: "right", padding: "4px 12px" }}
              >
                TIME (S)
              </th>
            </tr>
          </thead>
          <tbody>
            {layer.hits.map((ms, i) => (
              <tr key={i}>
                <td
                  style={{
                    padding: "2px 12px",
                    fontFamily: MONO,
                    fontSize: 12,
                  }}
                >
                  {String(i + 1).padStart(2, "0")}
                </td>
                <td
                  style={{
                    padding: "2px 12px",
                    textAlign: "right",
                    fontFamily: MONO,
                    fontSize: 12,
                  }}
                >
                  <time>{formatHitSeconds(ms)}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </aside>
  );
}
