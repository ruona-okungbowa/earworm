# Design Document

## Overview

Foley Booth (`apps/foley-booth/`, Vite + React) lets the user tap a desk or Space against a silent 8 s scene, one layer at a time, then replays the scene with synthesised sounds at the exact performed times. The app never moves a Hit: `clipMs = timestamp - passStartMs` is stored, planned and scheduled as is.

Layers follow the do-as-i-do split: `logic/` is pure (no DOM, no clock, no `@earworm/browser`, no React), `runtime/` talks to the kit and the DOM, `ui/` is React, `story/` holds the scene and voice data. No change under `packages/`, no new dependency.

### Decisions

| ID  | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Rationale                                                                                                                                                                                                                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | One pure `LayerStore` of `readonly number[]` per layer, replaced immutably                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Layer independence and discard are structural (P2)                                                                                                                                                                              |
| D2  | Voices are data in `story/`, built by one interpreter in `runtime/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Req 9.6 keeps voice data in `story/`; tests check the data in Node                                                                                                                                                              |
| D3  | Fresh `Synth` and fresh `TapSource` per pass or replay; one shared `Gate`, `engine`, `store`                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `Synth.stop()` and `TapSource.stop()` are final (verified below)                                                                                                                                                                |
| D4  | Capture runs only during setup and passes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Mic is closed in idle and replay, so nothing can re-enter the store                                                                                                                                                             |
| D5  | Caption and pulse come from `liveCues(store, clipNowMs)`, called each animation frame with `engine.now()`                                                                                                                                                                                                                                                                                                                                                                                                                                      | Req 5.3: no timers                                                                                                                                                                                                              |
| D6  | Count-in is 3 steps of 700 ms, so `passStartMs = countInStartMs + 2100`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Mic start (worklet load) finishes inside the count-in; Hits with `clipMs < 0` are dropped by the bounds rule                                                                                                                    |
| D7  | `LayerStore` is `readonly Layer[]` of `{ id: LayerId, name, voice, hits: readonly Ms[] }`, `LayerId = string`, `MAX_LAYERS = 8`; `addLayer`, `deleteLayer`, `setVoice`, `commitPass` are pure, immutable functions in `logic/layer-store.ts`                                                                                                                                                                                                                                                                                                   | Req 11 needs ordered layers with name/voice/count, arming by position, add up to 8, delete down to 1; `setVoice` must not touch `hits` (Req 11.6)                                                                               |
| D8  | 12 voice recipes in `story/voices.ts` (`VOICE_RECIPES`) plus a `PALETTE` of 4 groups in `story/`; `registerFoleyVoices(synth)` registers all 12; captions per voice in `story/captions.ts`                                                                                                                                                                                                                                                                                                                                                     | Req 9.4, 9.7, 11.2 need the full palette grouped for the Add-layer/voice menus, each previewable and captioned (Req 5.5)                                                                                                        |
| D9  | Picture source is a union `{ kind: "scene" } \| { kind: "video", objectUrl, durationMs, fps? }` held by the runtime; Scene duration comes from the picture source and replaces the fixed `SCENE_DURATION_MS` in pass end and `planSchedule`; the `<video>` is muted, started with the replay, and resynced to `clipMs / 1000` only when drift exceeds 40 ms; Hits never change; the object URL is revoked when the video is replaced or on unload                                                                                              | Req 12.2, 12.4, 12.5, 12.9, 12.10; keeps timing performer-driven even when the picture is a video (correcting the picture, never the Hit)                                                                                       |
| D10 | Export renders offline with a second, throwaway `AudioEngine`/`Synth`/`Gate` wrapping a fresh `OfflineAudioContext`, `registerFoleyVoices`, one `synth.schedule` per `planSchedule` entry at `replayStartMs = 0`, then `startRendering()`; pure `logic/export.ts` holds `formatCueList`/`parseCueList` and `encodeWav`; video export renders the buffer offline first, then plays it in real time through a _live_ `AudioContext`'s `MediaStreamAudioDestinationNode` while `MediaRecorder` captures that stream plus `canvas.captureStream()` | Req 13.5, 13.6, 13.8, 13.9, 13.10, 13.14; see the kit-fact correction below — `MediaStreamAudioDestinationNode` does not exist on `OfflineAudioContext`, so video export needs a live context in addition to the offline render |
| D11 | UI is replaced by the console layout from the wireframes: `Toolbar`, `Viewer` (+ `CaptionStrip`), `Inspector`, `Timeline` (`TrackHeader`, `Lane`, `Ruler`, `Playhead`), `AddLayerMenu`, `VoiceMenu`, `StartDialog`, `InputSetup`, `ExportDialog`, `StatusBar`, styled from `docs/foley-booth-v2/Booth.dc.html` and sibling screens                                                                                                                                                                                                             | Req 14 (console layout), Req 11.2/11.10 (menus), Req 12.1 (import entry points), Req 13.1–13.3 (export dialog)                                                                                                                  |

## Kit facts verified from source

Source read: `packages/{core,browser,ui}/src`.

1. **Space on a focused button.** `createTapSource` calls `event.preventDefault()` only when `tapStep` returns `handled: true`: keydown that starts a hold or repeats a key hold, and keyup that ends a key hold. It does not cover (a) a Space keydown while a pointer hold is active, (b) a Space keyup whose keydown came before `tap.start()`, (c) a Space keyup after `tap.stop()` (listeners are removed), (d) text inputs, which it ignores on purpose. Cases (a) to (c) would click a focused button. **Fallback in the app:** a `spaceGuard` (runtime) adds capture-phase `keydown` and `keyup` listeners on `window` that call `preventDefault()` for `code === "Space"` unless the target is an input, textarea, select or contenteditable. It is installed at count-in start and removed on the first Space `keyup` after the pass ends or stops. It does not stop propagation, so the tap source still sees the event (Req 8.2).
2. **Finality.** `createSynth().stop()` sets `stopped = true` for good; later `schedule` rejects with `synth-stopped`. `TapSource.stop()` sets `state.stopped`, and `start()` returns at once if stopped. `CapturePipeline` can start again after `stop()`. **Decision:** `createPlayback()` builds `createSynth(engine, { gate })` and calls `registerFoleyVoices(synth)` (loops over `VOICE_RECIPES`, `synth.registerVoice(name, buildVoice(recipe))`) every pass or replay. `registerVoice` is per instance, so re-registering is required. Built-in `click` needs no registration.
3. **Stop timing.** `tap.stop()` and `synth.stop()` are synchronous. `synth.stop()` ramps gain to 0 in 40 ms and stops sources by 50 ms. `capture.stop()` is async but, once state is `running`, only awaits a settled promise, then releases the stream and worklet in the same microtask chain. If capture is still `starting`, `stop()` waits for the start to settle. The app therefore unsubscribes its input listeners synchronously (no Hit can be added after the key press) and calls `void capture.stop()`. Limit: a pending permission prompt cannot be cancelled by the kit; permission is obtained in setup, so a pass never opens a prompt.
4. **MicCheck.** Props: `capture: CapturePipeline`, `tap: TapSource`, `calibrator: Calibrator`, `store: CalibrationStore`, `onSourceChange(source: EventSource)`. It starts capture itself on "Enable microphone", shows a raw error code in `role="alert"` (for example `permission-denied`), and shows its own tap button only when permission is `denied`. It cannot render a friendly, non-error denial. **Fallback:** the app calls `capture.start()` first (after the privacy text, on a button press). On `permission-denied`, `no-device` or `canUseMic() === false` it switches to Tap_Mode and shows its own friendly line (`role="status"`, no error styling) and never mounts MicCheck. On success it mounts MicCheck (its `capture.start()` returns the running promise), for noise floor and latency. MicCheck's `tap` is a setup-only `TapSource`; `onSourceChange` means the user chose tap, so the app stops that tap and switches mode.
5. **Click voice.** `click` exists in `voices.ts` (`builtInVoices`: knock, click, tone, kick, snare, hat, bass, bell), 20 ms.
6. **Latency.** `createCapturePipeline(engine, { gate, calibration: store })` shifts mic Events by `-latencyMs` via `shiftEvent`. Tap Events are not shifted. The app adds no correction (Req 4.6).
7. **`synth.schedule` clamps.** `startMs = max(atMs, engine.now())`, so a sound scheduled in the past plays late. The 150 ms Lookahead leaves room for the synchronous scheduling loop; `schedule` builds nodes synchronously.
8. **`createAudioEngine` accepts any `BaseAudioContext`.** `packages/browser/src/engine.ts`: `createAudioEngine(ctx?: BaseAudioContext)` stores whatever is passed and otherwise lazily builds a real `AudioContext`. `OfflineAudioContext extends BaseAudioContext`, so `createAudioEngine(new OfflineAudioContext(...))` type-checks and `engine.now()` reads `context.currentTime * 1000` on it like any other context. This is the basis for D10's offline render.
9. **`createSynth` and `registerVoice`/`schedule` are context-agnostic.** `packages/browser/src/synth.ts`: `createSynth(engine, { gate })` only calls `engine.context`, `ctx.createGain()`, `gain.connect(ctx.destination)` and reads `engine.now()`; none of this is specific to a live `AudioContext`, so it works unchanged against an `OfflineAudioContext`. `registerVoice(name, builder)` stores a `VoiceBuilder` in a `Map`, so `registerFoleyVoices(synth)` can just loop and call it per fresh `Synth` (same pattern as D2's `registerFoleyVoices`, confirmed in `voice-interpreter.ts` usage). `schedule(voice, atMs, opts)` is `async` only in its return type (a `Promise`); the node graph is built synchronously, and `startMs = max(atMs, engine.now())` means scheduling every entry at `atMs >= 0` against a fresh offline engine whose `now()` starts at 0 schedules them at their exact `atMs` (`packages/browser/src/synth.ts:84`).
10. **`createGate` takes no context.** `packages/browser/src/gate.ts`: `createGate(opts?: GateOptions)` returns `Result<Gate>`; nothing in it touches `BaseAudioContext`, so the same `Gate` factory is reused for the offline render with `hasCalibration: () => true` (no tail inflation needed, since there is no live mic to gate).
11. **The built-in `click` voice exists and is 20 ms.** `packages/browser/src/voices.ts`: `click: VoiceBuilder` is in `builtInVoices`, confirming Req 13.15 ("Finished voices" off renders every Hit with `click`) needs no new voice.
12. **`OfflineAudioContext` has no `MediaStreamAudioDestinationNode` and no `audioWorklet` capture path.** `createMediaStreamDestination()` and live output are properties of `AudioContext`, not `BaseAudioContext` or `OfflineAudioContext` (confirmed against `engine.ts`'s `BaseAudioContext` typing and `capture.ts`'s explicit `engine.context as AudioContext` cast at `packages/browser/src/capture.ts:97` before calling `ctx.createMediaStreamSource`/`ctx.audioWorklet.addModule`, which only compiles because `capture.ts` itself casts). **Correction to the plan:** video export cannot record `MediaRecorder` straight off the `OfflineAudioContext`'s render. D10 is written so the WAV/PCM buffer is rendered offline first (`startRendering()` on the `OfflineAudioContext`), then played back through a second, separate live `AudioContext`'s `createMediaStreamDestination()` node (via an `AudioBufferSourceNode`, not through `Synth`) while `MediaRecorder` captures that stream merged with `canvas.captureStream()`. No kit code changes; this only affects `apps/foley-booth/src/runtime/export.ts`.
13. **`AudioBufferSourceNode` and `MediaStreamAudioDestinationNode` need no kit change.** Both are standard Web Audio nodes created directly off the live `AudioContext` (`ctx.createBufferSource()`, `ctx.createMediaStreamDestination()`), used only in `runtime/export.ts`, never inside `packages/`.

### Gate usage (Req 2.8)

The Gate is created once with `createGate({ hasCalibration })`, mode stays `ignore-synth` (the default) and is never set to `off`. Input is `gate.wrap(source)`.

- **Record pass:** the app schedules no sound, so there are no Gate windows. The Gate is idle.
- **Replay:** `synth.schedule` adds a window per sound (no `ungated` option is used). The app also holds no capture or tap subscription during replay (D4), so nothing can enter the store. Both guards apply.
- **Setup:** the calibrator's clicks use its own windows.

Suggested change to Req 2.8: "WHILE a replay is running, THE Foley_Booth SHALL subscribe to no input source, SHALL schedule every sound gated, and SHALL keep the Gate mode `ignore-synth`."

## Architecture

`story` data and `logic` pure functions feed `runtime` (kit, booth state machine, stop handlers, voice interpreter, export, picture source), which feeds `ui`. The UI reads a snapshot built from `engine.now()` each animation frame.

Pass: `onset` Event → `acceptHit` → pass buffer → at `now - passStartMs >= D`, `commitPass`. Replay: `replayStartMs = now + 150` → `planSchedule` → one `synth.schedule(voice, atMs)` per entry. The stage draws `sceneFrame(engine.now() - startMs)` each animation frame for the Built_In_Scene, or sets the `<video>` element's `currentTime` for an Imported_Video (D9). Export: `planSchedule(store, 0, mode)` → offline render (D10) → WAV/CSV/MP4 or WebM, handed to the browser as a download.

### Layout

```
apps/foley-booth/
  package.json  tsconfig.json  vite.config.ts  index.html
  src/logic/    constants.ts types.ts clip.ts layer-store.ts schedule-plan.ts
                scene-frame.ts cues.ts count-in.ts export.ts index.ts
  src/story/    scene.ts voices.ts palette.ts captions.ts index.ts
  src/runtime/  kit.ts booth.ts pass.ts playback.ts stop.ts voice-interpreter.ts
                picture-source.ts export.ts index.ts
  src/ui/       main.tsx App.tsx StartDialog.tsx InputSetup.tsx Toolbar.tsx
                Viewer.tsx CaptionStrip.tsx Inspector.tsx Timeline.tsx
                TrackHeader.tsx Lane.tsx Ruler.tsx Playhead.tsx AddLayerMenu.tsx
                VoiceMenu.tsx ExportDialog.tsx StatusBar.tsx index.ts
```

`package.json`, `tsconfig.json`, `vite.config.ts` copy do-as-i-do (`exports` for `./logic`, `./story`, `./runtime`, `./ui` pointing at source `.ts`; same dependencies and versions; `typecheck` script). `.dependency-cruiser.js`: widen the two do-as-i-do rules from `apps/do-as-i-do/` to `apps/(do-as-i-do|foley-booth)/`. `.kiro/steering/foley-booth.md` carries the statements of Req 10.5.

## Components and Interfaces

All times are `Ms` on the Audio_Clock. Logic functions take time as a parameter.

### `logic/constants.ts`, `logic/types.ts`

```ts
export const BUILT_IN_SCENE_MS = 8000; // D for the Built_In_Scene only
export const MAX_IMPORTED_VIDEO_MS = 120_000;
export const LOOKAHEAD_MS = 150;
export const COUNT_STEP_MS = 700; // 3-2-1
export const CAPTION_MS = 600; // caption visible after its Hit
export const PULSE_MS = 250;
export const MAX_LAYERS = 8;
export type LayerId = string; // v2: opaque id, not a fixed union (D7)
export type MonitorMode = "silent" | "taps" | "finished";
export interface Layer {
  readonly id: LayerId;
  readonly name: string;
  readonly voice: string;
  readonly hits: readonly Ms[]; // clip times, ascending
}
export type LayerStore = readonly Layer[]; // 1 to MAX_LAYERS, order is display and arming order
export interface ScheduledSound {
  layer: LayerId;
  voice: string;
  atMs: Ms;
}
```

`D` (the Scene's duration) is no longer a single constant: `BUILT_IN_SCENE_MS` is the Built_In_Scene's own duration, and `pictureDurationMs(source)` (`logic/picture.ts` — pure, takes the `PictureSource` union) returns `BUILT_IN_SCENE_MS` for `{ kind: "scene" }` or `source.durationMs` for `{ kind: "video", ... }`. Pass end and `planSchedule` take this `durationMs` as a parameter, never a constant, matching the "pure functions take time as a parameter" rule.

### `logic/clip.ts`

```ts
export const clipMs = (timestamp: Ms, passStartMs: Ms): Ms =>
  timestamp - passStartMs;
/** Appends the clip time when 0 <= clip < durationMs, else returns `hits` unchanged. No debounce. */
export function acceptHit(
  hits: readonly Ms[],
  timestamp: Ms,
  passStartMs: Ms,
  durationMs: Ms,
): readonly Ms[];
```

It takes a timestamp, not an Event, so the source cannot matter (P4). The runtime passes only `type === "onset"` Events.

### `logic/layer-store.ts`

```ts
/** Footsteps (`step`), Door creak (`creak`), Door slam (`slam`); Footsteps armed (Req 11.1). */
export function defaultStore(): LayerStore;
/** Replaces one layer's `hits` with `hits` sorted ascending (stable, numeric). Other layers' arrays are untouched. */
export function commitPass(
  s: LayerStore,
  layerId: LayerId,
  hits: readonly Ms[],
): LayerStore;
/** Clears every layer's `hits` to `[]`. Keeps every layer, its id, name and voice, and the store's order. */
export function clearAll(s: LayerStore): LayerStore;
/** Appends a layer with `voice`, no hits, and a name from `VOICE_LABEL[voice]` or the voice id.
 *  No-op (returns `s` unchanged) if `s.length >= MAX_LAYERS` (Req 11.4). */
export function addLayer(s: LayerStore, voice: string, id: LayerId): LayerStore;
/** Removes the layer with `layerId`. No-op if it is the only layer (Req 11.8). Other layers' hits are untouched. */
export function deleteLayer(s: LayerStore, layerId: LayerId): LayerStore;
/** Replaces one layer's `voice`. Leaves that layer's `hits` and every other layer untouched (Req 11.6). */
export function setVoice(
  s: LayerStore,
  layerId: LayerId,
  voice: string,
): LayerStore;
/** Index of the armed layer after a delete at `deletedIndex`: same index if one now
 *  occupies it, else the last index (Req 11.7). Pure index arithmetic, no store mutation. */
export function armedIndexAfterDelete(
  length: number,
  deletedIndex: number,
): number;
```

A discarded pass never calls `commitPass`, so the store is unchanged (Req 3.2, 6.4). `addLayer`, `deleteLayer` and `setVoice` each leave every layer other than the one named untouched, by construction (map/filter over the array, never a per-element rebuild) — this is Property 2 generalised to the full layer-editing surface (Req 3, 11).

### `logic/schedule-plan.ts`

```ts
export const replayStartFor = (nowMs: Ms): Ms => nowMs + LOOKAHEAD_MS;
/** silent: []. taps: every Hit with voice "click". finished: each Hit with its layer's own voice.
 *  atMs = replayStartMs + clipMs with no rounding. Sorted by atMs, ties in store order (Req 2, 13.8). */
export function planSchedule(
  s: LayerStore,
  replayStartMs: Ms,
  mode: MonitorMode,
): ScheduledSound[];
```

Voice per layer is `layer.voice`, read directly from the `Layer` record (D7): v1's fixed `LAYER_VOICE` map is gone now that voice is per-layer and user-editable (Req 11.6). Export reuses this same function with `replayStartMs = 0` (Req 13.8, D10), so `planSchedule` is the one source of truth for "when does a Hit's sound start" across replay and every export format.

### `logic/cues.ts` (captions and pulses)

```ts
export interface Cue {
  layer: LayerId;
  caption: string;
  hitMs: Ms;
  pulse: number; /* 1 to 0 */
}
/** Cues whose Hit satisfies hitMs <= clipNowMs < hitMs + CAPTION_MS. `pulse` = max(0, 1 - age / PULSE_MS). */
export function liveCues(s: LayerStore, clipNowMs: Ms): Cue[];
```

Pass, replay and Finished all call it with `clipNow = engine.now() - startMs`. During a pass the store argument is `commitPass(store, layer, passBuffer)` so the live pass and the committed layers share one path. In `silent` mode the UI skips it.

### `logic/count-in.ts`

```ts
/** 3, 2, 1, or null once the count has finished or before it starts. */
export function countInStep(nowMs: Ms, countInStartMs: Ms): 3 | 2 | 1 | null;
```

### `logic/export.ts`

Pure formatting and encoding, no Web Audio, no DOM, no clock.

```ts
export interface CueRow {
  layer: string;
  voice: string;
  clipMs: Ms;
}
/** CSV with header `layer,voice,clipMs` and one row per Hit, in `planSchedule`
 *  order with `replayStartMs = 0`. Fields are quoted per RFC 4180 (so a layer
 *  name holding a comma, quote or newline round-trips). Named to match
 *  Req 13.14 / Property 9; `cueRows(store)` is the thin adapter from `LayerStore` to
 *  `CueRow[]` via `planSchedule(store, 0, "finished")`. */
export function formatCueList(rows: readonly CueRow[]): string;
/** Inverse of `formatCueList`. `parseCueList(formatCueList(rows))` deep-equals `rows`. */
export function parseCueList(csv: string): CueRow[];
export const cueRows = (s: LayerStore): CueRow[] =>
  planSchedule(s, 0, "finished").map((e) => ({
    layer: nameOf(s, e.layer),
    voice: e.voice,
    clipMs: e.atMs,
  }));
/** channels: one Float32Array per channel, same length, samples in [-1, 1].
 *  Writes a 44-byte RIFF/WAVE header plus 24-bit little-endian PCM data.
 *  frameCount = channels[0].length; dataBytes = frameCount * channels.length * 3. */
export function encodeWav(
  channels: readonly Float32Array[],
  sampleRate: number,
): Uint8Array;
```

`encodeWav`'s frame count is whatever the caller's rendered buffer holds. The runtime (D10) renders exactly `exportFrames(durationMs) = Math.max(1, Math.round(durationMs * 48))` frames (a pure function in `logic/export.ts`) at 48000 Hz, so every exported WAV holds `round(D * 48)` frames (Property 10). `Math.max(1, …)` guards a `durationMs` below 1/96 ms, because an `OfflineAudioContext` length must be at least 1; this cannot happen for a real Scene.

### `logic/scene-frame.ts` and `story/scene.ts`

`SceneFrame = { figureX (0 to 1), stride (0 to 1), figureVisible, doorAngleDeg (0 to 70), candle (0.4 to 1), candleOut }`. `sceneFrame(clipMs: Ms): SceneFrame` is pure and clamps `clipMs` to `[0, D]`.

`story/scene.ts` exports `SCENE: { durationMs: 8000; steps: number[] (8 footfall times, 500 to 3700); creak: {startMs: 3900, endMs: 5000}; passMs: 5200; slamMs: 6200; candleGuttersMs: 6800 }` and `doorKeyframes: [ms, deg][]`. `sceneFrame` reads only these and `clipMs`. Flicker is `0.7 + 0.2 sin(t/37) + 0.1 sin(t/91)`, no `Math.random`. These times are the picture only; the user may hit anywhere.

### `story/voices.ts`, `story/palette.ts` (data) and `runtime/voice-interpreter.ts`

`VoiceRecipe = { name, durationMs, layers }`. A layer is `{ kind: "osc", wave, hz: [atMs, hz][], env, filter? }` or `{ kind: "noise", env, filter? }`, with `env = { peak, attackMs, decayMs }` and `filter = { type, hz, q? }`. `VOICE_RECIPES` is a readonly list of all 12 (D8), keyed by the ids in Req 9.7.

| Group   | Voice ids                                   |
| ------- | ------------------------------------------- |
| Feet    | `step` (wood), `step-stone`, `step-gravel`  |
| Doors   | `creak`, `slam`, `latch`, `knock`           |
| Objects | `rustle-coat`, `clink-glass`, `keys-jingle` |
| Room    | `hiss-candle`, `gust-draught`               |

| Voice          | Recipe                                                                                                                                                                  | durationMs |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `step`         | sine 110 Hz to 55 Hz over 70 ms, peak 0.6, decay 70 ms. Noise lowpass 600 Hz, peak 0.5, attack 2 ms, decay 60 ms                                                        | 80         |
| `step-stone`   | sine 150 Hz to 70 Hz over 40 ms, peak 0.6, decay 40 ms. Noise highpass 1200 Hz, peak 0.4, attack 1 ms, decay 30 ms                                                      | 60         |
| `step-gravel`  | noise bandpass 1800 Hz Q 0.6, peak 0.5, attack 2 ms, decay 90 ms, plus a second noise highpass 3500 Hz, peak 0.2, decay 50 ms                                           | 100        |
| `creak`        | sawtooth 180, 260 (120 ms), 210 (240 ms), 320 Hz (340 ms), bandpass 900 Hz Q 6, peak 0.35, attack 40 ms, decay 300 ms. Noise highpass 2500 Hz, peak 0.08, same envelope | 360        |
| `slam`         | sine 90 Hz to 32 Hz over 200 ms, peak 0.9, decay 280 ms. Noise lowpass 500 Hz, peak 0.8, attack 1 ms, decay 220 ms. Noise bandpass 1200 Hz Q 1, peak 0.3, decay 60 ms   | 320        |
| `latch`        | sine 2200 Hz to 1400 Hz over 15 ms, peak 0.3, decay 15 ms. Noise highpass 4000 Hz, peak 0.2, decay 10 ms                                                                | 30         |
| `knock`        | sine 180 Hz to 80 Hz over 60 ms, peak 0.7, decay 90 ms. Noise lowpass 700 Hz, peak 0.3, attack 1 ms, decay 40 ms                                                        | 110        |
| `rustle-coat`  | noise bandpass 2000 Hz Q 0.4, peak 0.25, attack 10 ms, decay 180 ms                                                                                                     | 200        |
| `clink-glass`  | sine 2800 Hz, decay 120 ms, peak 0.3, plus sine 4200 Hz, decay 80 ms, peak 0.15 (two inharmonic partials)                                                               | 140        |
| `keys-jingle`  | sine 3000 Hz to 2600 Hz over 20 ms, peak 0.2, decay 90 ms, plus noise highpass 5000 Hz, peak 0.1, decay 70 ms                                                           | 110        |
| `hiss-candle`  | noise bandpass 6000 Hz Q 0.3, peak 0.15, attack 20 ms, decay 300 ms                                                                                                     | 340        |
| `gust-draught` | noise lowpass 400 Hz, peak 0.4, attack 30 ms, decay 400 ms                                                                                                              | 450        |

`story/palette.ts`: `PALETTE: { group: string; voices: string[] }[]` holds the table above for the Add-layer and voice menus (D11), in display order.

`registerFoleyVoices(synth: Synth): void` (runtime, used by both `createPlayback` and the offline export render, D10) loops `VOICE_RECIPES` and calls `synth.registerVoice(name, buildVoice(recipe))` for all 12 — confirmed safe against the kit's per-instance `registerVoice` (kit fact 9).

`buildVoice(recipe): VoiceBuilder` (runtime) creates the nodes with `ctx`, connects to `output`, uses `p.startSec` and `p.gain`, returns `{ durationMs, sources, start() }` where `start()` calls `s.start(p.startSec); s.stop(p.startSec + durationMs / 1000)` on each source, as `voices.ts` in the kit does. Noise uses a fixed-seed buffer cached per context in a `WeakMap`. The kit's helper functions are not exported, so the interpreter holds about 40 lines of its own. `buildVoice` takes only `ctx: BaseAudioContext`, so it runs unchanged against the live context (replay) and the `OfflineAudioContext` (export, kit fact 8/9).

### `runtime/picture-source.ts`

```ts
export type PictureSource =
  | { kind: "scene" }
  | { kind: "video"; objectUrl: string; durationMs: Ms; fps?: number };
/** Validates type (mp4/webm/mov) and duration <= MAX_IMPORTED_VIDEO_MS; probes
 *  duration via a throwaway <video>'s loadedmetadata. Rejects with a reason
 *  string for the status line (Req 12.6, 12.7). Caller creates the objectUrl. */
export function loadVideoSource(file: File): Promise<PictureSource>;
/** Revokes the previous source's objectUrl if it was a video. Call before
 *  replacing or on unload (Req 12.10). */
export function releasePictureSource(s: PictureSource): void;
```

The booth state machine holds the current `PictureSource` beside `store`. Changing it when every layer's `hits` is empty swaps it directly (Req 12.9); otherwise the UI shows a confirm dialog and only calls `clearAll` + swap on confirmation. During a Pass or replay on a video source, the runtime keeps the `<video>` muted (`video.muted = true`), starts it at `replayStartMs`/`passStartMs`, and each animation frame compares `video.currentTime * 1000` to `clipMs`, calling `video.currentTime = clipMs / 1000` only when the difference exceeds 40 ms (Req 12.4, 12.5) — the correction is always to the picture, never to a Hit.

### `runtime/export.ts`

```ts
export interface ExportOptions {
  format: "video" | "mix" | "stems" | "cues";
  finishedVoices: boolean; // false -> every Hit uses "click" (Req 13.15)
  keepVideoAudio: boolean; // ignored unless the Scene is a video (Req 13.3)
  fileName: string;
}
/** Renders one Export_Format. Resolves to { blob, fileName } or rejects with a
 *  KitError-shaped { code, message } naming the format (Req 13.13). Cancellation
 *  is cooperative: the caller holds an AbortController-like token and checks it
 *  between stems / between the per-frame draw loop for video; there is no partial
 *  download on cancel (Req 13.11, 6.6). */
export function renderExport(
  store: LayerStore,
  durationMs: Ms,
  picture: PictureSource,
  opts: ExportOptions,
  onProgress?: (doneMs: Ms, totalMs: Ms) => void,
  cancelled?: () => boolean,
): Promise<{ blob: Blob; fileName: string }>;
```

Mix and stems (D10): build `engine = createAudioEngine(new OfflineAudioContext(2, Math.max(1, Math.round(durationMs * 48)), 48000))`, `gate = createGate({ hasCalibration: () => true }).value`, `synth = createSynth(engine, { gate })`, `registerFoleyVoices(synth)`, then for mix schedule every `planSchedule(store, 0, mode)` entry, for a stem schedule only that layer's entries (one offline render per layer — a fresh `OfflineAudioContext`/`Synth` each time, since `startRendering()` is one-shot per context), each followed by `await ctx.startRendering()` and `encodeWav(buffer.getChannelData(...), 48000)`. `mode` is `"finished"` when `finishedVoices` else `"taps"` (so every Hit renders as `click`, Req 13.15). Cue list calls `formatCueList(cueRows(store))` directly, no audio render.

Video export: render the mix offline first (above), then play that rendered `AudioBuffer` in real time — `liveCtx = new AudioContext()`, `dest = liveCtx.createMediaStreamDestination()`, `src = liveCtx.createBufferSource(); src.buffer = rendered; src.connect(dest)` — while a `requestAnimationFrame` loop draws `sceneFrame`/video frames to a `<canvas>` and `new MediaRecorder(new MediaStream([...canvas.captureStream().getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType })` records it, `mimeType` chosen as `video/mp4` when `MediaRecorder.isTypeSupported("video/mp4")` else `video/webm` (Req 13.4). This needs a live `AudioContext` in addition to the offline one (kit fact 12) — no change to `packages/browser`, confined to `apps/foley-booth/src/runtime/export.ts`. Progress is `elapsedMs` of the real-time playback over `durationMs` (Req 13.10). Cancel stops the `MediaRecorder` and the rAF loop within 100 ms, discards the recorded chunks, and the promise rejects with a `cancelled` reason so the caller shows no download (Req 13.11, 6.6).

Downloads: `const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = fileName; a.click(); URL.revokeObjectURL(url);` (Req 7.6, 13.12).

### `story/captions.ts`

`CAPTIONS: Record<string, string>` keyed by voice id, one entry per `VOICE_RECIPES` voice (all 12, Req 5.5), for example `step: "[footstep]"`, `creak: "[the door creaks]"`, `slam: "[the door slams]"`. `VOICE_LABEL: Record<string, string>` gives the default layer name per voice id, for example `step: "Footsteps"`, `creak: "Door creak"`, `slam: "Door slam"`, `"step-stone": "Footsteps (stone)"`; `addLayer`'s name defaults to `VOICE_LABEL[voice] ?? voice`. `nameOf(store, layerId)` (logic) reads a layer's own `name` field, used for status messages and cue rows instead of a fixed per-id label (Req 11 layers are user-named via their chosen voice, not fixed ids).

### `runtime/kit.ts`

`createSetupKit()` builds engine, gate, calibration store, `capture` (with `gate` and `calibration: store`), a setup-only synth and the calibrator (`createCalibrator({ engine, synth, source: gate.wrap(capture), store, detectors })`). `createPlayback(kit, pointerTarget)` returns a fresh `{ synth, tap }` with voices registered (D3). The `AudioContext` is created and resumed in the first button press (autoplay rule). The setup synth is stopped when the user leaves setup.

### `runtime/booth.ts` state machine

Phases: `setup` to `idle`; `idle` to `countIn` (Record) to `pass` (at `passStartMs`) to `idle` (at `durationMs`, commit); `idle` to `replay` (Play) to `idle` (at `replayStartMs + durationMs`); `idle` to `exporting` (Export) to `idle` (finished, cancelled or failed); `countIn`, `pass`, `replay` and `exporting` go to `idle` on stop/cancel.

State: `{ phase, armedLayerId, passStartMs, replayStartMs, mode, passHits, message, exportProgress }`, with `store` and `picture: PictureSource` held beside it. A single `requestAnimationFrame` loop reads `engine.now()`, advances the phase and publishes a snapshot to React through `useSyncExternalStore`. `durationMs = pictureDurationMs(picture)` is read fresh each time a Pass, replay or export starts (Req 12.2).

- **Layer edits (idle only, Req 11):** `armLayer(id)` sets `armedLayerId` if `id` is in `store`; `addLayer(voice)` calls the pure `addLayer` and arms the new layer (no-op past `MAX_LAYERS`, Req 11.4); `deleteLayer(id)` calls the pure `deleteLayer` and re-arms via `armedIndexAfterDelete` (no-op at 1 layer, Req 11.8); `changeVoice(id, voice)` calls the pure `setVoice`. None of these touch `passHits` or run while `phase !== "idle"`.
- **Scene change (Req 12.9):** `setPicture(next)` calls `releasePictureSource(picture)` on the previous video source, then swaps directly if every layer's `hits` is empty, else the UI asks for confirmation first and only then calls `clearAll(store)` plus the swap.
- **Export (Req 13):** `startExport(opts)` sets `phase = "exporting"`, calls `renderExport(store, durationMs, picture, opts, onProgress, () => cancelRequested)`; `cancelExport()` sets `cancelRequested = true` (checked by `renderExport`'s cooperative loop, kit fact 12) and the real-time `MediaRecorder` path is also told to stop directly so the 100 ms bound holds (Req 13.11) even though the pure `OfflineAudioContext` render itself cannot be aborted (see Error Handling).

- **Record(layer = armedLayerId):** `playback = createPlayback`, `spaceGuard.on()`, mic mode: `capture.start()` (failure: friendly tap fallback, back to idle), subscribe `gate.wrap(source)` filtering `type === "onset"`, `countInStartMs = now`, `passStartMs = now + 3 * COUNT_STEP_MS`. Each onset: `passHits = acceptHit(passHits, e.timestamp, passStartMs, durationMs)`.
- **Pass end:** unsubscribe, `tap.stop()`, `void capture.stop()`, `store = commitPass(store, armedLayerId, passHits)`, `playback.synth.stop()` (nothing was scheduled; keeps the lifecycle the same).
- **Play(mode):** `playback = createPlayback`, `replayStartMs = replayStartFor(now)`, `plan = planSchedule(store, replayStartMs, mode)`, then for each entry `playback.synth.schedule(voice, atMs).catch(e => message = "Could not play " + nameOf(store, layer))`. The loop does not stop on a rejection (Req 2.6). A fresh plan and Synth per press (Req 2.5). No input is subscribed. If `picture.kind === "video"`, the `<video>` starts muted alongside and is corrected per D9.
- **stopAll():** synchronous and idempotent. Order: set phase `idle` and discard `passHits`; unsubscribe input; `tap.stop()`; `synth.stop()`; cancel the animation frame; `spaceGuard.release()`; `void capture.stop().catch(report)`; if `phase` was `exporting`, also stop the `MediaRecorder` (or mark the render `cancelled`) within the same call so the export path meets the 100 ms bound (Req 6.6, 13.11). Capture teardown is not awaited, so the user-visible stop is bounded by the synth ramp (about 50 ms).

### `runtime/stop.ts`

`installStopHandlers(win, doc, stopAll)` adds `keydown` for `key === "Escape"` (while `phase !== idle`) and `visibilitychange` when `doc.visibilityState === "hidden"`, both calling `stopAll`. Handlers live in the runtime, installed once per app, removed on unmount. The tap source's own `visibilitychange` blur handling is harmless.

### `ui/` (console layout, D11)

Styled from `docs/foley-booth-v2/Booth.dc.html` and the sibling `.dc.html` screens: dark console palette `#151617`/`#1E1F22`/`#0B0B0C` backgrounds, `#E8E8E6` primary / `#A3A6AB` secondary text, `#3A3D42`/`#6E7279` borders, `#5BA8F5` for selection/active state (Play active, checked radios, selected voice, Export primary button), `#FF5A3C` for record-related controls (Record button border/text, armed-record label, Clear hits), monospace (`ui-monospace, 'SF Mono', Menlo, Consolas, monospace`) for the timecode and hit-time columns, `system-ui` sans-serif otherwise. `docs/foley-booth-v2/ui-spec.md` does not exist in the export; colours, type and spacing above are read directly from `Booth.dc.html`'s inline styles (and, for dialogs, `AddLayer.dc.html`, `VoiceMenu.dc.html`, `Export.dc.html`, `Exporting.dc.html`, `ClearAll.dc.html`, `ImportVideo.dc.html`) rather than a separate spec file.

- **`StartDialog`:** Picture choice (Built-in scene or Your video) and Input choice (Req 14.11), shown on first load.
- **`InputSetup`:** mic path (privacy text "Sound is analysed on this device. Nothing is recorded or sent.", "Continue" calling `capture.start()`, then `MicCheck`, "Done") or tap path, matching v1 Req 4.
- **`Toolbar`:** Scene menu, transport (Return to zero, Stop, Play, Record armed layer), timecode `mm:ss.mmm / mm:ss.mmm` (Req 14.2), Monitor radiogroup (Silent/Taps/Finished), Input radiogroup (Mic/Tap), Export button (Req 14.1).
- **`Viewer`** + **`CaptionStrip`:** the Scene (SVG/canvas for Built_In_Scene, `<video muted>` for an Imported_Video) with the caption strip below it (`aria-live="polite"`), count-in overlay during `countIn` (Req 14.3).
- **`Inspector`:** read-only panel for the armed layer: name, voice, hit count, each hit's clip time in seconds to 3 decimals, no editing control (Req 11.10, 11.11, 14.4).
- **`Timeline`:** `Ruler`, one `Lane` per layer via `TrackHeader` (colour strip, arm control, name, voice, hit count, options menu) with tick marks and a Pulse, and a `Playhead` positioned from `engine.now()` (Req 14.5, 14.6).
- **`AddLayerMenu`:** the Voice_Palette in its 4 `PALETTE` groups with a preview control per voice (plays once through the Synth, adds no Hit, Req 11.2, 11.5); disabled with "8 of 8" at `MAX_LAYERS` (Req 11.4, 14.7).
- **`VoiceMenu`:** same palette grouping, scoped to changing one layer's voice (Req 11.6).
- **`ExportDialog`:** four formats (Video with Foley, Foley mix, Stems, Cue list), "Finished voices" and "Keep the video's own audio" (disabled where the Scene is the Built_In_Scene, Req 13.3) toggles, file name field, Cancel/Export (Req 13.1, 13.2); while exporting, a progress bar with elapsed/total time and Cancel (Req 13.10).
- **`StatusBar`:** keyboard hint for the current state and the fixed line "On-device · no audio recorded or sent" (Req 14.9), plus the one-press follow-up line after a Pass, replay, cancellation or export (Req 14.10).
- **`ClearAll`** confirm dialog names the layer count before clearing (Req 14.8); the Scene-change confirm dialog (Req 12.9) reuses the same pattern.

During a Pass Space is a tap; at all other times native button behaviour applies, including starting a replay with Space when no control has focus (Req 8.3, 8.4). R starts a Pass on the armed layer (Req 8.7); digits 1-8 arm the layer at that position if one exists (Req 8.8); arrow keys move through `AddLayerMenu`/`VoiceMenu` options, Enter chooses, Esc closes (Req 8.10); a focused text field (the export file name) treats R, Space and digits as text, not shortcuts (Req 8.11). Every control is a native `button`, `select` or `input` with a name (Req 8.5). The hit tick and pulse use text and shape as well as colour. `prefers-reduced-motion` turns off the pulse animation, not the caption.

## Data Models

`Layer`, `LayerStore`, `ScheduledSound`, `Cue`, `SceneFrame`, `PictureSource`, `CueRow`, `ExportOptions` above, and:

```ts
interface BoothSnapshot {
  phase: "setup" | "idle" | "countIn" | "pass" | "replay" | "exporting";
  armedLayerId: LayerId;
  clipNowMs: Ms;
  durationMs: Ms;
  countIn: 3 | 2 | 1 | null;
  store: LayerStore;
  passHits: readonly Ms[];
  cues: Cue[];
  frame: SceneFrame | null; // null while the picture is a video
  picture: PictureSource;
  message: string | null;
  inputMode: "mic" | "tap";
  exportProgress: { doneMs: Ms; totalMs: Ms } | null;
}
```

Nothing is persisted and no audio sample is held. The rendered `AudioBuffer` and any `MediaRecorder` chunks created during export are held only for the lifetime of that export call and are never written to a storage API (Req 7.3).

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

Properties 1 to 10 match requirements P1 to P10. Properties 11 and 12 are design-level properties with no requirements counterpart.

### Property 1: Timing round trip

For any `passStartMs`, `replayStartMs` and list of timestamps, folding `acceptHit` over them, committing and calling `planSchedule(..., "finished")` gives entries whose `atMs` equal `replayStartMs + (timestamp - passStartMs)` exactly for every kept timestamp, with the same count and order, and the gaps between consecutive entries equal the gaps between the clip times.
**Validates: Requirements 1.2, 1.3, 1.6, 2.2, 2.3**

### Property 2: Layer independence

For any store of 1 to `MAX_LAYERS` layers and any two distinct layer ids A and B in it, `commitPass`, `setVoice`, `addLayer` and `deleteLayer` applied to A leave B's `hits` and `voice` identical to those in the original store (deleting A aside; its own removal is the only change), `setVoice(s, A, v)` leaves A's own `hits` identical, and `clearAll` empties every layer's `hits` while keeping every layer's id, name and voice. A discarded pass leaves `s` unchanged.
**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 6.4, 11.6**

### Property 3: Bounds and order

For any timestamps and any `passStartMs`, a kept Hit satisfies `0 <= clipMs < D`, an excluded one does not, and the committed layer is ascending.
**Validates: Requirements 1.4, 1.7**

### Property 4: Tap equivalence

For any list of onset Events, mapping every Event to source `mic` or to source `tap` yields identical Layer contents.
**Validates: Requirements 1.5**

### Property 5: Latency applied once

For any `Calibration.latencyMs`, `clipMs(timestamp, passStartMs)` is the same value, and the app code never reads the store's latency (a source scan finds no `latencyMs` in `apps/foley-booth/src`).
**Validates: Requirements 4.6**

### Property 6: Scene determinism

For any `clipMs` (including values outside `[0, D]`), `sceneFrame(t)` called twice gives deep-equal frames, and values outside the range equal the frame at the nearest end.
**Validates: Requirements 9.1**

### Property 7: Layer count and arming stay in bounds

For any sequence of `addLayer`, `deleteLayer` and arm operations starting from `defaultStore()`, the store's length stays in `[1, MAX_LAYERS]` at every step (`addLayer` beyond `MAX_LAYERS` and `deleteLayer` of the only layer are no-ops), `addLayer` appends exactly one layer with 0 hits, the requested voice and a name derived from it, and after every step exactly one layer id is both armed and present in the store, with `armedIndexAfterDelete` giving the same index when a layer now occupies the deleted position or the last index otherwise.
**Validates: Requirements 11.3, 11.4, 11.7, 11.8, 11.9**

### Property 8: Export equals plan

For any `LayerStore` and `durationMs`, the `(layer, voice, atMs)` triples used for Foley mix, each stem and `cueRows` all equal `planSchedule(store, 0, mode)`'s entries exactly, with the same count, in the same order, for every `MonitorMode` implied by `finishedVoices` (`"finished"` when true, `"taps"` — every Hit as `click` — when false, Req 13.15).
**Validates: Requirements 13.8, 13.15**

### Property 9: Cue list round trip

For any list of `CueRow`, including layer names containing commas, quotes and newlines, `parseCueList(formatCueList(x))` deep-equals `x`.
**Validates: Requirements 13.14**

### Property 10: WAV header and length

For any `D` and Layer_Store, the encoded WAV has a valid RIFF/WAVE header, 48000 Hz, 24 bits, and a data section of `round(D * 48)` frames times channel count times 3 bytes. The test renders the channel arrays with the same pure `exportFrames(D) = Math.max(1, Math.round(D * 48))` that the runtime uses (in `logic/export.ts`), so the runtime and the test share one frame count.
**Validates: Requirements 13.5, 13.6, 13.9**

### Property 11: Monitor modes

For any store and `replayStartMs`: `silent` gives an empty plan; `taps` gives one `click` entry per Hit across all layers; `finished` gives one entry per Hit with that layer's voice; in all modes `atMs` is `replayStartMs + clipMs`.
**Validates: Requirements 2.2, 2.7**

### Property 12: Cues follow the clock

For any store and `clipNowMs`, `liveCues` returns exactly the Hits with `hitMs <= clipNowMs < hitMs + CAPTION_MS`, each with the layer caption text and `pulse` in `[0, 1]`, and the same inputs give the same result.
**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

### Hand-off notes

- Tests tagged with the old property numbers must be retagged: `tests/foley-booth/logic/cues.test.ts` uses "Property 8: Cues follow the clock" and must become Property 12; any monitor-mode test tagged Property 7 ("Compare modes") becomes Property 11 "Monitor modes"; layer count/arming (old 9) becomes 7; export equals plan (old 10) becomes 8; cue list round trip (old 11) becomes 9; WAV header and length (old 12) becomes 10.
- The existing code's `CompareMode` type and `"yours"` value are renamed to `MonitorMode` and `"taps"` in implementation.

## Error Handling

| Failure                                            | Handling                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mic denied, no device, `canUseMic()` false         | Tap_Mode and a friendly status line (Req 4.4)                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `capture.start()` rejects during a pass            | Discard the pass, switch to Tap_Mode, friendly line, store unchanged                                                                                                                                                                                                                                                                                                                                                                                                             |
| `tap.subscribeErrors` (`clock-unavailable`)        | Status line "Timing is unavailable. Press Esc and try again." Pass is discarded                                                                                                                                                                                                                                                                                                                                                                                                  |
| `synth.schedule` rejects                           | Message names the layer, the loop continues (Req 2.6)                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `AudioContext` suspended or missing                | Start button creates and resumes it in the press handler; failure shows a status line and stays in setup                                                                                                                                                                                                                                                                                                                                                                         |
| Stop while capture is starting                     | Input is already unsubscribed; `capture.stop()` waits for the start and then releases                                                                                                                                                                                                                                                                                                                                                                                            |
| Hidden tab                                         | Same path as Esc; during `exporting`, same as the cancel-export path below (Req 6.6)                                                                                                                                                                                                                                                                                                                                                                                             |
| Scene change requested while a video is set        | `releasePictureSource` revokes the previous `objectUrl` before or after the swap, never leaving two live URLs (Req 12.10)                                                                                                                                                                                                                                                                                                                                                        |
| Imported file wrong type, undecodable, or too long | Status line naming the problem (type/decode) or the 2-minute limit; current Scene is kept (Req 12.6, 12.7)                                                                                                                                                                                                                                                                                                                                                                       |
| Export cancelled (button or hidden tab)            | `OfflineAudioContext.startRendering()` itself cannot be aborted once mix/stems rendering has started (kit fact 12) — the design accepts the render running to completion internally but discards the result and shows no download the moment cancellation is requested, so the user sees no download within 100 ms either way; the real-time `MediaRecorder` path (video export) is stopped directly within 100 ms since it is actually observable in real time (Req 13.11, 6.6) |
| `synth.schedule` rejects during export             | Same handling as replay (Req 2.6): message names the layer/format, remaining entries still render                                                                                                                                                                                                                                                                                                                                                                                |
| Export encode or `MediaRecorder` failure           | Status line naming the format and the cause; `store` unchanged (Req 13.13)                                                                                                                                                                                                                                                                                                                                                                                                       |

## Testing Strategy

PBT applies to the pure logic. Runtime and UI are example tests with fakes. Properties use fast-check through `pbtParams()` from `tests/helpers/pbt.ts` (100 runs locally, 200 in CI), one test per property, tagged `Feature: foley-booth, Property N: ...`.

| Test file                                       | Project             | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/foley-booth/logic/timing.test.ts`        | `foley-booth-logic` | P1, P3, P4, P5 (now parametrised over `durationMs`, not a fixed `D`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `tests/foley-booth/logic/layer-store.test.ts`   | `foley-booth-logic` | P2 (extended: `addLayer`, `deleteLayer`, `setVoice`), P7 (count/arming bounds)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `tests/foley-booth/logic/scene-frame.test.ts`   | `foley-booth-logic` | P6, picture cues in range                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `tests/foley-booth/logic/schedule-plan.test.ts` | `foley-booth-logic` | P11 (Monitor modes; voice now read from `layer.voice`, not `LAYER_VOICE`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `tests/foley-booth/logic/cues.test.ts`          | `foley-booth-logic` | P12, caption text non-empty                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `tests/foley-booth/logic/export.test.ts`        | `foley-booth-logic` | P8 (export equals plan), P9 (cue list round trip), P10 (WAV header/length), example: frame count at `durationMs = 8000` is 384000                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `tests/foley-booth/logic/story.test.ts`         | `foley-booth-logic` | `creak.durationMs < 400`, all 12 recipe voices present in `VOICE_RECIPES` and `PALETTE`, each recipe layer ends within `durationMs`, every `PALETTE` voice has a caption, scan of `src/logic` and `src/story` for `Date.now`, `performance.now`, `currentTime`, `Math.random`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tests/foley-booth/logic/fixtures.test.ts`      | `foley-booth-logic` | Req 10.6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tests/foley-booth/integration/*.test.ts`       | `browser`           | Esc and hidden stop within 100 ms with a fake clock and fake kit (including during `exporting`, Req 6.6), `spaceGuard` blocks a button click while Space is a tap, Space activates a focused button when idle, rejecting synth for one layer continues, no capture or tap subscription during replay, fresh Synth per Play, `registerFoleyVoices` registers all 12 against a fake `Synth`, offline render against a real `OfflineAudioContext` produces a buffer of the expected length, video resync corrects `<video>.currentTime` only past the 40 ms threshold and never changes a Hit, `loadVideoSource` rejects a 121000 ms file and accepts a 120000 ms file (edge case, Req 12.7), export cancel during a stems render discards all stems and offers no download, `MediaRecorder` stop on cancel completes within 100 ms with a fake recorder |
| `tests/foley-booth/ui/*.test.tsx`               | `ui`                | Keyboard-only flow including R, digit 1-8 arming, text-field shortcut exemption (Req 8.7, 8.8, 8.11), accessible names, denied-mic friendly line, Add-layer/voice menu arrow-key navigation and Esc-close, 8-of-8 disabled state, delete-layer disabled at 1 layer, scene-change confirm dialog shown only when hits exist, export dialog format/toggle wiring, no storage or `fetch`/`XMLHttpRequest`/`SpeechRecognition` calls (stub and assert), `<video>` and `URL.createObjectURL` calls are allowed and expected for the import path                                                                                                                                                                                                                                                                                                            |

**Fixtures (Req 10.6).** In `fixtures.test.ts`: `loadManifest()` and `runFixtureByName(name).events` from `tests/helpers/fixtures.ts` run the WAV through the real detectors. Keep `type === "onset"` events, build `{ version: 1, events }`, create `createReplaySource(recording)`, subscribe a collector that applies `acceptHit(hits, e.timestamp, 0, BUILT_IN_SCENE_MS)`, call `source.advance(BUILT_IN_SCENE_MS)`, and assert counts: `knock-3-even` 3, `clap-8` 8 (last onset 6319.7 ms, inside D), `fan` 0, `quiet-room` 0. Register each case with `fixtureTest(entry, title, fn)` so pending entries show as skipped. `quiet-room` is `pending: "re-record"` in `manifest.json`, so that case is skipped until it is re-recorded. Suggested note for Req 10.6: "`quiet-room` is verified once its fixture is re-recorded."

**Privacy scan (Req 7.1, 7.3, 7.4, 7.5, 7.6, 12.3).** A `ui`-project test scans the built app's behaviour (via stubs, not a static source grep) for: no `fetch`, no `XMLHttpRequest`, no `localStorage`/`sessionStorage`/`indexedDB`/Cache API/`document.cookie`, and no `SpeechRecognition`/`webkitSpeechRecognition` construction. `<video>` elements and `URL.createObjectURL`/`URL.revokeObjectURL` calls are expected and allowed (the Imported_Video path and export downloads depend on them) and are asserted to be used only for a local `File`/rendered `Blob`, never for a bundled asset — a companion `logic/story.test.ts`-style check confirms no `.mp4`/`.webm`/`.wav`/`.mp3` file ships under `src/` or is imported by `story`/`logic`.

**Vitest.** Edit `vitest.config.mts` in the root: add a project after `do-as-i-do-logic`:

```ts
{ test: { name: "foley-booth-logic", include: ["tests/foley-booth/logic/**/*.test.ts"],
          provide: { pbtRuns }, environment: "node", testTimeout: 60_000 } },
```

and add `"tests/foley-booth/integration/**/*.test.ts"` to the `browser` project include and `"tests/foley-booth/ui/**/*.test.{ts,tsx}"` to the `ui` project include. Tests import `foley-booth/logic`, `foley-booth/story` and `@earworm/*` by name, never by relative path. `npm run lint:deps` covers the boundaries.
