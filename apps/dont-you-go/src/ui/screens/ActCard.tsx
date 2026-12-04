import { Button } from "../Button.js";
import "./screens.css";

const ROMAN = { 1: "I", 2: "II", 3: "III" } as const;

/** UI spec ActCard. The caller passes the story lines (script.ts); the title is the part after "I. ". */
export function ActCard({
  act,
  heading,
  line,
  aside,
  onContinue,
}: {
  act: 1 | 2 | 3;
  heading: string;
  line: string;
  aside?: string | undefined;
  onContinue: () => void;
}) {
  return (
    <>
      <div className="dyg-actcard">
        <div className="dyg-actcard__act">ACT {ROMAN[act]}</div>
        <h1>{heading}</h1>
        {aside && <p style={{ color: "var(--muted)", marginBottom: 14 }}>{aside}</p>}
        <p>{line}</p>
      </div>
      <div
        className="dyg-actions"
        style={{ position: "absolute", top: 680, left: 0, right: 0 }}
      >
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}
