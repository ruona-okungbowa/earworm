import { useRef, useState } from "react";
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

export interface SetupProps {
  /** Runs inside the first button press, so the caller can create and resume the AudioContext. */
  onFirstPress(): SetupKit;
  /** Leaves setup. `message` is a friendly status line for the Booth. */
  onDone(mode: InputMode, message?: string): void;
}

export function Setup({ onFirstPress, onDone }: SetupProps) {
  const [micPending, setMicPending] = useState(false);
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

  const cont = async () => {
    const k = kit.current;
    if (!k) return;
    try {
      if (!canUseMic()) throw new Error("no-mic");
      await k.capture.start();
    } catch {
      leave("tap", FRIENDLY_TAP); // denied, no device or unsupported: not an error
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
  };

  return (
    <section aria-label="Setup">
      {!micPending && (
        <>
          <button
            type="button"
            autoFocus
            onClick={() => {
              press();
              setMicPending(true); // no browser prompt until Continue
            }}
          >
            Use microphone
          </button>
          <button
            type="button"
            onClick={() => {
              press();
              leave("tap");
            }}
          >
            Use Space or tap
          </button>
        </>
      )}
      {micPending && !check && (
        <>
          <p>Sound is analysed on this device. Nothing is recorded or sent.</p>
          <button type="button" autoFocus onClick={() => void cont()}>
            Continue
          </button>
        </>
      )}
      {check && kit.current && (
        <>
          <MicCheck
            capture={kit.current.capture}
            tap={check.tap}
            calibrator={check.calibrator}
            store={kit.current.store}
            onSourceChange={() => leave("tap")}
          />
          <button type="button" onClick={() => leave("mic")}>
            Done
          </button>
        </>
      )}
    </section>
  );
}
