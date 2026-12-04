/// <reference path="./css.d.ts" />

import { useRef, useState, type ReactNode } from "react";
import {
  canUseMic,
  createCalibrator,
  createTapSource,
  type Calibrator,
  type TapSource,
} from "@earworm/browser";
import { MicCheck } from "@earworm/ui";
import {
  FRIENDLY_TAP,
  type InputMode,
  type SetupKit,
} from "../runtime/index.js";
import "./start-dialog.css";

export interface SetupProps {
  /** Runs inside the first button press, so the caller can create and resume the AudioContext. */
  onFirstPress(): SetupKit;
  /** Leaves setup. `message` is a friendly status line for the Booth. */
  onDone(mode: InputMode, message?: string): void;
  /** Shown above the input cards while the input choice is open (the start dialog's title and Picture choice). */
  lead?: ReactNode;
  /** Shown below the input cards while the input choice is open. */
  foot?: ReactNode;
}

type Phase = "choose" | "ready" | "waiting" | "blocked" | "no-device" | "check";

// Friendly, not errors (Req 4.4). The kit's `permission-denied` and `no-device` codes pick the text.
const BLOCKED =
  "Microphone blocked. Keyboard and touch work the same. Allow it later in site settings.";
const NO_DEVICE = "No input device. Connect a microphone, or use Space or tap.";

export function Setup({ onFirstPress, onDone, lead, foot }: SetupProps) {
  const [phase, setPhase] = useState<Phase>("choose");
  const [check, setCheck] = useState<{
    tap: TapSource;
    calibrator: Calibrator;
  } | null>(null);
  const kit = useRef<SetupKit | null>(null);

  const press = () => {
    kit.current ??= onFirstPress();
  };

  /** Leaves setup: stops the setup-only tap and synth, and closes the mic until a pass opens it. */
  const leave = (mode: InputMode, message?: string) => {
    check?.tap.stop();
    kit.current?.synth.stop();
    void kit.current?.capture.stop().catch(() => undefined); // a pass reopens it (D4)
    onDone(mode, message);
  };

  const cancel = () => {
    check?.tap.stop();
    void kit.current?.capture.stop().catch(() => undefined);
    setCheck(null);
    setPhase("choose");
  };

  const cont = async () => {
    const k = kit.current;
    if (!k) return;
    setPhase("waiting");
    try {
      if (!canUseMic()) throw new Error("no-mic");
      await k.capture.start();
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      setPhase(code === "no-device" ? "no-device" : "blocked");
      return;
    }
    setCheck({
      tap: createTapSource({
        now: () => k.engine.now(),
        keyTarget: window,
        pointerTarget: document,
      }),
      calibrator: createCalibrator({
        engine: k.engine,
        synth: k.synth,
        source: k.capture,
        store: k.store,
        detectors: [],
      }),
    });
    setPhase("check");
  };

  const useTap = () => {
    press();
    leave("tap");
  };

  if (phase === "choose") {
    return (
      <section aria-label="Setup">
        {lead}
        <div className="fb-start__label">Input</div>
        <div className="fb-start__cards">
          <div className="fb-card">
            <button
              type="button"
              autoFocus
              aria-describedby="fb-in-mic"
              onClick={() => {
                press();
                setPhase("ready"); // no browser prompt until Allow microphone
              }}
            >
              Use microphone
            </button>
            <span id="fb-in-mic">Knock or tap on your desk</span>
          </div>
          <div className="fb-card">
            <button type="button" aria-describedby="fb-in-tap" onClick={useTap}>
              Use Space or tap
            </button>
            <span id="fb-in-tap">Space bar, click or tap</span>
          </div>
        </div>
        {foot}
      </section>
    );
  }

  if (phase === "check" && check && kit.current) {
    return (
      <section aria-label="Input setup" className="fb-input">
        <div className="fb-input__bar">
          <span className="fb-start__label">Foley Booth</span>
          <span>Input setup</span>
          <button type="button" onClick={() => leave("tap")}>
            Use Space or tap
          </button>
        </div>
        <div className="fb-start__label">Microphone</div>
        <MicCheck
          capture={kit.current.capture}
          tap={check.tap}
          calibrator={check.calibrator}
          store={kit.current.store}
          onSourceChange={() => leave("tap")}
        />
        <p>
          Listening only. Foley Booth detects sharp sounds and keeps the time of
          each one. No audio is recorded, stored or sent.
        </p>
        <div className="fb-dialog__actions">
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button
            type="button"
            className="fb-primary"
            onClick={() => leave("mic")}
          >
            Open session
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Setup">
      {phase === "ready" && (
        <>
          <p>Sound is analysed on this device. Nothing is recorded or sent.</p>
          <div className="fb-dialog__actions">
            <button type="button" onClick={cancel}>
              Cancel
            </button>
            <button
              type="button"
              autoFocus
              className="fb-primary"
              onClick={() => void cont()}
            >
              Allow microphone
            </button>
          </div>
        </>
      )}
      {phase === "waiting" && (
        <div role="status">
          <p>Waiting for browser</p>
          <p>Choose Allow in the prompt by the address bar.</p>
        </div>
      )}
      {(phase === "blocked" || phase === "no-device") && (
        <>
          <p role="status">{phase === "blocked" ? BLOCKED : NO_DEVICE}</p>
          <div className="fb-dialog__actions">
            {phase === "no-device" && (
              <button type="button" onClick={() => void cont()}>
                Try again
              </button>
            )}
            <button
              type="button"
              autoFocus
              className="fb-primary"
              onClick={() => leave("tap", FRIENDLY_TAP)}
            >
              Use Space or tap
            </button>
          </div>
        </>
      )}
    </section>
  );
}
