import type { LayerId } from "./types.js";

export const SCENE_DURATION_MS = 8_000;
export const LOOKAHEAD_MS = 150;
export const COUNT_STEP_MS = 700; // 3-2-1
export const CAPTION_MS = 600; // caption visible after its Hit
export const PULSE_MS = 250;
export const LAYER_IDS: readonly LayerId[] = ["footsteps", "creak", "slam"];
