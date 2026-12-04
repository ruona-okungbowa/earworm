import { MIC_EXPLAINER } from "../../story/script.js";
import { Button } from "../Button.js";
import { Panel } from "../Panel.js";

/** Two equal-weight choices. `onUseMic` is the only caller of capture.start(). */
export function MicExplainer(p: {
  onUseMic: () => void;
  onUseTaps: () => void;
}) {
  return (
    <Panel heading="The house listens">
      <p>{MIC_EXPLAINER}</p>
      <div className="dyg-actions">
        <Button onClick={p.onUseMic}>Use microphone</Button>
        <Button onClick={p.onUseTaps}>Play with taps</Button>
      </div>
    </Panel>
  );
}
