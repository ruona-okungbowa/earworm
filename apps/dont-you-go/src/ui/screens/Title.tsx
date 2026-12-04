import { TITLE } from "../../story/script.js";
import { Button } from "../Button.js";

export function Title({ onBegin }: { onBegin: () => void }) {
  return (
    <>
      <h1 className="dyg-title">{TITLE.name}</h1>
      <p className="dyg-tagline">{TITLE.tagline}</p>
      <div className="dyg-actions" style={{ position: "absolute", top: 620, left: 0, right: 0 }}>
        <Button onClick={onBegin}>Begin</Button>
      </div>
      <p className="dyg-fine" style={{ top: 710 }}>{TITLE.blurb}</p>
      <p className="dyg-fine" style={{ top: 745 }}>{TITLE.headphones}</p>
    </>
  );
}
