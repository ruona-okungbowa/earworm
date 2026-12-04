import type { Ms } from "@earworm/core";

export type LayerId = string;
export interface Layer {
  id: LayerId;
  name: string;
  voice: string;
  /** clip times, ascending */
  hits: readonly Ms[];
}
export type LayerStore = readonly Layer[];
export type MonitorMode = "silent" | "taps" | "finished";
export interface ScheduledSound {
  layer: LayerId;
  voice: string;
  atMs: Ms;
}
