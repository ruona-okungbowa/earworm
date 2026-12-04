import { describe, expect } from "vitest";
import { createReplaySource } from "@earworm/core";
import type { Ms } from "@earworm/core";
import { acceptHit, BUILT_IN_SCENE_MS } from "foley-booth/logic";
import {
  fixtureTest,
  loadManifest,
  runFixtureByName,
} from "../../helpers/fixtures.js";

const CASES: readonly [name: string, hits: number][] = [
  ["knock-3-even", 3],
  ["clap-8", 8],
  ["fan", 0],
  ["quiet-room", 0],
];

describe("Foley Booth recorded fixtures", () => {
  const manifest = loadManifest();

  for (const [name, expected] of CASES) {
    const entry = manifest.fixtures.find((f) => f.name === name);
    if (!entry) throw new Error(`${name} is not listed in manifest.json`);

    fixtureTest(entry, `${name}: ${expected} accepted Hit(s)`, () => {
      const events = runFixtureByName(name).events.filter(
        (e) => e.type === "onset",
      );
      const source = createReplaySource({ version: 1, events });
      let hits: readonly Ms[] = [];
      source.subscribe((e) => {
        hits = acceptHit(hits, e.timestamp, 0, BUILT_IN_SCENE_MS);
      });
      source.advance(BUILT_IN_SCENE_MS);
      expect(hits).toHaveLength(expected);
    });
  }
});
