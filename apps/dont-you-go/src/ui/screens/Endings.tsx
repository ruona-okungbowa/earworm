import { useState } from "react";
import type { Ending } from "../../machine.js";
import { ABOUT_CUSTOMS, ENDINGS, FORGETTING } from "../../story/script.js";
import { Button } from "../Button.js";
import { CaptionBar } from "../hud/CaptionBar.js";
import { Panel } from "../Panel.js";
import "./screens.css";

const NAMES: Record<Ending, string> = {
  told: "Told",
  swarm: "Swarm",
  unrung: "Unrung",
};
const TOTAL = 3;

/** UI spec screens 29-31. HUD hidden; Unrung shows its ticking caption. Leave is TopNav (Esc too). */
export function EndingScreen({
  ending,
  found,
  time,
  caption,
  onReturn,
  onBeginAgain,
  onAbout,
}: {
  ending: Ending;
  found: readonly Ending[];
  /** "HH:MM" for the log line `{t}`. */
  time: string;
  caption: string | null;
  onReturn: () => void;
  onBeginAgain: () => void;
  onAbout: () => void;
}) {
  const e = ENDINGS[ending];
  const [log] = useState(() =>
    "log" in e ? e.log.replace("{t}", time) : null,
  );
  const hidden = TOTAL - found.length;
  return (
    <>
      <Panel heading={e.label}>
        {e.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {log && <p style={{ fontStyle: "italic" }}>{log}</p>}
        <p>
          Endings found: {found.map((f) => NAMES[f]).join(", ")}
          {hidden > 0 && ` · ${hidden} still hidden`}
        </p>
        <div className="dyg-actions">
          <Button variant="parchment" onClick={onReturn}>
            Return to the last hive
          </Button>
          <Button variant="parchment" onClick={onBeginAgain}>
            Begin again
          </Button>
          <Button variant="parchment" onClick={onAbout}>
            About the customs
          </Button>
        </div>
        <p>{FORGETTING}</p>
      </Panel>
      {ending === "unrung" && <CaptionBar caption={caption ?? e.caption} />}
    </>
  );
}

export function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <Panel heading="About the customs">
      <p>{ABOUT_CUSTOMS}</p>
      <div className="dyg-actions">
        <Button onClick={onBack}>Back</Button>
      </div>
    </Panel>
  );
}
