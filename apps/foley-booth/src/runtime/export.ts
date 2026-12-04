import type { Ms } from "@earworm/core";
import { createAudioEngine, createGate, createSynth } from "@earworm/browser";
import {
  cueRows,
  encodeWav,
  exportFrames,
  exportPlan,
  formatCueList,
  needsResync,
  sceneFrame,
  type LayerStore,
  type PictureSource,
  type ScheduledSound,
} from "../logic/index.js";
import { registerFoleyVoices } from "./voice-interpreter.js";

export const EXPORT_SAMPLE_RATE = 48000;

export interface ExportOptions {
  format: "video" | "mix" | "stems" | "cues";
  /** false: every Hit renders as "click" (Req 13.15). */
  finishedVoices: boolean;
  /** Used by video export only. */
  keepVideoAudio: boolean;
  /** Base name without extension. */
  fileName: string;
}

export interface ExportFile {
  blob: Blob;
  fileName: string;
}

/** KitError-shaped. `code` is "cancelled" when the caller cancelled; no download is offered then. */
export interface ExportError {
  code: "cancelled" | "export-failed";
  message: string;
}

/** Hands a file to the browser as a download via a temporary anchor. */
export function downloadFile(f: ExportFile): void {
  const url = URL.createObjectURL(f.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = f.fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const failed = (what: string, cause: unknown): ExportError => ({
  code: "export-failed",
  message: `Could not export ${what}: ${cause instanceof Error ? cause.message : String((cause as { message?: unknown })?.message ?? cause)}`,
});

/** Renders the plan offline on a fresh context (startRendering is one-shot per context). */
export async function renderPlan(
  plan: readonly ScheduledSound[],
  durationMs: Ms,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(
    2,
    exportFrames(durationMs),
    EXPORT_SAMPLE_RATE,
  );
  const engine = createAudioEngine(ctx);
  const gate = createGate({ hasCalibration: () => true });
  if (!gate.ok) throw gate.error;
  const synth = createSynth(engine, { gate: gate.value });
  registerFoleyVoices(synth);
  await Promise.all(plan.map((s) => synth.schedule(s.voice, s.atMs)));
  return ctx.startRendering();
}

const toWav = (b: AudioBuffer): Blob =>
  new Blob(
    [
      encodeWav(
        Array.from({ length: b.numberOfChannels }, (_, i) =>
          b.getChannelData(i),
        ),
        EXPORT_SAMPLE_RATE,
      ).slice(), // slice() narrows the buffer type to ArrayBuffer for BlobPart
    ],
    { type: "audio/wav" },
  );

const safe = (s: string) =>
  s.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim() || "layer";

const CANVAS_W = 640;
const CANVAS_H = 320;

/** The built-in scene on a canvas, from the same sceneFrame the Stage draws (Stage viewBox 400x200). */
function drawScene(g: CanvasRenderingContext2D, clipMs: number): void {
  const f = sceneFrame(clipMs);
  g.save();
  g.scale(CANVAS_W / 400, CANVAS_H / 200);
  g.fillStyle = "#111";
  g.fillRect(0, 0, 400, 200);
  g.fillStyle = "#222";
  g.fillRect(0, 170, 400, 30);
  g.save();
  g.translate(330, 170);
  g.rotate((-f.doorAngleDeg * Math.PI) / 180);
  g.fillStyle = "#6b4a2b";
  g.fillRect(-40, -120, 40, 120);
  g.restore();
  if (f.figureVisible) {
    const x = 40 + f.figureX * 220;
    const s = f.stride * 8;
    g.strokeStyle = g.fillStyle = "#ddd";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x, 100);
    g.lineTo(x, 140);
    g.moveTo(x, 140);
    g.lineTo(x - s, 170);
    g.moveTo(x, 140);
    g.lineTo(x + s, 170);
    g.stroke();
    g.beginPath();
    g.arc(x, 90, 10, 0, Math.PI * 2);
    g.fill();
  }
  if (!f.candleOut) {
    g.globalAlpha = f.candle;
    g.fillStyle = "#ffb347";
    g.beginPath();
    g.ellipse(40, 60, 6, 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * Plays the offline mix in real time through a second, live AudioContext while a canvas is drawn
 * from that context's clock and recorded. Cancel is polled on a timer so it lands within 100 ms.
 */
async function recordVideo(
  mix: AudioBuffer,
  durationMs: Ms,
  picture: PictureSource,
  opts: ExportOptions,
  onProgress: ((doneMs: Ms, totalMs: Ms) => void) | undefined,
  cancelled: () => boolean,
): Promise<ExportFile> {
  const mime = MediaRecorder.isTypeSupported("video/mp4")
    ? "video/mp4"
    : "video/webm";
  const live = new AudioContext({ sampleRate: EXPORT_SAMPLE_RATE });
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no 2D canvas");
  const video =
    picture.kind === "video" ? document.createElement("video") : null;
  if (video && picture.kind === "video") {
    video.src = picture.objectUrl;
    video.playsInline = true;
    video.muted = !opts.keepVideoAudio; // muted unless its own audio is kept
  }
  const dest = live.createMediaStreamDestination();
  const src = live.createBufferSource();
  src.buffer = mix;
  src.connect(dest);
  if (video && opts.keepVideoAudio)
    live.createMediaElementSource(video).connect(dest);
  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (recorder.onstop = () => r()));
  let aborted = false;
  const finish = async () => {
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    video?.pause();
    stream.getTracks().forEach((t) => t.stop());
    await live.close();
  };
  try {
    await live.resume();
    if (video) {
      video.currentTime = 0;
      await video.play();
    }
    const t0 = live.currentTime;
    recorder.start(250);
    src.start();
    await new Promise<void>((done, reject) => {
      const resolve = () => (clearInterval(poll), done());
      const tick = () => {
        const elapsed = Math.min(durationMs, (live.currentTime - t0) * 1000);
        if (video) {
          if (needsResync(video.currentTime * 1000, elapsed))
            video.currentTime = elapsed / 1000;
          g.drawImage(video, 0, 0, CANVAS_W, CANVAS_H);
        } else drawScene(g, elapsed);
        onProgress?.(elapsed, durationMs);
        if (elapsed >= durationMs) resolve();
      };
      const poll = setInterval(() => {
        if (cancelled()) {
          aborted = true;
          clearInterval(poll);
          reject({
            code: "cancelled",
            message: "Export cancelled.",
          } satisfies ExportError);
        } else if (document.visibilityState === "hidden") tick(); // rAF is paused in hidden tabs
      }, 50);
      const frame = () => {
        if (aborted) return;
        tick();
        if (live.currentTime - t0 < durationMs / 1000)
          requestAnimationFrame(frame);
        else clearInterval(poll);
      };
      requestAnimationFrame(frame);
    });
    await finish();
    return {
      blob: new Blob(chunks, { type: mime }),
      fileName: `${opts.fileName}.${mime === "video/mp4" ? "mp4" : "webm"}`,
    };
  } catch (e) {
    chunks.length = 0; // discard the partial recording
    await finish().catch(() => undefined);
    throw e;
  }
}

/**
 * Renders mix, stems or cues. Stems resolve to one file per layer, so the result is a list.
 * Video is rendered by the video exporter, not here.
 */
export async function renderExport(
  store: LayerStore,
  durationMs: Ms,
  _picture: PictureSource,
  opts: ExportOptions,
  onProgress?: (doneMs: Ms, totalMs: Ms) => void,
  cancelled: () => boolean = () => false,
): Promise<ExportFile[]> {
  const cancel: ExportError = {
    code: "cancelled",
    message: "Export cancelled.",
  };
  try {
    if (cancelled()) throw cancel;
    if (opts.format === "cues") {
      return [
        {
          blob: new Blob([formatCueList(cueRows(store))], { type: "text/csv" }),
          fileName: `${opts.fileName}.csv`,
        },
      ];
    }
    const plan = exportPlan(store, opts.finishedVoices);
    if (opts.format === "mix") {
      onProgress?.(0, durationMs);
      const buffer = await renderPlan(plan, durationMs);
      if (cancelled()) throw cancel;
      onProgress?.(durationMs, durationMs);
      return [{ blob: toWav(buffer), fileName: `${opts.fileName}.wav` }];
    }
    if (opts.format === "stems") {
      const files: ExportFile[] = [];
      for (const [i, layer] of store.entries()) {
        onProgress?.((durationMs * i) / store.length, durationMs);
        const buffer = await renderPlan(
          plan.filter((s) => s.layer === layer.id),
          durationMs,
        );
        if (cancelled()) throw cancel;
        files.push({
          blob: toWav(buffer),
          fileName: `${opts.fileName}-${i + 1}-${safe(layer.name)}.wav`,
        });
      }
      onProgress?.(durationMs, durationMs);
      return files;
    }
    const mix = await renderPlan(plan, durationMs);
    if (cancelled()) throw cancel;
    return [
      await recordVideo(mix, durationMs, _picture, opts, onProgress, cancelled),
    ];
  } catch (e) {
    if ((e as ExportError | undefined)?.code === "cancelled") throw e;
    throw failed(
      {
        video: "Video with Foley",
        mix: "Foley mix",
        stems: "Stems",
        cues: "Cue list",
      }[opts.format],
      e,
    );
  }
}
