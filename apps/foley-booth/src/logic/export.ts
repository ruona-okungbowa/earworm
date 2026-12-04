import type { Ms } from "@earworm/core";
import { nameOf } from "./layer-store.js";
import { planSchedule } from "./schedule-plan.js";
import type { LayerStore, ScheduledSound } from "./types.js";

export interface CueRow {
  layer: string;
  voice: string;
  clipMs: Ms;
}

const quote = (f: string) =>
  /[",\r\n]/.test(f) ? `"${f.replaceAll('"', '""')}"` : f;

/** RFC 4180: header, then one row per cue, rows joined by "\n". */
export const formatCueList = (rows: readonly CueRow[]): string =>
  [
    "layer,voice,clipMs",
    ...rows.map((r) => [r.layer, r.voice, String(r.clipMs)].map(quote).join(",")),
  ].join("\n");

export function parseCueList(text: string): CueRow[] {
  const records: string[][] = [];
  let rec: string[] = [];
  let f = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c !== '"') f += c;
      else if (text[i + 1] === '"') (f += '"'), i++;
      else inQ = false;
    } else if (c === '"') inQ = true;
    else if (c === ",") (rec.push(f), (f = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rec.push(f);
      records.push(rec);
      rec = [];
      f = "";
    } else f += c;
  }
  if (f !== "" || rec.length > 0) (rec.push(f), records.push(rec));
  return records
    .slice(1)
    .map(([layer = "", voice = "", clip = ""]) => ({
      layer,
      voice,
      clipMs: Number(clip),
    }));
}

export const exportMode = (finishedVoices: boolean) =>
  finishedVoices ? "finished" : "taps";

export const exportPlan = (
  s: LayerStore,
  finishedVoices: boolean,
): ScheduledSound[] => planSchedule(s, 0, exportMode(finishedVoices));

export const cueRows = (s: LayerStore): CueRow[] =>
  planSchedule(s, 0, "finished").map((e) => ({
    layer: nameOf(s, e.layer),
    voice: e.voice,
    clipMs: e.atMs,
  }));

export const exportFrames = (durationMs: Ms): number =>
  Math.max(1, Math.round(durationMs * 48));

/** 24-bit little-endian PCM WAV with a 44-byte header. Samples are clamped to [-1, 1]. */
export function encodeWav(
  channels: readonly Float32Array[],
  sampleRate: number,
): Uint8Array {
  const n = channels.length;
  const frames = channels[0]?.length ?? 0;
  const dataBytes = frames * n * 3;
  const out = new Uint8Array(44 + dataBytes);
  const v = new DataView(out.buffer);
  const tag = (o: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, n, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * n * 3, true);
  v.setUint16(32, n * 3, true);
  v.setUint16(34, 24, true);
  tag(36, "data");
  v.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < frames; i++)
    for (const ch of channels) {
      const s = Math.max(-1, Math.min(1, ch[i] ?? 0));
      const q = Math.round(s * 0x7fffff);
      v.setUint8(o, q & 0xff);
      v.setUint8(o + 1, (q >> 8) & 0xff);
      v.setUint8(o + 2, (q >> 16) & 0xff);
      o += 3;
    }
  return out;
}
