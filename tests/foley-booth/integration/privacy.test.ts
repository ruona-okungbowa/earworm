import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventSource, Ms } from "@earworm/core";
import type { LayerStore, PictureSource } from "foley-booth/logic";
import {
  createBooth,
  loadVideoSource,
  renderExport,
  type BoothKit,
  type ExportFile,
  type ExportOptions,
} from "foley-booth/runtime";

// Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6
// The static source scan lives in tests/foley-booth/logic/privacy.test.ts. This file runs the
// export and video import paths with every network and storage API stubbed to throw.

vi.mock("@earworm/browser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@earworm/browser")>()),
  createAudioEngine: (ctx: unknown) => ({ ctx }),
  createSynth: () => ({
    registerVoice: () => undefined,
    stop: () => undefined,
    schedule: async (_v: string, atMs: Ms) => ({
      startMs: atMs,
      endMs: atMs + 1,
    }),
  }),
}));

class FakeOfflineAudioContext {
  constructor(
    public channels: number,
    public length: number,
    public sampleRate: number,
  ) {}
  async startRendering() {
    return {
      numberOfChannels: this.channels,
      getChannelData: () => new Float32Array(this.length),
    };
  }
}

const used: string[] = [];
const trap = (name: string) => () => {
  used.push(name);
  throw new Error(`${name} must not be used`);
};
const trapObject = (name: string, methods: string[]) =>
  Object.fromEntries(methods.map((m) => [m, trap(`${name}.${m}`)]));

const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
function stubPrivacyApis() {
  vi.stubGlobal("fetch", trap("fetch"));
  vi.stubGlobal("XMLHttpRequest", trap("XMLHttpRequest"));
  vi.stubGlobal("SpeechRecognition", trap("SpeechRecognition"));
  vi.stubGlobal("webkitSpeechRecognition", trap("webkitSpeechRecognition"));
  const storage = ["getItem", "setItem", "removeItem", "clear", "key"];
  vi.stubGlobal("localStorage", trapObject("localStorage", storage));
  vi.stubGlobal("sessionStorage", trapObject("sessionStorage", storage));
  vi.stubGlobal(
    "indexedDB",
    trapObject("indexedDB", ["open", "deleteDatabase"]),
  );
  vi.stubGlobal(
    "caches",
    trapObject("caches", ["open", "match", "has", "delete", "keys"]),
  );
  Object.defineProperty(document, "cookie", {
    configurable: true,
    get: trap("document.cookie get"),
    set: trap("document.cookie set"),
  });
}
function restorePrivacyApis() {
  vi.unstubAllGlobals();
  delete (document as { cookie?: unknown }).cookie;
  if (cookie) Object.defineProperty(Document.prototype, "cookie", cookie);
}
afterEach(() => {
  restorePrivacyApis();
  vi.restoreAllMocks();
  used.length = 0;
});

const store: LayerStore = [
  { id: "a", name: "Footsteps", voice: "step", hits: [100, 400] },
  { id: "b", name: "Door", voice: "slam", hits: [250] },
];
const scene: PictureSource = { kind: "scene" };
const opts = (format: ExportOptions["format"]): ExportOptions => ({
  format,
  finishedVoices: true,
  keepVideoAudio: false,
  fileName: "take",
});

/** Stands in for the probe element; metadata events fire from the src setter. */
function fakeProbe(durationSeconds: number) {
  const real = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
    if (tag !== "video") return real(tag);
    const v: Record<string, unknown> = {
      duration: durationSeconds,
      removeAttribute: () => undefined,
      load: () => undefined,
    };
    Object.defineProperty(v, "src", {
      set() {
        queueMicrotask(() => (v["onloadedmetadata"] as () => void)?.());
      },
    });
    return v as unknown as HTMLVideoElement;
  }) as typeof document.createElement);
}

/** True when a typed array, ArrayBuffer, AudioBuffer or Blob hangs anywhere off the value. */
function holdsSampleData(root: unknown): boolean {
  const seen = new Set<unknown>();
  const walk = (v: unknown): boolean => {
    if (typeof v !== "object" || v === null || seen.has(v)) return false;
    seen.add(v);
    if (
      ArrayBuffer.isView(v) ||
      v instanceof ArrayBuffer ||
      v instanceof Blob ||
      (typeof AudioBuffer !== "undefined" && v instanceof AudioBuffer)
    )
      return true;
    return Object.values(v).some(walk);
  };
  return walk(root);
}

describe("foley-booth privacy at runtime", () => {
  it("runs every export format and a video import without touching a network or storage API", async () => {
    vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);
    fakeProbe(2);
    stubPrivacyApis();
    let source: PictureSource | undefined;
    try {
      for (const format of ["mix", "stems", "cues"] as const)
        await renderExport(store, 600, scene, opts(format));
      source = await loadVideoSource(
        new File([new Uint8Array(8)], "clip.mp4", { type: "video/mp4" }),
      );
    } finally {
      restorePrivacyApis();
    }
    expect(used).toEqual([]);
    expect(source).toMatchObject({ kind: "video", durationMs: 2_000 });
    if (source?.kind === "video") URL.revokeObjectURL(source.objectUrl);
  });

  it("exports through the Booth with the stubs in place and retains no sample buffer", async () => {
    vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);
    const kit: BoothKit = {
      engine: { now: () => performance.now() },
      gate: { wrap: (s: EventSource) => s },
      capture: {
        subscribe: () => () => undefined,
        start: async () => undefined,
        stop: async () => undefined,
      },
      createPlayback: () => {
        throw new Error("no playback in this test");
      },
    };
    const download = vi.fn<(f: ExportFile) => void>();
    const booth = createBooth({
      kit,
      inputMode: "tap",
      download,
      spaceGuard: { on: () => undefined, release: () => undefined },
    });
    booth.start("tap");
    stubPrivacyApis();
    try {
      booth.startExport(opts("stems"));
      await vi.waitFor(() => expect(booth.getSnapshot().phase).toBe("idle"));
    } finally {
      restorePrivacyApis();
    }
    expect(used).toEqual([]);
    expect(download).toHaveBeenCalledTimes(booth.getSnapshot().store.length);
    expect(holdsSampleData(booth.getSnapshot())).toBe(false);
  });
});
