// **Validates: Requirements 3.1, 3.3, 8.1, 8.4, 8.5**
import { act, createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import type { Synth, TapSource } from "@earworm/browser";
import { App, ConsoleView } from "foley-booth/ui";
import { createBooth, type BoothKit } from "foley-booth/runtime";
import { BUILT_IN_SCENE_MS, COUNT_STEP_MS } from "foley-booth/logic";
import { render, unmount } from "../../helpers/react";

afterEach(async () => {
  await unmount();
  vi.restoreAllMocks();
});

/** Fake clock and animation frame; Space keydowns become onsets stamped with the fake clock. */
function fakeBooth() {
  let now = 1_000;
  let frame: (() => void) | null = null;
  const scheduled: number[] = [];
  let syntheses = 0;
  const kit: BoothKit = {
    engine: { now: () => now },
    gate: { wrap: (s) => s },
    capture: {
      subscribe: () => () => undefined,
      start: async () => undefined,
      stop: async () => undefined,
    },
    createPlayback() {
      syntheses++;
      const synth: Synth = {
        schedule: async (_v, atMs) => {
          scheduled.push(atMs);
          return { startMs: atMs, endMs: atMs + 1 };
        },
        registerVoice: () => undefined,
        stop: () => undefined,
      };
      const listeners = new Set<(e: never) => void>();
      const onKey = (e: KeyboardEvent) => {
        if (e.code === "Space" && !e.repeat)
          listeners.forEach((l) =>
            l({ type: "onset", timestamp: now } as never),
          );
      };
      const tap = {
        subscribe: (l: (e: never) => void) => {
          listeners.add(l);
          return () => void listeners.delete(l);
        },
        subscribeErrors: () => () => undefined,
        start: () => window.addEventListener("keydown", onKey),
        stop: () => window.removeEventListener("keydown", onKey),
      } as unknown as TapSource;
      return { synth, tap };
    },
  };
  const booth = createBooth({
    kit,
    inputMode: "tap",
    raf: (cb) => {
      frame = cb;
      return 1;
    },
    cancelRaf: () => {
      frame = null;
    },
  });
  booth.start("tap");
  /** Moves the fake clock to `ms` and runs one animation frame. */
  const at = async (ms: number) => {
    now = ms;
    await act(async () => {
      const f = frame;
      frame = null;
      f?.();
    });
  };
  return { booth, at, now: () => now, scheduled, syntheses: () => syntheses };
}

const counts = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="img"][aria-label$=" hits"]')].map((e) =>
    Number(/: (\d+) hits$/.exec(e.getAttribute("aria-label")!)![1]),
  );

const nameOf = (el: Element): string => {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  if (el instanceof HTMLButtonElement) return el.textContent?.trim() ?? "";
  return el.closest("label")?.textContent?.trim() ?? "";
};

describe("Booth keyboard-only flow", () => {
  it("starts in Tap_Mode from the setup screen with Enter alone", async () => {
    await render(createElement(App));
    expect(document.activeElement?.textContent).toBe("Use microphone");
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement?.textContent).toBe("Use Space or tap");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Record armed layer"),
    );
  });

  it("records each layer, plays, redoes one layer and clears all with the keyboard only", async () => {
    const f = fakeBooth();
    const host = await render(
      createElement(ConsoleView, {
        booth: f.booth,
        svgRef: { current: null },
        previewer: { preview: () => undefined },
      }),
    );
    const armed = () =>
      [...host.querySelectorAll('button[aria-label^="Arm "]')].map(
        (b) => b.getAttribute("aria-pressed") === "true",
      );
    expect(armed().length).toBe(3);

    // every control has a non-empty accessible name
    const controls = host.querySelectorAll("button, select, input");
    expect(controls.length).toBeGreaterThan(0);
    for (const c of controls) expect(nameOf(c)).not.toBe("");

    let clock = 1_000;
    const pass = async (tapAtClipMs: number) => {
      await userEvent.keyboard("r"); // R starts a Pass on the armed layer
      await f.at(clock + 10);
      const start = clock + 3 * COUNT_STEP_MS;
      await f.at(start + tapAtClipMs);
      await userEvent.keyboard(" ");
      await f.at(start + BUILT_IN_SCENE_MS + 1);
      clock = start + BUILT_IN_SCENE_MS + 1;
      await vi.waitFor(() =>
        expect(document.activeElement?.textContent).toBe("Record armed layer"),
      );
    };

    expect(document.activeElement?.textContent).toBe("Record armed layer");
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard(String(i + 1)); // digits arm that layer
      expect(armed()[i]).toBe(true);
      await pass(1_000 + i * 500);
      expect(counts(host)[i]).toBe(1);
    }
    expect(counts(host)).toEqual([1, 1, 1]);

    // Space plays only when no control has focus: one schedule per hit
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard(" ");
    expect(f.booth.getSnapshot().phase).toBe("replay");
    expect(f.scheduled.length).toBeGreaterThanOrEqual(3);
    clock += 60_000;
    await f.at(clock);
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Record armed layer"),
    );

    // redo the second layer: its hit count stays 1 at the new time
    await userEvent.keyboard("2");
    await pass(2_000);
    expect(counts(host)).toEqual([1, 1, 1]);
    expect(f.booth.getSnapshot().store[1]!.hits[0]).toBe(2_000);

    // Clear all asks first; Enter on Cancel keeps the hits, Tab then Enter confirms
    const clear = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Clear all",
    )!;
    clear.focus();
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement?.textContent).toBe("Cancel");
    await userEvent.keyboard("{Tab}{Enter}");
    expect(counts(host)).toEqual([0, 0, 0]);
  });
});
