import { useEffect, useRef, useState } from "react";
import { MicCheck, useCalibrationState } from "@earworm/ui";
import { planCue } from "../../audio/cues.js";
import { play } from "../../audio/play.js";
import { planRun } from "../../plan.js";
import type { Session } from "../../runtime/session.js";
import { CAPTIONS, MIC_CHECK as T } from "../../story/script.js";
import { Button } from "../Button.js";
import { Panel } from "../Panel.js";
import "./micCheck.css";

const NO_LEVEL_MS = 3000;

/** Screen 5. Wraps the kit's MicCheck and restyles it by CSS on its data-testid hooks. */
export function MicCheckScreen({
  session,
  onContinue,
  onTaps,
  onSourceChange,
}: {
  session: Session;
  onContinue: () => void;
  /** "Play with taps": the app starts the tap source, then switches mode. */
  onTaps: () => void;
  /** MicCheck's own tap button already called tap.start(). */
  onSourceChange: () => void;
}) {
  const { engine, synth, capture, gatedMic, store, calibrator, tap } = session;
  const [chimed, setChimed] = useState(false);
  const [heard, setHeard] = useState(false);
  const [noLevel, setNoLevel] = useState(false);
  const calibrated = useCalibrationState(store) === "calibrated";
  const started = useRef(false);

  const chime = () => {
    setChimed(true);
    const ctx = {
      synth,
      engine,
      master: () => 1,
      scares: () => false,
      onSpeaking: () => {},
    };
    void play(ctx, planCue("chime", {}, planRun(0)), engine.now()).catch(
      () => {},
    );
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    chime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A gated onset is the "knock once" tick; the chime itself is filtered out by the gate.
  useEffect(
    () =>
      gatedMic.subscribe((e) => {
        if (e.type === "onset") setHeard(true);
      }),
    [gatedMic],
  );

  // Req 3.7: capture started but no level event in 3 s.
  useEffect(() => {
    let seen = false;
    const off = capture.subscribe((e) => {
      if (e.type === "level") {
        seen = true;
        setNoLevel(false);
      }
    });
    const t = setTimeout(() => {
      if (!seen) setNoLevel(true);
    }, NO_LEVEL_MS);
    return () => {
      off();
      clearTimeout(t);
    };
  }, [capture]);

  return (
    <Panel heading={T.heading}>
      <MicCheck
        capture={capture}
        tap={tap}
        calibrator={calibrator}
        store={store}
        onSourceChange={onSourceChange}
      />
      <ol className="dyg-micsteps">
        <li data-done={calibrated}>{T.quiet}</li>
        <li data-done={chimed}>
          {T.volume} <span className="dyg-micsteps__cap">{CAPTIONS.chime}</span>
          <Button variant="small" onClick={chime}>
            {T.chimeAgain}
          </Button>
        </li>
        <li data-done={heard}>
          {T.knock}
          {heard && (
            <span className="dyg-heard" role="status">
              <span className="dyg-heard__dot" aria-hidden="true" /> {T.heard}
            </span>
          )}
        </li>
      </ol>
      {noLevel && <p className="dyg-micsteps__offer">{T.noLevel}</p>}
      <div className="dyg-actions">
        <Button onClick={onContinue}>{T.continue}</Button>
        <Button onClick={onTaps}>{T.taps}</Button>
      </div>
    </Panel>
  );
}
