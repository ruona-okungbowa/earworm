import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MAX_LAYERS,
  cueRows,
  encodeWav,
  exportFrames,
  exportMode,
  exportPlan,
  formatCueList,
  parseCueList,
  planSchedule,
  type CueRow,
  type Layer,
  type LayerStore,
} from "foley-booth/logic";
import { pbtParams } from "../../helpers/pbt.js";

const hits = fc
  .array(fc.integer({ min: 0, max: 8000 }), { maxLength: 8 })
  .map((h) => h.sort((a, b) => a - b));
const voice = fc.constantFrom("step", "creak", "slam", "latch", "knock");
const name = fc.oneof(
  fc.string({ maxLength: 12 }),
  fc.constantFrom("a,b", 'say "hi"', "line\nbreak", "cr\r\nlf", ""),
);
const store = fc
  .array(fc.record({ name, voice, hits }), {
    minLength: 1,
    maxLength: MAX_LAYERS,
  })
  .map(
    (ls): LayerStore =>
      ls.map((l, i): Layer => ({ id: `L${i}`, ...l })),
  );

const cueRow = fc.record({
  layer: name,
  voice: fc.string({ maxLength: 10 }),
  clipMs: fc.integer({ min: 0, max: 120_000 }),
});

const triples = (es: readonly { layer: string; voice: string; atMs: number }[]) =>
  es.map((e) => [e.layer, e.voice, e.atMs]);

describe("export", () => {
  it("Feature: foley-booth, Property 8: Export equals plan", () => {
    // **Validates: Requirements 13.8, 13.15**
    fc.assert(
      fc.property(store, fc.boolean(), (s, finished) => {
        const expected = planSchedule(s, 0, finished ? "finished" : "taps");
        expect(exportMode(finished)).toBe(finished ? "finished" : "taps");
        const plan = exportPlan(s, finished);
        expect(triples(plan)).toEqual(triples(expected));
        // Stems: each layer's entries are that layer's slice of the plan.
        for (const l of s)
          expect(triples(plan.filter((e) => e.layer === l.id))).toEqual(
            triples(expected.filter((e) => e.layer === l.id)),
          );
        // Cue list rows follow the "finished" plan, in order.
        const finishedPlan = planSchedule(s, 0, "finished");
        const rows = cueRows(s);
        expect(rows.map((r) => [r.voice, r.clipMs])).toEqual(
          finishedPlan.map((e) => [e.voice, e.atMs]),
        );
        expect(rows.map((r) => r.layer)).toEqual(
          finishedPlan.map((e) => s.find((l) => l.id === e.layer)?.name),
        );
      }),
      pbtParams(),
    );
  });

  it("Feature: foley-booth, Property 9: Cue list round trip", () => {
    // **Validates: Requirements 13.14**
    fc.assert(
      fc.property(fc.array(cueRow, { maxLength: 20 }), (rows: CueRow[]) => {
        expect(parseCueList(formatCueList(rows))).toEqual(rows);
      }),
      pbtParams(),
    );
  });

  it("writes the cue list header and quotes awkward names", () => {
    const csv = formatCueList([{ layer: 'a,"b"', voice: "step", clipMs: 5 }]);
    expect(csv.split("\n")[0]).toBe("layer,voice,clipMs");
    expect(csv).toContain('"a,""b"""');
  });

  it("Feature: foley-booth, Property 10: WAV header and length", () => {
    // **Validates: Requirements 13.5, 13.6, 13.9**
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3000 }),
        fc.integer({ min: 1, max: 2 }),
        (d, channels) => {
          const frames = exportFrames(d);
          expect(frames).toBe(Math.max(1, Math.round(d * 48)));
          const wav = encodeWav(
            Array.from({ length: channels }, () => new Float32Array(frames)),
            48000,
          );
          const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
          const tag = (o: number) =>
            String.fromCharCode(...wav.subarray(o, o + 4));
          const dataBytes = frames * channels * 3;
          expect(tag(0)).toBe("RIFF");
          expect(tag(8)).toBe("WAVE");
          expect(tag(12)).toBe("fmt ");
          expect(tag(36)).toBe("data");
          expect(v.getUint16(20, true)).toBe(1);
          expect(v.getUint16(22, true)).toBe(channels);
          expect(v.getUint32(24, true)).toBe(48000);
          expect(v.getUint16(34, true)).toBe(24);
          expect(v.getUint32(40, true)).toBe(dataBytes);
          expect(v.getUint32(4, true)).toBe(36 + dataBytes);
          expect(wav.byteLength).toBe(44 + dataBytes);
        },
      ),
      pbtParams(),
    );
  });

  it("encodes 24-bit little-endian samples and clamps out-of-range input", () => {
    const wav = encodeWav([Float32Array.of(1, -1, 5, 0)], 48000);
    const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const s24 = (o: number) => (v.getInt8(o + 2) << 16) | v.getUint16(o, true);
    expect(s24(44)).toBe(0x7fffff);
    expect(s24(47)).toBeLessThanOrEqual(-0x7fffff);
    expect(s24(50)).toBe(0x7fffff);
    expect(s24(53)).toBe(0);
  });

  it("exportFrames(8000) is 384000", () => {
    expect(exportFrames(8000)).toBe(384000);
    expect(exportFrames(0)).toBe(1);
  });
});
