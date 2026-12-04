import { BUILT_IN_SCENE_MS } from "./constants.js";

export type PictureSource =
  | { readonly kind: "scene" }
  | {
      readonly kind: "video";
      readonly objectUrl: string;
      readonly durationMs: number;
      readonly fps?: number;
      /** The file name, shown on the Scene button. */
      readonly name?: string;
    };

export function pictureDurationMs(source: PictureSource): number {
  return source.kind === "scene" ? BUILT_IN_SCENE_MS : source.durationMs;
}

/** True only when the video has drifted further than thresholdMs from the clip time. */
export function needsResync(
  videoMs: number,
  clipMs: number,
  thresholdMs = 40,
): boolean {
  return Math.abs(videoMs - clipMs) > thresholdMs;
}
