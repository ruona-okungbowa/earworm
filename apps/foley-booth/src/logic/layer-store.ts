import type { Ms } from "@earworm/core";
import type { LayerId, LayerStore } from "./types.js";

export const emptyStore: LayerStore = { footsteps: [], creak: [], slam: [] };

/** Replaces one layer with `hits` sorted ascending. Other layers are the same arrays. */
export function commitPass(
  s: LayerStore,
  layer: LayerId,
  hits: readonly Ms[],
): LayerStore {
  return { ...s, [layer]: [...hits].sort((a, b) => a - b) };
}

export const clearAll = (): LayerStore => emptyStore;
