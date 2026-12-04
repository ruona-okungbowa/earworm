import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { defaultStore } from "foley-booth/logic";
import {
  CAPTIONS,
  PALETTE,
  VOICE_LABEL,
  VOICE_RECIPES,
} from "foley-booth/story";

const IDS = [
  "step",
  "step-stone",
  "step-gravel",
  "creak",
  "slam",
  "latch",
  "knock",
  "rustle-coat",
  "clink-glass",
  "keys-jingle",
  "hiss-candle",
  "gust-draught",
];

const recipe = (name: string) => VOICE_RECIPES.find((r) => r.name === name);
const names = VOICE_RECIPES.map((r) => r.name);

describe("voice recipes", () => {
  // Validates: Requirements 9.4, 9.5, 9.7
  it("has all 12 voice ids", () => {
    expect([...names].sort()).toEqual([...IDS].sort());
  });

  it("uses existing voices in defaultStore()", () => {
    for (const l of defaultStore()) expect(recipe(l.voice)).toBeDefined();
  });

  it("keeps creak under 400 ms", () => {
    expect(recipe("creak")!.durationMs).toBeLessThan(400);
  });

  it("ends every recipe layer within its durationMs", () => {
    for (const r of VOICE_RECIPES) {
      for (const l of r.layers) {
        expect(l.env.attackMs + l.env.decayMs).toBeLessThanOrEqual(
          r.durationMs,
        );
        if (l.kind === "osc") {
          for (const [at] of l.hz) expect(at).toBeLessThanOrEqual(r.durationMs);
        }
      }
    }
  });
});

describe("palette", () => {
  // Validates: Requirements 9.7
  it("has the four groups with their voices in display order", () => {
    expect(PALETTE.map((g) => g.group)).toEqual([
      "Feet",
      "Doors",
      "Objects",
      "Room",
    ]);
    expect(PALETTE.map((g) => g.voices)).toEqual([
      ["step", "step-stone", "step-gravel"],
      ["creak", "slam", "latch", "knock"],
      ["rustle-coat", "clink-glass", "keys-jingle"],
      ["hiss-candle", "gust-draught"],
    ]);
  });

  it("lists every VOICE_RECIPES id exactly once", () => {
    const ids = PALETTE.flatMap((g) => g.voices);
    expect([...ids].sort()).toEqual([...names].sort());
  });

  // Validates: Requirements 5.5, 9.5
  it("gives every voice a caption and a label", () => {
    for (const id of IDS) {
      expect((CAPTIONS as Record<string, string>)[id]?.length).toBeGreaterThan(
        0,
      );
      expect(
        (VOICE_LABEL as Record<string, string>)[id]?.length,
      ).toBeGreaterThan(0);
    }
  });
});

describe("determinism scan", () => {
  // Validates: Requirements 9.6, 10.1
  const root = fileURLToPath(
    new URL("../../../apps/foley-booth/src/", import.meta.url),
  );
  const files = ["logic", "story"].flatMap((d) =>
    (readdirSync(join(root, d), { recursive: true }) as string[])
      .filter((f) => f.endsWith(".ts"))
      .map((f) => join(root, d, f)),
  );

  it("finds source files to scan", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(["Date.now", "performance.now", "currentTime", "Math.random"])(
    "has no %s in src/logic or src/story",
    (token) => {
      const hits = files.filter((f) => readFileSync(f, "utf8").includes(token));
      expect(hits).toEqual([]);
    },
  );

  // Validates: Requirements 7.4
  it("ships no audio or video files under src/", () => {
    const all = readdirSync(root, { recursive: true }) as string[];
    expect(all.filter((f) => /\.(mp3|wav|ogg|mp4|webm|mov)$/i.test(f))).toEqual(
      [],
    );
  });
});
