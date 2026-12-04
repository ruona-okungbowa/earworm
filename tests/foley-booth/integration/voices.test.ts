import { describe, expect, it } from "vitest";
import type { VoiceBuilder } from "@earworm/browser";
import { VOICE_RECIPES } from "foley-booth/story";
import { buildVoice, registerFoleyVoices } from "foley-booth/runtime";

// Validates: Requirements 7.4, 9.4
describe("registerFoleyVoices", () => {
  it("registers all 12 voices, each builder reporting its recipe's duration", () => {
    const builders = new Map<string, VoiceBuilder>();
    registerFoleyVoices({ registerVoice: (name, b) => builders.set(name, b) });
    expect([...builders.keys()].sort()).toEqual(
      VOICE_RECIPES.map((r) => r.name).sort(),
    );
    expect(builders.size).toBe(12);

    const ctx = new OfflineAudioContext(1, 44100, 44100);
    for (const r of VOICE_RECIPES) {
      const params = { startSec: 0, gain: 1 } as never;
      expect(
        builders.get(r.name)!(ctx, params, ctx.destination).durationMs,
      ).toBe(r.durationMs);
      expect(buildVoice(r)(ctx, params, ctx.destination).durationMs).toBe(
        r.durationMs,
      );
    }
  });
});
