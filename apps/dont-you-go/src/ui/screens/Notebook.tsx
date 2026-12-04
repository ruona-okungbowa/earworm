import { useState } from "react";
import type { Ms } from "@earworm/core";
import { buildNotebook, type SessionEvent } from "../../notebook.js";
import { L } from "../../story/script.js";
import { Button } from "../Button.js";
import { RhythmStrip } from "../RhythmStrip.js";

/** UI spec screen 26: parchment spread. Left rows = lines that happened; right = final line and L38 to L40. */
export function Notebook({
  log,
  mode,
  fmt,
  now,
  onContinue,
}: {
  log: readonly SessionEvent[];
  mode: "mic" | "tap";
  fmt: (atMs: Ms) => string;
  now: () => Ms;
  onContinue: () => void;
}) {
  // Frozen on first render so the final line's time doesn't drift.
  const [lines] = useState(() => buildNotebook(log, now(), { mode, fmt }));
  const final = lines[lines.length - 1]!;
  const rows = lines.slice(0, -1);
  const page = { flex: 1, padding: "0 30px" } as const;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 90,
          top: 40,
          width: 1260,
          height: 650,
          boxSizing: "border-box",
          padding: "40px 30px",
          display: "flex",
          background: "var(--parch)",
          color: "var(--ink)",
          font: "italic 24px var(--font-italic)",
          overflow: "hidden",
        }}
      >
        <div style={page}>
          <h2 style={{ margin: "0 0 18px", font: "400 32px var(--font-sc)" }}>
            Knocks I could not explain
          </h2>
          {rows.map((r, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              <span
                style={
                  r.circled
                    ? { border: "2px solid #9B2B1E", borderRadius: 18, padding: "0 10px" }
                    : undefined
                }
              >
                {r.text}
              </span>
              {r.dots && (
                <RhythmStrip inline pattern={r.dots} label={`Knocks: ${r.dots.length}`} />
              )}
            </div>
          ))}
        </div>
        <div style={{ ...page, borderLeft: "1px solid #6E5A3E", paddingTop: 60 }}>
          <p>{final.text}</p>
          <p>— M.</p>
          <p style={{ marginTop: 40, font: "24px var(--font-body)" }}>{L.L38}</p>
          <p style={{ font: "24px var(--font-body)" }}>{L.L39}</p>
          <p style={{ font: "24px var(--font-body)" }}>{L.L40}</p>
        </div>
      </div>
      <div
        className="dyg-actions"
        style={{ position: "absolute", top: 700, right: 90 }}
      >
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}
