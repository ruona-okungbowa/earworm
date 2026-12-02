import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import {
  LAYER_IDS,
  commitPass,
  countInStep,
  liveCues,
  type CompareMode,
  type LayerId,
} from "../logic/index.js";
import type { Booth as BoothRuntime } from "../runtime/index.js";
import { LAYER_LABEL } from "../story/index.js";
import { Stage } from "./Stage.js";
import { Timeline } from "./Timeline.js";

export function Booth(p: { booth: BoothRuntime; svgRef: Ref<SVGSVGElement> }) {
  const { booth } = p;
  const s = useSyncExternalStore(booth.subscribe, booth.getSnapshot);
  const [layer, setLayer] = useState<LayerId>("footsteps");
  const [mode, setMode] = useState<CompareMode>("finished");
  const idle = s.phase === "idle";
  // Controls are disabled during a pass or replay and drop focus. Return it to Record
  // on mount and whenever the booth goes back to idle (pass end, Stop, Esc).
  const recordRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (idle) recordRef.current?.focus();
  }, [idle]);
  // The layer being recorded shows its live hits; the others come from the store.
  const shown =
    s.phase === "countIn" || s.phase === "pass"
      ? commitPass(s.store, s.layer, s.passHits)
      : s.store;
  const step =
    s.phase === "countIn"
      ? countInStep(s.passStartMs + s.clipNowMs, s.countInStartMs)
      : null;

  // Cues come from the audio clock each frame. Silent replay still shows captions and pulses.
  const cues =
    s.phase === "pass" || s.phase === "replay"
      ? liveCues(shown, s.clipNowMs)
      : [];

  return (
    <main>
      <Stage clipNowMs={s.clipNowMs} svgRef={p.svgRef} cues={cues} />
      <p role="status">
        {step !== null
          ? `Get ready: ${step}`
          : s.phase === "pass"
            ? "Recording: tap now"
            : (s.message ?? "")}
      </p>
      <p
        aria-live="polite"
        data-testid="caption"
        style={{ minHeight: "1.5em" }}
      >
        {cues.map((c) => c.caption).join(" ")}
      </p>
      <p>Press Esc to stop.</p>
      <Timeline store={shown} playheadMs={s.clipNowMs} cues={cues} />
      <fieldset disabled={!idle}>
        <legend>Layer</legend>
        {LAYER_IDS.map((id) => (
          <label key={id} style={{ marginRight: 12 }}>
            <input
              type="radio"
              name="layer"
              value={id}
              checked={layer === id}
              onChange={() => setLayer(id)}
            />
            {LAYER_LABEL[id]}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        ref={recordRef}
        disabled={!idle}
        onClick={() => booth.record(layer)}
      >
        Record
      </button>
      <button type="button" disabled={!idle} onClick={() => booth.play(mode)}>
        Play
      </button>
      <label style={{ marginLeft: 12 }}>
        Compare{" "}
        <select
          value={mode}
          disabled={!idle}
          onChange={(e) => setMode(e.target.value as CompareMode)}
        >
          <option value="silent">Silent</option>
          <option value="yours">Your taps</option>
          <option value="finished">Finished</option>
        </select>
      </label>
      <button type="button" disabled={!idle} onClick={() => booth.clearAll()}>
        Clear all
      </button>
    </main>
  );
}
