import { CONTENT_NOTE } from "../../story/script.js";
import { Button } from "../Button.js";
import { Panel } from "../Panel.js";

/** Neither button is selected or focused: no autoFocus, no default. */
export function ContentNote({ onChoose }: { onChoose: (scares: boolean) => void }) {
  return (
    <Panel heading="Before you play">
      <p>{CONTENT_NOTE}</p>
      <div className="dyg-actions">
        <Button onClick={() => onChoose(true)}>Play with jump scares</Button>
        <Button onClick={() => onChoose(false)}>Play without</Button>
      </div>
      <p className="dyg-fine-inline">Neither is chosen for you.</p>
    </Panel>
  );
}
