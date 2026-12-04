import { createSynth, type Synth } from "@earworm/browser";
import type { SetupKit } from "./kit.js";
import { registerFoleyVoices } from "./voice-interpreter.js";

/** Plays a voice once through a Synth. It never touches a LayerStore, so no Hit is added. */
export function createVoicePreviewer(kit: SetupKit): {
  preview(voice: string): void;
  stop(): void;
} {
  let synth: Synth | null = null;
  return {
    preview(voice) {
      if (synth === null) {
        synth = createSynth(kit.engine, { gate: kit.gate });
        registerFoleyVoices(synth);
      }
      synth.schedule(voice, kit.engine.now()).catch(() => {
        // A failed preview is silent; the menu stays usable.
      });
    },
    stop() {
      synth?.stop();
      synth = null; // a stopped Synth is final
    },
  };
}
