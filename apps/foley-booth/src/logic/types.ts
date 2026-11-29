import type { Ms } from "@earworm/core";

export type LayerId = "footsteps" | "creak" | "slam";
export type LayerStore = Readonly<Record<LayerId, readonly Ms[]>>; // clip times, ascending
export type CompareMode = "silent" | "yours" | "finished";
export interface ScheduledSound {
  layer: LayerId;
  voice: string;
  atMs: Ms;
}
