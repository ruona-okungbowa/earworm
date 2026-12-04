import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EarwormEvent, EventSource, Ms } from "@earworm/core";
import type { Synth, TapSource } from "@earworm/browser";
import { COUNT_STEP_MS, type PictureSource } from "foley-booth/logic";
import {
  VIDEO_DECODE_REASON,
  VIDEO_TOO_LONG_REASON,
  VIDEO_TYPE_REASON,
  createBooth,
  loadVideoSource,
  type BoothKit,
} from "foley-booth/runtime";
import { Stage } from "foley-booth/ui";

// Validates: Requirements 12.1, 12.9, 12.10
function setup() {
  let nowMs: Ms = 1_000;
  let frame: (() => void) | null = null;
  let emit: (e: EarwormEvent) => void = () => undefined;
  const kit: BoothKit = {
    engine: { now: () => nowMs },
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
        subscribe(l) {
          emit = l;
          return () => undefined;
        },
        subscribeErrors: () => () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
      return { synth, tap };
    },
  };
  const booth = createBooth({
    kit,
    inputMode: "tap",
    raf: (cb) => ((frame = cb), 1),
    cancelRaf: () => void (frame = null),
    spaceGuard: { on: () => undefined, release: () => undefined },
  });
  const advanceTo = (t: Ms) => {
    nowMs = t;
    const f = frame;
    frame = null;
    f?.();
  };
  const tapAt = (timestamp: Ms) =>
    emit({
      type: "onset",
      timestamp,
      source: "tap",
    } as unknown as EarwormEvent);
  return { booth, advanceTo, tapAt };
}

const video = (durationMs: number): PictureSource => ({
  kind: "video",
  objectUrl: "blob:test",
  durationMs,
});

describe("foley-booth picture source", () => {
  it("swaps directly when no layer holds Hits and revokes the previous video", () => {
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);
    const { booth } = setup();
    booth.start("tap");
    const v = video(3_000);
    expect(booth.setPicture(v)).toBe(true);
    expect(booth.getSnapshot().picture).toBe(v);
    expect(booth.setPicture({ kind: "scene" })).toBe(true);
    expect(revoke).toHaveBeenCalledWith("blob:test");
    revoke.mockRestore();
  });

  it("ends a Pass at the video's duration and asks to confirm before clearing Hits", () => {
    const { booth, advanceTo, tapAt } = setup();
    booth.start("tap");
    booth.setPicture(video(3_000));
    booth.record("footsteps");
    const passStart = 1_000 + 3 * COUNT_STEP_MS;
    advanceTo(passStart + 10);
    tapAt(passStart + 500);
    advanceTo(passStart + 2_999);
    expect(booth.getSnapshot().phase).toBe("pass");
    advanceTo(passStart + 3_000);
    const s = booth.getSnapshot();
    expect(s.phase).toBe("idle");
    expect(s.store[0]!.hits).toEqual([500]);

    const scene: PictureSource = { kind: "scene" };
    expect(booth.setPicture(scene)).toBe(false);
    expect(booth.getSnapshot().picture.kind).toBe("video");
    expect(booth.getSnapshot().store[0]!.hits).toEqual([500]);
    expect(booth.setPicture(scene, true)).toBe(true);
    const after = booth.getSnapshot();
    expect(after.picture).toBe(scene);
    expect(after.store.every((l) => l.hits.length === 0)).toBe(true);
    expect(after.store.length).toBe(s.store.length);
  });
});

// Validates: Requirements 12.2, 12.4, 12.5, 12.6, 12.7, 12.9, 12.10
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.restoreAllMocks());

/** Stands in for the probe element; metadata events fire from the src setter. */
function fakeProbe(outcome: { durationSeconds: number } | "error") {
  const real = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
    if (tag !== "video") return real(tag);
    const v: Record<string, unknown> = {
      duration: outcome === "error" ? NaN : outcome.durationSeconds,
      removeAttribute: () => undefined,
      load: () => undefined,
    };
    Object.defineProperty(v, "src", {
      set() {
        queueMicrotask(() => {
          const h = outcome === "error" ? v["onerror"] : v["onloadedmetadata"];
          (h as (() => void) | null)?.();
        });
      },
    });
    return v as unknown as HTMLVideoElement;
  }) as typeof document.createElement);
}

describe("foley-booth loadVideoSource", () => {
  const mp4 = () =>
    new File([new Uint8Array(8)], "clip.mp4", { type: "video/mp4" });

  it("makes no object URL for a wrong type and gives the type reason", async () => {
    const create = vi.spyOn(URL, "createObjectURL");
    await expect(
      loadVideoSource(new File(["x"], "a.png", { type: "image/png" })),
    ).rejects.toThrow(VIDEO_TYPE_REASON);
    expect(create).not.toHaveBeenCalled();
  });

  it("falls back to the extension when the type is empty (.mov)", async () => {
    fakeProbe({ durationSeconds: 2 });
    const s = await loadVideoSource(new File(["x"], "a.MOV", { type: "" }));
    expect(s).toMatchObject({ kind: "video", durationMs: 2_000 });
    releaseUrl(s);
  });

  it("makes one object URL per accepted file and keeps it", async () => {
    fakeProbe({ durationSeconds: 3.25 });
    const create = vi.spyOn(URL, "createObjectURL");
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const s = await loadVideoSource(mp4());
    expect(create).toHaveBeenCalledTimes(1);
    expect(revoke).not.toHaveBeenCalled();
    expect(s).toMatchObject({ kind: "video", durationMs: 3_250 });
    releaseUrl(s);
  });

  it("revokes the URL when the video is over the limit", async () => {
    fakeProbe({ durationSeconds: 121 });
    const create = vi.spyOn(URL, "createObjectURL");
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    await expect(loadVideoSource(mp4())).rejects.toThrow(VIDEO_TOO_LONG_REASON);
    expect(create).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith(create.mock.results[0]!.value);
  });

  it("revokes the URL and gives the decode reason for an unplayable file (real Chromium probe)", async () => {
    const create = vi.spyOn(URL, "createObjectURL");
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    await expect(loadVideoSource(mp4())).rejects.toThrow(VIDEO_DECODE_REASON);
    expect(revoke).toHaveBeenCalledWith(create.mock.results[0]!.value);
  });

  it("keeps the Scene when a file is rejected", async () => {
    const { booth } = setup();
    booth.start("tap");
    await loadVideoSource(
      new File(["x"], "a.txt", { type: "text/plain" }),
    ).catch(() => undefined);
    expect(booth.getSnapshot().picture.kind).toBe("scene");
  });
});

function releaseUrl(s: PictureSource) {
  if (s.kind === "video") URL.revokeObjectURL(s.objectUrl);
}

describe("foley-booth video drift correction", () => {
  it("corrects the video only past 40 ms and never moves a Hit", async () => {
    const { booth, advanceTo, tapAt } = setup();
    booth.start("tap");
    booth.record("footsteps");
    const passStart = 1_000 + 3 * COUNT_STEP_MS;
    advanceTo(passStart + 10);
    tapAt(passStart + 500);
    advanceTo(passStart + 600);
    const hitsBefore = structuredClone(
      booth.getSnapshot().store.map((l) => l.hits),
    );

    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const picture: PictureSource = {
      kind: "video",
      objectUrl: "blob:x",
      durationMs: 5_000,
    };
    const render = (clipNowMs: number) =>
      act(() =>
        root.render(
          createElement(Stage, {
            clipNowMs,
            svgRef: null,
            picture,
            running: true,
          }),
        ),
      );
    await render(0);
    const el = host.querySelector("video")!;
    let time = 0;
    const sets: number[] = [];
    Object.defineProperty(el, "currentTime", {
      get: () => time,
      set: (t: number) => (sets.push(t), (time = t)),
    });
    el.play = () => Promise.resolve();

    time = 1.0;
    await render(1_040); // exactly 40 ms off: no correction
    expect(sets).toEqual([]);
    await render(1_041); // 41 ms off: corrected
    expect(sets).toEqual([1.041]);
    time = 2.0;
    await render(1_960); // 40 ms behind: no correction
    expect(sets).toEqual([1.041]);
    await render(2_100); // 100 ms ahead: corrected
    expect(sets).toEqual([1.041, 2.1]);

    expect(booth.getSnapshot().store.map((l) => l.hits)).toEqual(hitsBefore);
    await act(() => root.unmount());
    host.remove();
  });
});
