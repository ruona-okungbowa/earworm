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
  {
    name: "step-stone",
    durationMs: 60,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 150],
          [40, 70],
        ],
        env: { peak: 0.6, attackMs: 0, decayMs: 40 },
      },
      {
        kind: "noise",
        env: { peak: 0.4, attackMs: 1, decayMs: 30 },
        filter: { type: "highpass", hz: 1200 },
      },
    ],
  },
  {
    name: "step-gravel",
    durationMs: 100,
    layers: [
      {
        kind: "noise",
        env: { peak: 0.5, attackMs: 2, decayMs: 90 },
        filter: { type: "bandpass", hz: 1800, q: 0.6 },
      },
      {
        kind: "noise",
        env: { peak: 0.2, attackMs: 0, decayMs: 50 },
        filter: { type: "highpass", hz: 3500 },
      },
    ],
  },
  {
    name: "latch",
    durationMs: 30,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 2200],
          [15, 1400],
        ],
        env: { peak: 0.3, attackMs: 0, decayMs: 15 },
      },
      {
        kind: "noise",
        env: { peak: 0.2, attackMs: 0, decayMs: 10 },
        filter: { type: "highpass", hz: 4000 },
      },
    ],
  },
  {
    name: "knock",
    durationMs: 110,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 180],
          [60, 80],
        ],
        env: { peak: 0.7, attackMs: 0, decayMs: 90 },
      },
      {
        kind: "noise",
        env: { peak: 0.3, attackMs: 1, decayMs: 40 },
        filter: { type: "lowpass", hz: 700 },
      },
    ],
  },
  {
    name: "rustle-coat",
    durationMs: 200,
    layers: [
      {
        kind: "noise",
        env: { peak: 0.25, attackMs: 10, decayMs: 180 },
        filter: { type: "bandpass", hz: 2000, q: 0.4 },
      },
    ],
  },
  {
    name: "clink-glass",
    durationMs: 140,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [[0, 2800]],
        env: { peak: 0.3, attackMs: 0, decayMs: 120 },
      },
      {
        kind: "osc",
        wave: "sine",
        hz: [[0, 4200]],
        env: { peak: 0.15, attackMs: 0, decayMs: 80 },
      },
    ],
  },
  {
    name: "keys-jingle",
    durationMs: 110,
    layers: [
      {
        kind: "osc",
        wave: "sine",
        hz: [
          [0, 3000],
          [20, 2600],
        ],
        env: { peak: 0.2, attackMs: 0, decayMs: 90 },
      },
      {
        kind: "noise",
        env: { peak: 0.1, attackMs: 0, decayMs: 70 },
        filter: { type: "highpass", hz: 5000 },
      },
    ],
  },
  {
    name: "hiss-candle",
    durationMs: 340,
    layers: [
      {
        kind: "noise",
        env: { peak: 0.15, attackMs: 20, decayMs: 300 },
        filter: { type: "bandpass", hz: 6000, q: 0.3 },
      },
    ],
  },
  {
    name: "gust-draught",
    durationMs: 450,
    layers: [
      {
        kind: "noise",
        env: { peak: 0.4, attackMs: 30, decayMs: 400 },
        filter: { type: "lowpass", hz: 400 },
      },
    ],
  },
];
