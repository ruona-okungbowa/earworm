import {
  createLevelDetector,
  createOnsetDetector,
  createPitchDetector,
  createSoundDetector,
  DEFAULT_FRAME_SIZE,
  frameIntervalMs,
  type Detector,
  type EventSource,
  type Ms,
  type Result,
} from "@earworm/core";
import {
  createAudioEngine,
  createCalibrationStore,
  createCalibrator,
  createCapturePipeline,
  createGate,
  createSynth,
  createTapSource,
  type AudioEngine,
  type Calibrator,
  type CalibrationStore,
  type CapturePipeline,
  type Gate,
  type Synth,
  type TapSource,
} from "@earworm/browser";
import { registerGameVoices } from "../audio/voices.js";
import { THRESHOLDS } from "../progression.js";

export interface Session {
  engine: AudioEngine;
  gate: Gate;
  store: CalibrationStore;
  /** Not started. Created without the gate so the mic-check meter sees level during cues. */
  capture: CapturePipeline;
  /** What the game listens to: capture with House_Speaking events removed. */
  gatedMic: EventSource;
  synth: Synth;
  tap: TapSource;
  gatedTap: EventSource;
  /** Onset, pitch, sound, level. Pass to `capture.start({ detectors })`. */
  detectors: Detector[];
  /** For MicCheck: measures the noise floor only and sets latency to 0. */
  calibrator: Calibrator;
  /** Frame interval of the capture worklet, for summarisePitch. */
  frameIntervalMs(): Ms;
}

function unwrap<T>(r: Result<T>): T {
  if (!r.ok) throw r.error;
  return r.value;
}

/**
 * One per play-through: Synth and TapSource are final once stopped.
 * Call from the Begin click so the browser allows the AudioContext.
 */
export function createSession(
  engine: AudioEngine = createAudioEngine(),
  pointerTarget: EventTarget = window,
): Session {
  const store = createCalibrationStore();
  const g = createGate({
    tailMs: THRESHOLDS.gateTailMs,
    hasCalibration: () => store.get() !== null,
  });
  if (!g.ok) throw g.error;
  const gate = g.value;
  const capture = createCapturePipeline(engine, { calibration: store });
  const tap = createTapSource({
    now: () => engine.now(),
    keyTarget: window,
    pointerTarget,
  });
  const synth = createSynth(engine, { gate });
  registerGameVoices(synth);
  const onset = unwrap(createOnsetDetector());
  const detectors: Detector[] = [
    onset,
    unwrap(createPitchDetector()),
    unwrap(createSoundDetector()),
    unwrap(createLevelDetector()),
  ];
  // The same array goes to the calibrator (it applies the floor) and to capture.start({ detectors }).
  const kitCalibrator = createCalibrator({
    engine,
    synth,
    source: capture,
    store,
    detectors,
  });
  // Floor only: the four latency clicks add sound and fail where speaker and mic are not coupled.
  const calibrator: Calibrator = {
    ...kitCalibrator,
    async calibrate() {
      const noiseFloorDb = await kitCalibrator.measureNoiseFloor();
      const c = { noiseFloorDb, latencyMs: 0 };
      store.set(c);
      return c;
    },
  };
  store.subscribe((c) => {
    if (c) onset.configure({ threshold: c.noiseFloorDb > -40 ? 14 : 10 });
  });
  return {
    engine,
    gate,
    store,
    capture,
    detectors,
    calibrator,
    frameIntervalMs: () =>
      unwrap(frameIntervalMs(DEFAULT_FRAME_SIZE, engine.context.sampleRate)),
    gatedMic: gate.wrap(capture),
    synth,
    tap,
    gatedTap: gate.wrap(tap), // the kit gate passes every tap; TapHouseGate does the real filtering
  };
}
