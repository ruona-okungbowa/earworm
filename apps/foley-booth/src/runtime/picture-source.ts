import { MAX_IMPORTED_VIDEO_MS, type PictureSource } from "../logic/index.js";

export type { PictureSource };

export const VIDEO_TYPE_REASON = "That file is not an MP4, WebM or MOV video.";
export const VIDEO_DECODE_REASON = "This browser cannot play that video file.";
export const VIDEO_TOO_LONG_REASON =
  "That video is longer than the 2 minute limit.";

const TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const EXTENSION = /\.(mp4|webm|mov)$/i;

/** Local only: the File is read through an object URL, never uploaded. */
export async function loadVideoSource(file: File): Promise<PictureSource> {
  // Some browsers leave file.type empty for .mov, so fall back to the extension then.
  const typeOk = file.type
    ? TYPES.has(file.type.toLowerCase())
    : EXTENSION.test(file.name);
  if (!typeOk) throw new Error(VIDEO_TYPE_REASON);

  // The URL is made only after the type check; it is revoked on any later rejection and kept on success.
  const objectUrl = URL.createObjectURL(file);
  try {
    const durationMs = await probeDurationMs(objectUrl);
    if (durationMs > MAX_IMPORTED_VIDEO_MS)
      throw new Error(VIDEO_TOO_LONG_REASON);
    return { kind: "video", objectUrl, durationMs, name: file.name };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export function releasePictureSource(source: PictureSource): void {
  if (source.kind === "video") URL.revokeObjectURL(source.objectUrl);
}

function probeDurationMs(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const done = (): void => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      const seconds = video.duration;
      done();
      if (Number.isFinite(seconds) && seconds > 0)
        resolve(Math.round(seconds * 1000));
      else reject(new Error(VIDEO_DECODE_REASON));
    };
    video.onerror = () => {
      done();
      reject(new Error(VIDEO_DECODE_REASON));
    };
    video.src = url;
  });
}
