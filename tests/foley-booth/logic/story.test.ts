import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LAYER_VOICE, VOICE_RECIPES } from "foley-booth/story";

const recipe = (name: string) => VOICE_RECIPES.find((r) => r.name === name);

describe("voice recipes", () => {
  // Validates: Requirements 9.4, 9.5
  it("has step, creak and slam", () => {
    for (const name of ["step", "creak", "slam"]) expect(recipe(name)).toBeDefined();
  });

  it("maps every layer to an existing voice", () => {
    for (const v of Object.values(LAYER_VOICE)) expect(recipe(v)).toBeDefined();
  });

  it("keeps creak under 400 ms", () => {
    expect(recipe("creak")!.durationMs).toBeLessThan(400);
  });

  it("ends every recipe layer within its durationMs", () => {
    for (const r of VOICE_RECIPES) {
      for (const l of r.layers) {
        expect(l.env.attackMs + l.env.decayMs).toBeLessThanOrEqual(r.durationMs);
        if (l.kind === "osc") {
          for (const [at] of l.hz) expect(at).toBeLessThanOrEqual(r.durationMs);
        }
      }
    }
  });
});

describe("determinism scan", () => {
  // Validates: Requirements 9.6, 10.1
  const root = fileURLToPath(new URL("../../../apps/foley-booth/src/", import.meta.url));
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
});
