import {
  createAudioEngine,
  createCalibrationStore,
  createCapturePipeline,
  createGate,
  createSynth,
  createTapSource,
  type AudioEngine,
  type CalibrationStore,
  type CapturePipeline,
  type Gate,
  type Synth,
  type TapSource,
} from "@earworm/browser";
import { VOICE_RECIPES } from "../story/index.js";
import { buildVoice } from "./voice-interpreter.js";

export interface SetupKit {
  engine: AudioEngine;
  gate: Gate;
  store: CalibrationStore;
  capture: CapturePipeline;
  /** Setup-only synth for the calibrator. Stop it when setup ends. */
  synth: Synth;
}

/** Call from a button press: it creates the AudioContext unless `engine` is given. */
export function createSetupKit(engine: AudioEngine = createAudioEngine()): SetupKit {
  const store = createCalibrationStore();
  const g = createGate({ hasCalibration: () => store.get() !== null }); // mode stays ignore-synth
  if (!g.ok) throw g.error;
  const gate = g.value;
  return {
    engine,
    gate,
    store,
    capture: createCapturePipeline(engine, { gate, calibration: store }),
    synth: createSynth(engine, { gate }),
  };
}

/** A fresh Synth and TapSource per pass or replay: both are final after `stop()`. */
export function createPlayback(
  kit: SetupKit,
  pointerTarget: EventTarget,
): { synth: Synth; tap: TapSource } {
  const synth = createSynth(kit.engine, { gate: kit.gate });
  for (const r of VOICE_RECIPES) synth.registerVoice(r.name, buildVoice(r));
  const tap = createTapSource({
    now: () => kit.engine.now(),
    keyTarget: window,
    pointerTarget,
  });
  return { synth, tap };
}
