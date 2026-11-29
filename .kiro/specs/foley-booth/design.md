# Design Document

## Overview

Foley Booth (`apps/foley-booth/`, Vite + React) lets the user tap a desk or Space against a silent 8 s scene, one layer at a time, then replays the scene with synthesised sounds at the exact performed times. The app never moves a Hit: `clipMs = timestamp - passStartMs` is stored, planned and scheduled as is.

Layers follow the do-as-i-do split: `logic/` is pure (no DOM, no clock, no `@earworm/browser`, no React), `runtime/` talks to the kit and the DOM, `ui/` is React, `story/` holds the scene and voice data. No change under `packages/`, no new dependency.

### Decisions

| ID  | Decision                                                                                                  | Rationale                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| D1  | One pure `LayerStore` of `readonly number[]` per layer, replaced immutably                                | Layer independence and discard are structural (P2)                                                           |
| D2  | Voices are data in `story/`, built by one interpreter in `runtime/`                                       | Req 9.6 keeps voice data in `story/`; tests check the data in Node                                           |
| D3  | Fresh `Synth` and fresh `TapSource` per pass or replay; one shared `Gate`, `engine`, `store`              | `Synth.stop()` and `TapSource.stop()` are final (verified below)                                             |
| D4  | Capture runs only during setup and passes                                                                 | Mic is closed in idle and replay, so nothing can re-enter the store                                          |
| D5  | Caption and pulse come from `liveCues(store, clipNowMs)`, called each animation frame with `engine.now()` | Req 5.3: no timers                                                                                           |
| D6  | Count-in is 3 steps of 700 ms, so `passStartMs = countInStartMs + 2100`                                   | Mic start (worklet load) finishes inside the count-in; Hits with `clipMs < 0` are dropped by the bounds rule |

## Kit facts verified from source

Source read: `packages/{core,browser,ui}/src`.

1. **Space on a focused button.** `createTapSource` calls `event.preventDefault()` only when `tapStep` returns `handled: true`: keydown that starts a hold or repeats a key hold, and keyup that ends a key hold. It does not cover (a) a Space keydown while a pointer hold is active, (b) a Space keyup whose keydown came before `tap.start()`, (c) a Space keyup after `tap.stop()` (listeners are removed), (d) text inputs, which it ignores on purpose. Cases (a) to (c) would click a focused button. **Fallback in the app:** a `spaceGuard` (runtime) adds capture-phase `keydown` and `keyup` listeners on `window` that call `preventDefault()` for `code === "Space"` unless the target is an input, textarea, select or contenteditable. It is installed at count-in start and removed on the first Space `keyup` after the pass ends or stops. It does not stop propagation, so the tap source still sees the event (Req 8.2).
2. **Finality.** `createSynth().stop()` sets `stopped = true` for good; later `schedule` rejects with `synth-stopped`. `TapSource.stop()` sets `state.stopped`, and `start()` returns at once if stopped. `CapturePipeline` can start again after `stop()`. **Decision:** `createPlayback()` builds `createSynth(engine, { gate })` and calls `registerFoleyVoices(synth)` (loops over `VOICE_RECIPES`, `synth.registerVoice(name, buildVoice(recipe))`) every pass or replay. `registerVoice` is per instance, so re-registering is required. Built-in `click` needs no registration.
3. **Stop timing.** `tap.stop()` and `synth.stop()` are synchronous. `synth.stop()` ramps gain to 0 in 40 ms and stops sources by 50 ms. `capture.stop()` is async but, once state is `running`, only awaits a settled promise, then releases the stream and worklet in the same microtask chain. If capture is still `starting`, `stop()` waits for the start to settle. The app therefore unsubscribes its input listeners synchronously (no Hit can be added after the key press) and calls `void capture.stop()`. Limit: a pending permission prompt cannot be cancelled by the kit; permission is obtained in setup, so a pass never opens a prompt.
4. **MicCheck.** Props: `capture: CapturePipeline`, `tap: TapSource`, `calibrator: Calibrator`, `store: CalibrationStore`, `onSourceChange(source: EventSource)`. It starts capture itself on "Enable microphone", shows a raw error code in `role="alert"` (for example `permission-denied`), and shows its own tap button only when permission is `denied`. It cannot render a friendly, non-error denial. **Fallback:** the app calls `capture.start()` first (after the privacy text, on a button press). On `permission-denied`, `no-device` or `canUseMic() === false` it switches to Tap_Mode and shows its own friendly line (`role="status"`, no error styling) and never mounts MicCheck. On success it mounts MicCheck (its `capture.start()` returns the running promise), for noise floor and latency. MicCheck's `tap` is a setup-only `TapSource`; `onSourceChange` means the user chose tap, so the app stops that tap and switches mode.
5. **Click voice.** `click` exists in `voices.ts` (`builtInVoices`: knock, click, tone, kick, snare, hat, bass, bell), 20 ms.
6. **Latency.** `createCapturePipeline(engine, { gate, calibration: store })` shifts mic Events by `-latencyMs` via `shiftEvent`. Tap Events are not shifted. The app adds no correction (Req 4.6).
7. **`synth.schedule` clamps.** `startMs = max(atMs, engine.now())`, so a sound scheduled in the past plays late. The 150 ms Lookahead leaves room for the synchronous scheduling loop; `schedule` builds nodes synchronously.

### Gate usage (Req 2.8)

The Gate is created once with `createGate({ hasCalibration })`, mode stays `ignore-synth` (the default) and is never set to `off`. Input is `gate.wrap(source)`.

- **Record pass:** the app schedules no sound, so there are no Gate windows. The Gate is idle.
- **Replay:** `synth.schedule` adds a window per sound (no `ungated` option is used). The app also holds no capture or tap subscription during replay (D4), so nothing can enter the store. Both guards apply.
- **Setup:** the calibrator's clicks use its own windows.

Suggested change to Req 2.8: "WHILE a replay is running, THE Foley_Booth SHALL subscribe to no input source, SHALL schedule every sound gated, and SHALL keep the Gate mode `ignore-synth`."

## Architecture

`story` data and `logic` pure functions feed `runtime` (kit, booth state machine, stop handlers, voice interpreter), which feeds `ui`. The UI reads a snapshot built from `engine.now()` each animation frame.

Pass: `onset` Event → `acceptHit` → pass buffer → at `now - passStartMs >= D`, `commitPass`. Replay: `replayStartMs = now + 150` → `planSchedule` → one `synth.schedule(voice, atMs)` per entry. The stage draws `sceneFrame(engine.now() - startMs)` each animation frame.

### Layout

```
apps/foley-booth/
  package.json  tsconfig.json  vite.config.ts  index.html
  src/logic/    constants.ts types.ts clip.ts layer-store.ts schedule-plan.ts
                scene-frame.ts cues.ts count-in.ts index.ts
  src/story/    scene.ts voices.ts captions.ts index.ts
  src/runtime/  kit.ts booth.ts pass.ts playback.ts stop.ts voice-interpreter.ts index.ts
  src/ui/       main.tsx App.tsx Setup.tsx Booth.tsx Stage.tsx Timeline.tsx index.ts
```

`package.json`, `tsconfig.json`, `vite.config.ts` copy do-as-i-do (`exports` for `./logic`, `./story`, `./runtime`, `./ui` pointing at source `.ts`; same dependencies and versions; `typecheck` script). `.dependency-cruiser.js`: widen the two do-as-i-do rules from `apps/do-as-i-do/` to `apps/(do-as-i-do|foley-booth)/`. `.kiro/steering/foley-booth.md` carries the statements of Req 10.5.

## Components and Interfaces

All times are `Ms` on the Audio_Clock. Logic functions take time as a parameter.

### `logic/constants.ts`, `logic/types.ts`

```ts
export const SCENE_DURATION_MS = 8000; // D
export const LOOKAHEAD_MS = 150;
export const COUNT_STEP_MS = 700; // 3-2-1
export const CAPTION_MS = 600; // caption visible after its Hit
export const PULSE_MS = 250;
export type LayerId = "footsteps" | "creak" | "slam";
export const LAYER_IDS: readonly LayerId[] = ["footsteps", "creak", "slam"];
export type LayerStore = Readonly<Record<LayerId, readonly Ms[]>>; // clip times, ascending
export type CompareMode = "silent" | "yours" | "finished";
export interface ScheduledSound {
  layer: LayerId;
  voice: string;
  atMs: Ms;
}
```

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
export const emptyStore: LayerStore;
/** Replaces one layer with `hits` sorted ascending (stable, numeric). Other layers are the same arrays. */
export function commitPass(
  s: LayerStore,
  layer: LayerId,
  hits: readonly Ms[],
): LayerStore;
export const clearAll = (): LayerStore => emptyStore;
```

A discarded pass never calls `commitPass`, so the store is unchanged (Req 3.2, 6.4).

### `logic/schedule-plan.ts`

```ts
export const replayStartFor = (nowMs: Ms): Ms => nowMs + LOOKAHEAD_MS;
/** silent: []. yours: every Hit with voice "click". finished: each Hit with its layer voice.
 *  atMs = replayStartMs + clipMs with no rounding. Sorted by atMs, ties in LAYER_IDS order. */
export function planSchedule(
  s: LayerStore,
  replayStartMs: Ms,
  mode: CompareMode,
): ScheduledSound[];
```

Voice per layer comes from `story/voices.ts`: `LAYER_VOICE = { footsteps: "step", creak: "creak", slam: "slam" }`.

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

### `logic/scene-frame.ts` and `story/scene.ts`

`SceneFrame = { figureX (0 to 1), stride (0 to 1), figureVisible, doorAngleDeg (0 to 70), candle (0.4 to 1), candleOut }`. `sceneFrame(clipMs: Ms): SceneFrame` is pure and clamps `clipMs` to `[0, D]`.

`story/scene.ts` exports `SCENE: { durationMs: 8000; steps: number[] (8 footfall times, 500 to 3700); creak: {startMs: 3900, endMs: 5000}; passMs: 5200; slamMs: 6200; candleGuttersMs: 6800 }` and `doorKeyframes: [ms, deg][]`. `sceneFrame` reads only these and `clipMs`. Flicker is `0.7 + 0.2 sin(t/37) + 0.1 sin(t/91)`, no `Math.random`. These times are the picture only; the user may hit anywhere.

### `story/voices.ts` (data) and `runtime/voice-interpreter.ts`

`VoiceRecipe = { name, durationMs, layers }`. A layer is `{ kind: "osc", wave, hz: [atMs, hz][], env, filter? }` or `{ kind: "noise", env, filter? }`, with `env = { peak, attackMs, decayMs }` and `filter = { type, hz, q? }`. `VOICE_RECIPES` is a readonly list.

| Voice   | Recipe                                                                                                                                                                  | durationMs |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `step`  | sine 110 Hz to 55 Hz over 70 ms, peak 0.6, decay 70 ms. Noise lowpass 600 Hz, peak 0.5, attack 2 ms, decay 60 ms                                                        | 80         |
| `creak` | sawtooth 180, 260 (120 ms), 210 (240 ms), 320 Hz (340 ms), bandpass 900 Hz Q 6, peak 0.35, attack 40 ms, decay 300 ms. Noise highpass 2500 Hz, peak 0.08, same envelope | 360        |
| `slam`  | sine 90 Hz to 32 Hz over 200 ms, peak 0.9, decay 280 ms. Noise lowpass 500 Hz, peak 0.8, attack 1 ms, decay 220 ms. Noise bandpass 1200 Hz Q 1, peak 0.3, decay 60 ms   | 320        |

`buildVoice(recipe): VoiceBuilder` (runtime) creates the nodes with `ctx`, connects to `output`, uses `p.startSec` and `p.gain`, returns `{ durationMs, sources, start() }` where `start()` calls `s.start(p.startSec); s.stop(p.startSec + durationMs / 1000)` on each source, as `voices.ts` in the kit does. Noise uses a fixed-seed buffer cached per context in a `WeakMap`. The kit's helper functions are not exported, so the interpreter holds about 40 lines of its own.

### `story/captions.ts`

`CAPTIONS = { footsteps: "[footstep]", creak: "[the door creaks]", slam: "[the door slams]" }`, plus `LAYER_LABEL = { footsteps: "Footsteps", creak: "Door creak", slam: "Door slam" }`.

### `runtime/kit.ts`

`createSetupKit()` builds engine, gate, calibration store, `capture` (with `gate` and `calibration: store`), a setup-only synth and the calibrator (`createCalibrator({ engine, synth, source: gate.wrap(capture), store, detectors })`). `createPlayback(kit, pointerTarget)` returns a fresh `{ synth, tap }` with voices registered (D3). The `AudioContext` is created and resumed in the first button press (autoplay rule). The setup synth is stopped when the user leaves setup.

### `runtime/booth.ts` state machine

Phases: `setup` to `idle`; `idle` to `countIn` (Record) to `pass` (at `passStartMs`) to `idle` (at `D`, commit); `idle` to `replay` (Play) to `idle` (at `replayStartMs + D`); `countIn`, `pass` and `replay` go to `idle` on stop.

State: `{ phase, layer, passStartMs, replayStartMs, mode, passHits, message }`, with `store` held beside it. A single `requestAnimationFrame` loop reads `engine.now()`, advances the phase and publishes a snapshot to React through `useSyncExternalStore`.

- **Record(layer):** `playback = createPlayback`, `spaceGuard.on()`, mic mode: `capture.start()` (failure: friendly tap fallback, back to idle), subscribe `gate.wrap(source)` filtering `type === "onset"`, `countInStartMs = now`, `passStartMs = now + 3 * COUNT_STEP_MS`. Each onset: `passHits = acceptHit(passHits, e.timestamp, passStartMs, D)`.
- **Pass end:** unsubscribe, `tap.stop()`, `void capture.stop()`, `store = commitPass(store, layer, passHits)`, `playback.synth.stop()` (nothing was scheduled; keeps the lifecycle the same).
- **Play(mode):** `playback = createPlayback`, `replayStartMs = replayStartFor(now)`, `plan = planSchedule(store, replayStartMs, mode)`, then for each entry `playback.synth.schedule(voice, atMs).catch(e => message = "Could not play " + LAYER_LABEL[layer])`. The loop does not stop on a rejection (Req 2.6). A fresh plan and Synth per press (Req 2.5). No input is subscribed.
- **stopAll():** synchronous and idempotent. Order: set phase `idle` and discard `passHits`; unsubscribe input; `tap.stop()`; `synth.stop()`; cancel the animation frame; `spaceGuard.release()`; `void capture.stop().catch(report)`. Capture teardown is not awaited, so the user-visible stop is bounded by the synth ramp (about 50 ms).

### `runtime/stop.ts`

`installStopHandlers(win, doc, stopAll)` adds `keydown` for `key === "Escape"` (while `phase !== idle`) and `visibilitychange` when `doc.visibilityState === "hidden"`, both calling `stopAll`. Handlers live in the runtime, installed once per app, removed on unmount. The tap source's own `visibilitychange` blur handling is harmless.

### `ui/`

`Setup`: two buttons "Use microphone" and "Use Space or tap". Mic path: privacy text ("Sound is analysed on this device. Nothing is recorded or sent."), "Continue" (calls `capture.start()`), then `MicCheck` and a "Done" button. `Booth`: SVG `Stage` (also the tap `pointerTarget`), three `Timeline` rows with tick marks and a Pulse, Caption text region (`aria-live="polite"`), layer radio group, Record, Play, compare select, Clear all, Esc hint. During a pass Space is a tap; at all other times native button behaviour applies. Every control is a native `button`, `select` or `input` with a name. The hit tick and pulse use text and shape as well as colour. `prefers-reduced-motion` turns off the pulse animation, not the caption.

## Data Models

`LayerStore`, `ScheduledSound`, `Cue`, `SceneFrame` above, and `BoothSnapshot = { phase: "setup"|"idle"|"countIn"|"pass"|"replay"; layer; clipNowMs; countIn; store; passHits; cues; frame; message: string | null; inputMode: "mic"|"tap" }`. Nothing is persisted and no audio sample is held.

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Timing round trip

For any `passStartMs`, `replayStartMs` and list of timestamps, folding `acceptHit` over them, committing and calling `planSchedule(..., "finished")` gives entries whose `atMs` equal `replayStartMs + (timestamp - passStartMs)` exactly for every kept timestamp, with the same count and order, and the gaps between consecutive entries equal the gaps between the clip times.
**Validates: Requirements 1.2, 1.3, 1.6, 2.2, 2.3**

### Property 2: Layer independence

For any store and layers A and B (A different from B), `commitPass(s, A, h)` and clearing leave the arrays of B identical to those in `s`, and `clearAll` yields three empty layers. A discarded pass leaves `s` unchanged.
**Validates: Requirements 3.1, 3.2, 3.3, 6.4**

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

### Property 7: Compare modes

For any store and `replayStartMs`: `silent` gives an empty plan; `yours` gives one `click` entry per Hit across all layers; `finished` gives one entry per Hit with that layer's voice; in all modes `atMs` is `replayStartMs + clipMs`.
**Validates: Requirements 2.2, 2.7**

### Property 8: Cues follow the clock

For any store and `clipNowMs`, `liveCues` returns exactly the Hits with `hitMs <= clipNowMs < hitMs + CAPTION_MS`, each with the layer caption text and `pulse` in `[0, 1]`, and the same inputs give the same result.
**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

## Error Handling

| Failure                                     | Handling                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Mic denied, no device, `canUseMic()` false  | Tap_Mode and a friendly status line (Req 4.4)                                                            |
| `capture.start()` rejects during a pass     | Discard the pass, switch to Tap_Mode, friendly line, store unchanged                                     |
| `tap.subscribeErrors` (`clock-unavailable`) | Status line "Timing is unavailable. Press Esc and try again." Pass is discarded                          |
| `synth.schedule` rejects                    | Message names the layer, the loop continues (Req 2.6)                                                    |
| `AudioContext` suspended or missing         | Start button creates and resumes it in the press handler; failure shows a status line and stays in setup |
| Stop while capture is starting              | Input is already unsubscribed; `capture.stop()` waits for the start and then releases                    |
| Hidden tab                                  | Same path as Esc                                                                                         |

## Testing Strategy

PBT applies to the pure logic. Runtime and UI are example tests with fakes. Properties use fast-check through `pbtParams()` from `tests/helpers/pbt.ts` (100 runs locally, 200 in CI), one test per property, tagged `Feature: foley-booth, Property N: ...`.

| Test file                                       | Project             | Covers                                                                                                                                                                                                                                                                             |
| ----------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/foley-booth/logic/timing.test.ts`        | `foley-booth-logic` | P1, P3, P4, P5                                                                                                                                                                                                                                                                     |
| `tests/foley-booth/logic/layer-store.test.ts`   | `foley-booth-logic` | P2                                                                                                                                                                                                                                                                                 |
| `tests/foley-booth/logic/scene-frame.test.ts`   | `foley-booth-logic` | P6, picture cues in range                                                                                                                                                                                                                                                          |
| `tests/foley-booth/logic/schedule-plan.test.ts` | `foley-booth-logic` | P7                                                                                                                                                                                                                                                                                 |
| `tests/foley-booth/logic/cues.test.ts`          | `foley-booth-logic` | P8, caption text non-empty                                                                                                                                                                                                                                                         |
| `tests/foley-booth/logic/story.test.ts`         | `foley-booth-logic` | `creak.durationMs < 400`, each recipe layer ends within `durationMs`, three voices present, scan of `src/logic` and `src/story` for `Date.now`, `performance.now`, `currentTime`, `Math.random`                                                                                    |
| `tests/foley-booth/logic/fixtures.test.ts`      | `foley-booth-logic` | Req 10.6                                                                                                                                                                                                                                                                           |
| `tests/foley-booth/integration/*.test.ts`       | `browser`           | Esc and hidden stop within 100 ms with a fake clock and fake kit, `spaceGuard` blocks a button click while Space is a tap, Space activates a focused button when idle, rejecting synth for one layer continues, no capture or tap subscription during replay, fresh Synth per Play |
| `tests/foley-booth/ui/*.test.tsx`               | `ui`                | Keyboard-only flow, accessible names, denied-mic friendly line, no `<video>`, no storage or `fetch` calls (stub and assert)                                                                                                                                                        |

**Fixtures (Req 10.6).** In `fixtures.test.ts`: `loadManifest()` and `runFixtureByName(name).events` from `tests/helpers/fixtures.ts` run the WAV through the real detectors. Keep `type === "onset"` events, build `{ version: 1, events }`, create `createReplaySource(recording)`, subscribe a collector that applies `acceptHit(hits, e.timestamp, 0, SCENE_DURATION_MS)`, call `source.advance(SCENE_DURATION_MS)`, and assert counts: `knock-3-even` 3, `clap-8` 8 (last onset 6319.7 ms, inside D), `fan` 0, `quiet-room` 0. Register each case with `fixtureTest(entry, title, fn)` so pending entries show as skipped. `quiet-room` is `pending: "re-record"` in `manifest.json`, so that case is skipped until it is re-recorded. Suggested note for Req 10.6: "`quiet-room` is verified once its fixture is re-recorded."

**Vitest.** Edit `vitest.config.mts` in the root: add a project after `do-as-i-do-logic`:

```ts
{ test: { name: "foley-booth-logic", include: ["tests/foley-booth/logic/**/*.test.ts"],
          provide: { pbtRuns }, environment: "node", testTimeout: 60_000 } },
```

and add `"tests/foley-booth/integration/**/*.test.ts"` to the `browser` project include and `"tests/foley-booth/ui/**/*.test.{ts,tsx}"` to the `ui` project include. Tests import `foley-booth/logic`, `foley-booth/story` and `@earworm/*` by name, never by relative path. `npm run lint:deps` covers the boundaries.
