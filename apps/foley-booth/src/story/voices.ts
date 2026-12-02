export const LAYER_VOICE = {
  footsteps: "step",
  creak: "creak",
  slam: "slam",
} as const;

export interface Envelope {
  peak: number;
  attackMs: number;
  decayMs: number;
}
export interface FilterSpec {
  type: "lowpass" | "highpass" | "bandpass";
  hz: number;
  q?: number;
}
export type VoiceLayer =
  | {
      kind: "osc";
      wave: "sine" | "sawtooth";
      /** [atMs, hz] points, linear ramp between them */
      hz: readonly (readonly [number, number])[];
      env: Envelope;
      filter?: FilterSpec;
    }
  | { kind: "noise"; env: Envelope; filter?: FilterSpec };
export interface VoiceRecipe {
  name: string;
  durationMs: number;
  layers: readonly VoiceLayer[];
}

const creakEnv: Envelope = { peak: 0.35, attackMs: 40, decayMs: 300 };

export const VOICE_RECIPES: readonly VoiceRecipe[] = [
  {
    name: "step",
    durationMs: 80,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 110],
          [70, 55],
        ],
        env: { peak: 0.6, attackMs: 0, decayMs: 70 },
      },
      {
        kind: "noise",
        env: { peak: 0.5, attackMs: 2, decayMs: 60 },
        filter: { type: "lowpass", hz: 600 },
      },
    ],
  },
  {
    name: "creak",
    durationMs: 360,
    layers: [
      {
        kind: "osc",
        wave: "sawtooth",
        hz: [
          [0, 180],
          [120, 260],
          [240, 210],
          [340, 320],
        ],
        env: creakEnv,
        filter: { type: "bandpass", hz: 900, q: 6 },
      },
      {
        kind: "noise",
        env: { ...creakEnv, peak: 0.08 },
        filter: { type: "highpass", hz: 2500 },
      },
    ],
  },
  {
    name: "slam",
    durationMs: 320,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 90],
          [200, 32],
        ],
        env: { peak: 0.9, attackMs: 0, decayMs: 280 },
      },
      {
        kind: "noise",
        env: { peak: 0.8, attackMs: 1, decayMs: 220 },
        filter: { type: "lowpass", hz: 500 },
      },
      {
        kind: "noise",
        env: { peak: 0.3, attackMs: 0, decayMs: 60 },
        filter: { type: "bandpass", hz: 1200, q: 1 },
      },
    ],
  },
];
