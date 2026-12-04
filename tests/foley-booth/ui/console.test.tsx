// **Validates: Requirements 8.1, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 11.4, 11.8, 13.3, 14.2, 14.8**
import { act, createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import type { Synth, TapSource } from "@earworm/browser";
import { ConsoleView } from "foley-booth/ui";
import { createBooth, type BoothKit } from "foley-booth/runtime";
import {
  BUILT_IN_SCENE_MS,
  COUNT_STEP_MS,
  formatTimecode,
  MAX_LAYERS,
} from "foley-booth/logic";
import { PALETTE } from "foley-booth/story";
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
  const kit: BoothKit = {
    engine: { now: () => now },
    gate: { wrap: (s) => s },
    capture: {
      subscribe: () => () => undefined,
      start: async () => undefined,
      stop: async () => undefined,
    },
    createPlayback() {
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
    exporter: async () => [],
  });
  booth.start("tap");
  const at = async (ms: number) => {
    now = ms;
    await act(async () => {
      const f = frame;
      frame = null;
      f?.();
    });
  };
  return { booth, at, scheduled };
}

async function mount() {
  const f = fakeBooth();
  const host = await render(
    createElement(ConsoleView, {
      booth: f.booth,
      svgRef: { current: null },
      previewer: { preview: () => undefined },
    }),
  );
  return { ...f, host };
}

const nameOf = (el: Element): string => {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  if (el instanceof HTMLButtonElement) return el.textContent?.trim() ?? "";
  return el.closest("label")?.textContent?.trim() ?? "";
};

const button = (name: string) => {
  const b = [...document.querySelectorAll("button")].find(
    (x) => x.textContent === name || x.getAttribute("aria-label") === name,
  );
  if (!b) throw new Error(`no button "${name}"`);
  return b;
};

const expectNamed = (root: ParentNode) => {
  const controls = root.querySelectorAll("button, select, input");
  expect(controls.length).toBeGreaterThan(0);
  for (const c of controls) expect(nameOf(c), c.outerHTML).not.toBe("");
};

const layers = (f: {
  booth: { getSnapshot(): { store: readonly unknown[] } };
}) =>
  f.booth.getSnapshot().store as ReadonlyArray<{
    id: string;
    name: string;
    voice: string;
    hits: readonly number[];
  }>;

describe("Console", () => {
  it("runs the whole session with the keyboard alone", async () => {
    const f = await mount();
    let clock = 1_000;
    const pass = async (tapAtClipMs: number) => {
      await userEvent.keyboard("r");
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

    // record each layer
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard(String(i + 1));
      await pass(1_000 + i * 500);
    }
    expect(layers(f).map((l) => l.hits)).toEqual([[1_000], [1_500], [2_000]]);

    // add a layer: Enter opens the menu, Enter chooses the first voice
    button("Add layer").focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");
    expect(layers(f).length).toBe(4);
    expect(f.booth.getSnapshot().armedLayerId).toBe(layers(f)[3]!.id);
    expect(f.host.textContent).toContain("4 of 8");
    await pass(3_000);
    expect(layers(f).map((l) => l.hits.length)).toEqual([1, 1, 1, 1]);

    // replay with no control focused
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard(" ");
    expect(f.booth.getSnapshot().phase).toBe("replay");
    expect(f.scheduled.length).toBeGreaterThanOrEqual(4);
    clock += 60_000;
    await f.at(clock);
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Record armed layer"),
    );

    // change a voice: hits keep their clip time
    const flat = PALETTE.flatMap((g) => g.voices);
    const press = flat[1] === layers(f)[0]!.voice ? 2 : 1;
    button(`Options for ${layers(f)[0]!.name}`).focus();
    await userEvent.keyboard("{Enter}{Tab}{Enter}");
    await userEvent.keyboard("{ArrowDown}".repeat(press) + "{Enter}");
    expect(layers(f)[0]!.voice).toBe(flat[press]);
    expect(layers(f)[0]!.hits).toEqual([1_000]);

    // delete the second layer
    const second = layers(f)[1]!;
    button(`Options for ${second.name}`).focus();
    await userEvent.keyboard("{Enter}{Tab}{Tab}{Enter}");
    expect(layers(f).map((l) => l.id)).not.toContain(second.id);
    expect(layers(f).map((l) => l.hits)).toEqual([[1_000], [2_000], [3_000]]);

    // redo layer 1 at a new time
    await userEvent.keyboard("1");
    await pass(4_000);
    expect(layers(f)[0]!.hits).toEqual([4_000]);

    // clear all asks first, then empties the hits and keeps the layers
    button("Clear all").focus();
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement?.textContent).toBe("Cancel");
    await userEvent.keyboard("{Tab}{Enter}");
    expect(layers(f).length).toBe(3);
    expect(layers(f).every((l) => l.hits.length === 0)).toBe(true);

    // open the Export dialog, then close it with Esc
    button("Export").focus();
    await userEvent.keyboard("{Enter}");
    expect(
      document.querySelector('[role="dialog"][aria-label="Export"]'),
    ).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("shows the timecode as mm:ss.mmm over the clip length", async () => {
    const f = await mount();
    const timer = () =>
      f.host.querySelector('[role="timer"]')!.textContent!.replace(/\s+/g, " ");
    const total = formatTimecode(BUILT_IN_SCENE_MS);
    expect(total).toMatch(/^\d{2}:\d{2}\.\d{3}$/);
    expect(timer()).toBe(`00:00.000 / ${total}`);

    await userEvent.keyboard("r");
    await f.at(1_010);
    expect(timer()).toBe(`00:00.000 / ${total}`); // count-in shows zero
    await f.at(1_000 + 3 * COUNT_STEP_MS + 1_234);
    expect(timer()).toBe(`00:01.234 / ${total}`);
  });

  it("disables Add layer at 8 of 8 and Delete layer at one layer", async () => {
    const f = await mount();
    act(() => {
      while (layers(f).length < MAX_LAYERS)
        f.booth.addLayer(PALETTE[0]!.voices[0]!);
    });
    await vi.waitFor(() => expect(f.host.textContent).toContain("8 of 8"));
    expect((button("Add layer") as HTMLButtonElement).disabled).toBe(true);

    act(() => {
      while (layers(f).length > 1) f.booth.deleteLayer(layers(f)[0]!.id);
    });
    await vi.waitFor(() => expect(f.host.textContent).toContain("1 of 8"));
    button(`Options for ${layers(f)[0]!.name}`).focus();
    await userEvent.keyboard("{Enter}");
    const del = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Delete layer",
    ) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
  });

  it("R and digits work, but a text field keeps them as text", async () => {
    const f = await mount();
    const input = document.createElement("input");
    input.type = "text";
    f.host.append(input);
    input.focus();
    await userEvent.keyboard("r2 ");
    expect(input.value).toBe("r2 ");
    expect(f.booth.getSnapshot().phase).toBe("idle");
    expect(f.booth.getSnapshot().armedLayerId).toBe(layers(f)[0]!.id);

    input.blur();
    await userEvent.keyboard("2");
    expect(f.booth.getSnapshot().armedLayerId).toBe(layers(f)[1]!.id);
    await userEvent.keyboard("r");
    expect(f.booth.getSnapshot().phase).toBe("countIn");
  });

  it("disables Keep the video's own audio for the built-in scene", async () => {
    const f = await mount();
    button("Export").focus();
    await userEvent.keyboard("{Enter}");
    const keep = [...document.querySelectorAll("label")]
      .find((l) => l.textContent?.includes("Keep the video's own audio"))!
      .querySelector("input")!;
    expect(keep.disabled).toBe(true);
    expect(keep.checked).toBe(false);
    expectNamed(document.querySelector('[role="dialog"]')!);
    expect(f.host).toBeTruthy();
  });

  it("names the layer count in the Clear all confirmation", async () => {
    const f = await mount();
    button("Clear all").focus();
    await userEvent.keyboard("{Enter}");
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      "Remove all hits from 3 layers?",
    );
    await userEvent.keyboard("{Escape}");
    act(() => {
      f.booth.addLayer(PALETTE[0]!.voices[0]!);
    });
    button("Clear all").focus();
    await userEvent.keyboard("{Enter}");
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(
      "Remove all hits from 4 layers?",
    );
  });

  it("gives every control an accessible name, menus included", async () => {
    const f = await mount();
    expectNamed(f.host);
    button("Add layer").focus();
    await userEvent.keyboard("{Enter}");
    expectNamed(document.body);
    await userEvent.keyboard("{Escape}");
    button(`Options for ${layers(f)[0]!.name}`).focus();
    await userEvent.keyboard("{Enter}");
    expectNamed(f.host);
  });
});
