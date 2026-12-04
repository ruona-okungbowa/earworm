import { useEffect, useState } from "react";
import type { Pattern } from "@earworm/core";
import type { ActiveSource } from "../../runtime/input.js";
import { L } from "../../story/script.js";
import { Button } from "../Button.js";
import { Prompt } from "../Prompt.js";
import { RhythmStrip } from "../RhythmStrip.js";

const continueAt = (top: number) =>
  ({ position: "absolute", top, left: 0, right: 0 }) as const;

export function Intro({ onContinue }: { onContinue: () => void }) {
  return (
    <>
      <div className="dyg-prompt" style={{ top: 150, color: "var(--muted)", font: "26px/1.4 var(--font-body)" }}>
        <p>{L.L1}</p>
        <p>{L.L2}</p>
        <p>{L.L3}</p>
      </div>
      <Prompt aside={L.L5}>{L.L4}</Prompt>
      <div className="dyg-actions" style={continueAt(680)}>
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}

/** A retry line shows after a failed hum; a failed hum is never a strike. */
export function HumNote({ attempts, tap }: { attempts: number; tap: boolean }) {
  return (
    <Prompt aside={attempts > 0 ? L.L7_retry : undefined}>
      {tap ? L.L6_tap : L.L6}
    </Prompt>
  );
}

export function KnockName({
  attempts,
  tap,
  input,
}: {
  attempts: number;
  tap: boolean;
  input: ActiveSource;
}) {
  const [hits, setHits] = useState<Pattern>([]);
  // Live dots from the same source the Listener reads. Cleared on each retry.
  useEffect(() => {
    setHits([]);
    return input.subscribe((e) => {
      if (e.type === "onset") setHits((h) => (h.length < 6 ? [...h, e.timestamp] : h));
    });
  }, [input, attempts]);
  return (
    <>
      <Prompt aside={attempts > 0 ? L.L9_retry : undefined}>{tap ? L.L8_tap : L.L8}</Prompt>
      {hits.length > 0 && <RhythmStrip pattern={hits} label={`Your knocks: ${hits.length}`} />}
    </>
  );
}

export function NameStored({ name, onContinue }: { name: Pattern; onContinue: () => void }) {
  return (
    <>
      <Prompt>{L.L9}</Prompt>
      <RhythmStrip pattern={name} label={`Your name: ${name.length} knocks`} />
      <div className="dyg-actions" style={continueAt(680)}>
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}
