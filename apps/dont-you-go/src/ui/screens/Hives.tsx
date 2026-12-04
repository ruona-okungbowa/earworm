import type { SessionEvent } from "../../notebook.js";
import type { StepSpec } from "../../progression.js";
import { L } from "../../story/script.js";
import { Button } from "../Button.js";
import { Prompt } from "../Prompt.js";
import "./screens.css";

const actions = { position: "absolute", top: 600, left: 0, right: 0 } as const;

/** Lines for one hive step (screens 17 to 22). `hiveIx` is 0-based; the caption comes from the cue. */
export function hiveText(
  hiveIx: number,
  step: StepSpec | undefined,
  log: readonly SessionEvent[],
): { aside?: string; main: string } {
  const answered = log.some((e) => e.type === "answered-name");
  if (hiveIx === 1) {
    if (step?.kind === "still")
      return {
        aside: answered ? L.L30_answered : L.L29,
        main: L.L24_still,
      };
    // Past the silence step: the success line (Req 9.6).
    if (step?.kind === "tell") return { aside: L.L30_good, main: L.L24_tell };
  }
  if (hiveIx === 2 && step?.kind === "wake")
    return { aside: L.L32_before, main: L.L32 };
  if (step?.kind === "tell") return { main: L.L24_tell };
  if (step?.kind === "still") return { main: L.L24_still };
  return { main: L.L24_wake };
}

/**
 * One hive step. "Hear it again" shows only where the beat data allows replays:
 * the wake step with `hearAgain > 0` (Hive 1) and the silence step after the name cue (Hive 2).
 * Hive 3 has none (Req 10.2).
 */
export function HiveStep({
  hiveIx,
  step,
  prev,
  log,
  hearAgainUsed,
  speaking,
  onHearAgain,
}: {
  hiveIx: number;
  step: StepSpec | undefined;
  prev: StepSpec | undefined;
  log: readonly SessionEvent[];
  hearAgainUsed: number;
  speaking: boolean;
  onHearAgain: () => void;
}) {
  const { aside, main } = hiveText(hiveIx, step, log);
  const replays =
    step?.kind === "wake"
      ? step.hearAgain
      : step?.kind === "still" && prev?.kind === "nameCue"
        ? prev.hearAgain
        : 0;
  return (
    <>
      <Prompt aside={aside}>{main}</Prompt>
      {replays > 0 && (
        <div className="dyg-hearagain">
          <Button
            variant="small"
            disabled={replays - hearAgainUsed <= 0 || speaking}
            onClick={onHearAgain}
          >
            Hear it again · {Math.max(replays - hearAgainUsed, 0)} left
          </Button>
        </div>
      )}
    </>
  );
}

/** Told line after a hive (L26, L28_told, L31). */
export function HiveTold({
  hiveIx,
  onContinue,
}: {
  hiveIx: number;
  onContinue: () => void;
}) {
  const line = [L.L26, L.L28_told, L.L31][hiveIx] ?? L.L26;
  return (
    <>
      <Prompt>{line}</Prompt>
      <div className="dyg-actions" style={actions}>
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}

/** Screen 23: the hive has left (L33). Skep and slashes are on the HUD. */
export function HiveLeaves({ onContinue }: { onContinue: () => void }) {
  return (
    <>
      <Prompt>{L.L33}</Prompt>
      <div className="dyg-actions" style={actions}>
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}

/** Screen 24: the back door (L34). */
export function BackDoor({ onContinue }: { onContinue: () => void }) {
  return (
    <>
      <Prompt>{L.L34}</Prompt>
      <div className="dyg-actions" style={actions}>
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}
