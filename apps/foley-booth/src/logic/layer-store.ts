import type { Ms } from "@earworm/core";
import { VOICE_LABEL } from "../story/captions.js";
import { MAX_LAYERS } from "./constants.js";
import type { Layer, LayerId, LayerStore } from "./types.js";

const newLayer = (id: LayerId, voice: string): Layer => ({
  id,
  name: VOICE_LABEL[voice] ?? voice,
  voice,
  hits: [],
});

export const defaultStore = (): LayerStore => [
  newLayer("footsteps", "step"),
  newLayer("creak", "creak"),
  newLayer("slam", "slam"),
];

const replace = (s: LayerStore, id: LayerId, f: (l: Layer) => Layer) =>
  s.map((l) => (l.id === id ? f(l) : l));

/** Replaces one layer's hits with a sorted copy. Other layers are the same objects. */
export const commitPass = (
  s: LayerStore,
  id: LayerId,
  hits: readonly Ms[],
): LayerStore =>
  replace(s, id, (l) => ({ ...l, hits: [...hits].sort((a, b) => a - b) }));

/** Empties every layer's hits and keeps ids, names, voices and order. */
export const clearAll = (s: LayerStore): LayerStore =>
  s.map((l) => ({ ...l, hits: [] }));

export const nameOf = (s: LayerStore, id: LayerId): string =>
  s.find((l) => l.id === id)?.name ?? id;

/** No-op at MAX_LAYERS. The caller supplies a unique id. */
export const addLayer = (
  s: LayerStore,
  voice: string,
  id: LayerId,
): LayerStore => (s.length >= MAX_LAYERS ? s : [...s, newLayer(id, voice)]);

/** No-op at one layer or for an unknown id. */
export const deleteLayer = (s: LayerStore, id: LayerId): LayerStore =>
  s.length <= 1 || !s.some((l) => l.id === id)
    ? s
    : s.filter((l) => l.id !== id);

/** Changes the voice only. The layer's hits keep the same array. */
export const setVoice = (
  s: LayerStore,
  id: LayerId,
  voice: string,
): LayerStore => replace(s, id, (l) => ({ ...l, voice }));

/** `length` is the new length. Same index if a layer now sits there, else the last. */
export const armedIndexAfterDelete = (
  length: number,
  deletedIndex: number,
): number => (deletedIndex < length ? deletedIndex : length - 1);
