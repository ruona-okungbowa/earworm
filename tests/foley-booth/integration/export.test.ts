import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventSource } from "@earworm/core";
import type { Ms } from "@earworm/core";
import {
  exportFrames,
  planSchedule,
  type LayerStore,
  type PictureSource,
} from "foley-booth/logic";
import {
  createBooth,
  downloadFile,
  installStopHandlers,
  renderExport,
  type BoothKit,
  type ExportFile,
  type ExportOptions,
} from "foley-booth/runtime";

type Call = { voice: string; atMs: Ms };
interface FakeCtx {
  channels: number;
  length: number;
  sampleRate: number;
  calls: Call[];
}

// The fake Synth and engine record every schedule call on the context they were built for.
vi.mock("@earworm/browser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@earworm/browser")>()),
  createAudioEngine: (ctx: unknown) => ({ ctx }),
  createSynth: (engine: { ctx: FakeCtx }) => ({
    registerVoice: () => undefined,
    stop: () => undefined,
    schedule: async (voice: string, atMs: Ms) => {
      engine.ctx.calls.push({ voice, atMs });
      return { startMs: atMs, endMs: atMs + 1 };
    },
  }),
}));

// Validates: Requirements 6.6, 13.4, 13.5, 13.6, 13.7, 13.8, 13.11, 13.12, 13.13, 13.15
const contexts: FakeCtx[] = [];
let renderError: Error | null = null;

class FakeOfflineAudioContext implements FakeCtx {
  calls: Call[] = [];
  constructor(
    public channels: number,
    public length: number,
    public sampleRate: number,
  ) {
    contexts.push(this);
  }
  async startRendering() {
    if (renderError) throw renderError;
    return {
      numberOfChannels: this.channels,
      getChannelData: () => new Float32Array(this.length),
    };
  }
}

let supported = new Set<string>();
const recorders: FakeMediaRecorder[] = [];
class FakeMediaRecorder {
  static isTypeSupported = (t: string) => supported.has(t);
  state: "inactive" | "recording" = "inactive";
  stoppedAt: number | null = null;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(
    _s: MediaStream,
    public options: { mimeType: string },
  ) {
    recorders.push(this);
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.stoppedAt = performance.now();
    this.ondataavailable?.({ data: new Blob([new Uint8Array(16)]) });
    queueMicrotask(() => this.onstop?.());
  }
}

// The live context only needs a clock that runs in real time and a stream destination.
class FakeLiveAudioContext {
  get currentTime() {
    return performance.now() / 1000;
  }
  resume = async () => undefined;
  close = async () => undefined;
  createMediaStreamDestination = () => ({ stream: new MediaStream() });
  createBufferSource = () => ({
    connect: () => undefined,
    start: () => undefined,
    buffer: null,
  });
}

beforeEach(() => {
  contexts.length = 0;
  recorders.length = 0;
  renderError = null;
  supported = new Set();
  vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);
  vi.stubGlobal("AudioContext", FakeLiveAudioContext);
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (document as { visibilityState?: unknown }).visibilityState;
});

const store: LayerStore = [
  { id: "a", name: "Footsteps", voice: "step", hits: [100, 400] },
  { id: "b", name: "Door/Slam", voice: "slam", hits: [250] },
  { id: "c", name: "Creak", voice: "creak", hits: [] },
];
const scene: PictureSource = { kind: "scene" };
const D: Ms = 600;
const opts = (
  format: ExportOptions["format"],
  finishedVoices = true,
): ExportOptions => ({
  format,
  finishedVoices,
  keepVideoAudio: false,
  fileName: "take",
});
const run = (o: ExportOptions, d: Ms = D, cancelled?: () => boolean) =>
  renderExport(store, d, scene, o, undefined, cancelled);
const pairs = (cs: Call[]) => cs.map((c) => [c.voice, c.atMs]);
const planPairs = (mode: "taps" | "finished") =>
  planSchedule(store, 0, mode).map((s) => [s.voice, s.atMs]);

async function wavHeader(f: ExportFile) {
  const v = new DataView(await f.blob.arrayBuffer());
  return {
    bytes: v.byteLength,
    sampleRate: v.getUint32(24, true),
    bits: v.getUint16(34, true),
  };
}

describe("foley-booth export rendering", () => {
  it("mix schedules planSchedule(store, 0, finished) times and writes a 48 kHz 24-bit WAV of exportFrames(D) frames", async () => {
    const files = await run(opts("mix"));
    expect(files.map((f) => f.fileName)).toEqual(["take.wav"]);
    expect(contexts).toHaveLength(1);
    expect(pairs(contexts[0]!.calls)).toEqual(planPairs("finished"));
    expect(contexts[0]).toMatchObject({
      sampleRate: 48000,
      length: exportFrames(D),
    });
    expect(await wavHeader(files[0]!)).toEqual({
      bytes: 44 + exportFrames(D) * 2 * 3,
      sampleRate: 48000,
      bits: 24,
    });
  });

  it("Finished voices off renders every Hit as click at the same times", async () => {
    await run(opts("mix", false));
    expect(pairs(contexts[0]!.calls)).toEqual(planPairs("taps"));
    expect(contexts[0]!.calls.every((c) => c.voice === "click")).toBe(true);
    expect(contexts[0]!.calls).toHaveLength(3);
  });

  it("stems yield one 48 kHz 24-bit WAV per layer, each scheduling only that layer's Hits", async () => {
    const files = await run(opts("stems"));
    expect(files).toHaveLength(store.length);
    expect(new Set(files.map((f) => f.fileName)).size).toBe(store.length);
    expect(files.every((f) => f.fileName.endsWith(".wav"))).toBe(true);
    expect(contexts.map((c) => pairs(c.calls))).toEqual([
      [
        ["step", 100],
        ["step", 400],
      ],
      [["slam", 250]],
      [],
    ]);
    for (const f of files)
      expect(await wavHeader(f)).toEqual({
        bytes: 44 + exportFrames(D) * 6,
        sampleRate: 48000,
        bits: 24,
      });
  });

  it("cues render no audio and keep every clip time", async () => {
    const files = await run(opts("cues"));
    expect(contexts).toHaveLength(0);
    expect(files.map((f) => f.fileName)).toEqual(["take.csv"]);
    const rows = (await files[0]!.blob.text()).split("\n").slice(1);
    expect(rows.map((r) => Number(r.split(",").at(-1)))).toEqual([
      100, 250, 400,
    ]);
  });

  it.each([
    ["video/mp4", ["video/mp4", "video/webm"], "take.mp4"],
    ["video/webm", ["video/webm"], "take.webm"],
  ])(
    "video records %s when isTypeSupported allows it",
    async (mime, ok, name) => {
      supported = new Set(ok);
      const files = await run(opts("video"), 200);
      expect(recorders[0]!.options.mimeType).toBe(mime);
      expect(files.map((f) => f.fileName)).toEqual([name]);
      expect(files[0]!.blob.type).toBe(mime);
      expect(pairs(contexts[0]!.calls)).toEqual(planPairs("finished"));
    },
  );

  it.each([
    ["video", "Video with Foley"],
    ["mix", "Foley mix"],
    ["stems", "Stems"],
  ] as const)(
    "a %s failure names the format and the cause",
    async (format, name) => {
      renderError = new Error("boom");
      await expect(run(opts(format), 200)).rejects.toMatchObject({
        code: "export-failed",
        message: `Could not export ${name}: boom`,
      });
    },
  );

  it("downloadFile hands the blob to a temporary anchor named for the file", () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("take.wav");
        expect(this.href).toMatch(/^blob:/);
      });
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    downloadFile({ blob: new Blob(["x"]), fileName: "take.wav" });
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledTimes(1);
  });
});

function boothSetup() {
  const kit: BoothKit = {
    engine: { now: () => performance.now() },
    gate: { wrap: (s: EventSource) => s },
    capture: {
      subscribe: () => () => undefined,
      start: async () => undefined,
      stop: async () => undefined,
    },
    createPlayback: () => {
      throw new Error("no playback in export tests");
    },
  };
  const download = vi.fn<(f: ExportFile) => void>();
  const booth = createBooth({
    kit,
    inputMode: "tap",
    download,
    spaceGuard: { on: () => undefined, release: () => undefined },
  });
  const uninstall = installStopHandlers(
    window,
    document,
    booth.stopAll,
    () => booth.getSnapshot().phase,
  );
  booth.start("tap");
  return { booth, download, uninstall };
}

const hideTab = () => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "hidden",
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("foley-booth booth export", () => {
  it("exports, downloads each file and reports the name and size", async () => {
    const { booth, download, uninstall } = boothSetup();
    const storeBefore = booth.getSnapshot().store;
    booth.startExport(opts("stems"));
    expect(booth.getSnapshot().phase).toBe("exporting");
    await vi.waitFor(() => expect(booth.getSnapshot().phase).toBe("idle"));
    uninstall();
    expect(download).toHaveBeenCalledTimes(3);
    expect(booth.getSnapshot().message).toMatch(/^Exported .* \u00b7 \d/);
    expect(booth.getSnapshot().store).toBe(storeBefore);
  });

  it("a failure sets a status line naming the format and leaves the store unchanged", async () => {
    renderError = new Error("boom");
    const { booth, download, uninstall } = boothSetup();
    const storeBefore = booth.getSnapshot().store;
    booth.startExport(opts("mix"));
    await vi.waitFor(() => expect(booth.getSnapshot().phase).toBe("idle"));
    uninstall();
    expect(booth.getSnapshot().message).toBe(
      "Could not export Foley mix: boom",
    );
    expect(booth.getSnapshot().exportProgress).toBeNull();
    expect(booth.getSnapshot().store).toBe(storeBefore);
    expect(download).not.toHaveBeenCalled();
  });

  const stoppers: Array<[string, (b: ReturnType<typeof boothSetup>) => void]> =
    [
      ["Cancel", (t) => t.booth.cancelExport()],
      ["a hidden tab", () => hideTab()],
    ];
  for (const [name, trigger] of stoppers) {
    it(`${name} during a video export stops the recorder within 100 ms and offers no download`, async () => {
      supported = new Set(["video/webm"]);
      const t = boothSetup();
      const storeBefore = t.booth.getSnapshot().store;
      t.booth.startExport(opts("video"));
      await vi.waitFor(() => expect(recorders[0]?.state).toBe("recording"));
      const at = performance.now();

      trigger(t);

      expect(t.booth.getSnapshot().phase).toBe("idle");
      await vi.waitFor(() => expect(recorders[0]!.stoppedAt).not.toBeNull());
      expect(recorders[0]!.stoppedAt! - at).toBeLessThanOrEqual(100);
      await new Promise((r) => setTimeout(r, 100));
      t.uninstall();
      expect(t.download).not.toHaveBeenCalled();
      expect(t.booth.getSnapshot().message).toBe("Export cancelled.");
      expect(t.booth.getSnapshot().store).toBe(storeBefore);
    });
  }
});
