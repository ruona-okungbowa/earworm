import { TAP_EXPLAINER, TAP_KEYS } from "../../story/script.js";
import { Button } from "../Button.js";
import { Panel } from "../Panel.js";

export function TapExplainer({ onContinue }: { onContinue: () => void }) {
  return (
    <Panel heading="No microphone? That's fine.">
      <p>{TAP_EXPLAINER}</p>
      <dl className="dyg-keys">
        {TAP_KEYS.map(([verb, how]) => (
          <div key={verb}>
            <dt>{verb}</dt>
            <dd>{how}</dd>
          </div>
        ))}
      </dl>
      <div className="dyg-actions">
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </Panel>
  );
}
