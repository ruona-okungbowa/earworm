import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type { EventSource } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import {
  createBooth,
  createSpaceGuard,
  type Booth,
  type BoothKit,
} from "foley-booth/runtime";

// Validates: Requirements 8.2, 8.3, 8.4
const kit: BoothKit = {
  engine: { now: () => 1_000 },
  gate: { wrap: (s: EventSource) => s },
  capture: {
    subscribe: () => () => undefined,
    start: async () => undefined,
    stop: async () => undefined,
  },
  createPlayback() {
    const synth: Synth = {
      schedule: async (_v, atMs) => ({ startMs: atMs, endMs: atMs + 1 }),
      registerVoice: () => undefined,
      stop: () => undefined,
    };
    const tap: TapSource = {
      subscribe: () => () => undefined,
      subscribeErrors: () => () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
    return { synth, tap };
  },
};

let booth: Booth;
let button: HTMLButtonElement;
let clicks = 0;
let tapKeys: string[] = [];
const onKey = (e: KeyboardEvent) => void tapKeys.push(e.type + ":" + e.code);

function mount() {
  clicks = 0;
  tapKeys = [];
  button = document.createElement("button");
  button.textContent = "Arm";
  button.addEventListener("click", () => void clicks++);
  document.body.append(button);
  button.focus();
  // Stands in for the tap source: it listens on window in the bubble phase.
  window.addEventListener("keydown", onKey);
  booth = createBooth({
    kit,
    inputMode: "tap",
    raf: () => 1,
    cancelRaf: () => undefined,
    spaceGuard: createSpaceGuard(window),
  });
  booth.start("tap");
  return booth;
}

afterEach(() => {
  // Drop a guard a test left installed, so it cannot block the next test.
  booth.stopAll();
  window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space" }));
  window.removeEventListener("keydown", onKey);
  button.remove();
});

describe("foley-booth Space guard", () => {
  it("does not click a focused button on Space while a pass runs, and the tap still sees it", async () => {
    const booth = mount();
    booth.record("footsteps");
    await userEvent.keyboard(" ");
    expect(clicks).toBe(0);
    expect(tapKeys).toContain("keydown:Space");
  });

  it("keeps blocking the keyup of the Space that ends the pass, then lets Space and Enter activate when idle", async () => {
    const booth = mount();
    booth.record("footsteps");
    await userEvent.keyboard("{Space>}"); // held
    booth.stopAll();
    await userEvent.keyboard("{/Space}");
    expect(clicks).toBe(0);

    await userEvent.keyboard(" ");
    expect(clicks).toBe(1);
    await userEvent.keyboard("{Enter}");
    expect(clicks).toBe(2);
  });

  it("activates the button with Space and Enter when no pass has run", async () => {
    mount();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{Enter}");
    expect(clicks).toBe(2);
  });
});
