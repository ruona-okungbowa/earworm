# Design Document

## Overview

DON'T YOU GO is a 15-minute horror game in `apps/dont-you-go`. It runs on the Earworm kit as it exists today (`@earworm/core`, `@earworm/browser`, `@earworm/ui`) and changes nothing under `packages/`. This design covers the TONIGHT CUT in `requirements.md`: title and onboarding, prologue, the kitchen clock, three hives, the notebook, the last hive and three endings. The `[IF TIME]` items (Requirement 24) are designed lightly at the end.

Design decisions that shape everything else:

1. **Pure core, thin runtime.** Judges, the Listener, the seeded plan, the notebook builder, the state machine, progression data, cue plans and gain math are pure functions of their arguments. They take time as a parameter, import only `@earworm/core` types and functions, and run in Node. The runtime wires them to the kit and to React.
2. **Time comes from the audio clock.** Every timestamp is `Ms` on the `AudioContext` clock. A ticker reads `engine.now()` and feeds `TICK` events to the machine and to running tasks. Suspending the `AudioContext` while the tab is hidden freezes the candle, the Listener and the silence timers without any extra bookkeeping (Requirement 20.3).
3. **One wall-clock read.** "Stopped at 21:14" and the notebook times need the player's real local time. The runtime reads `Date.now()` once, at Begin, and passes `wallAtZeroMs = Date.now() - engine.now()` to pure formatters. That single read lives in `src/runtime/session-clock.ts`. It also supplies the seed. No pure function reads a clock.
4. **The kit's gate does not cover taps.** See "Verified kit API" below. The app adds a small `TapHouseGate` so the speaking state works in tap mode.
5. **Data in one place.** Beat data is only in `src/progression.ts`. Story and caption text is only in `src/story/script.ts`, copied word for word from GDD §5.5 and §5.6.

## Verified kit API

I read `packages/core/src`, `packages/browser/src` and `packages/ui/src`. Where `requirements.md` or the GDD used a different name or assumed different behaviour, this table gives the real one. The design uses the real names.

| Assumed in requirements / GDD | Real code | Consequence |
| --- | --- | --- |
| `capture` | `createCapturePipeline(engine, { gate?, calibration?, frameSize? }): CapturePipeline`. `CapturePipeline` is an `EventSource` with `start(opts?: { detectors?: Detector[] }): Promise<void>`, `stop(): Promise<void>` and `state`. `start` rejects with a `KitError` whose `code` is `permission-denied`, `no-device` or `audio-context-resume`. | Requirement 3.2 maps to those two codes. |
| `tap` | `createTapSource({ now, keyTarget, pointerTarget }): TapSource` with `start()`, `stop()`, `subscribe`, `subscribeErrors`. Space only, plus pointer. Emits `onset` (source `"tap"`) on press and `release` on release. | A hold is an `onset`/`release` pair. |
| `gate.wrap(tap)` blocks taps while a Cue plays | `createGate(opts): Result<Gate>` (not a bare `Gate`). `shouldPass` returns `true` for every event whose `source !== "mic"`. So `gate.wrap(tap)` never blocks anything. | The app filters tap events itself (`TapHouseGate`, below). Requirement 13.2's `gate.wrap(tap)` is kept for symmetry and has no effect. |
| Gate tail 250 ms | `GateOptions.tailMs` is 0 to 5000, default 150. `addWindow(start, end)` stores `[start, end + tail (+ outputLatencyMs when there is no calibration)]`. | `createGate({ tailMs: 250, hasCalibration })`. `outputLatencyMs` is not passed. |
| `synth.schedule()` | `schedule(voice, atMs, opts?: { frequency?, durationMs?, gain?, ungated? }): Promise<{ startMs, endMs }>`. It rejects with a `KitError`. Gain must be 0 to 1. Frequency 20 to 20,000 Hz. Duration 1 to 60,000 ms. A gated call registers a Gate window `[startMs, endMs]` on the gate. | `play()` clamps gain before calling. It uses the returned `endMs` to compute the house-speaking span. |
| Built-in voices | `knock` (120 ms), `click` (20 ms), `tone` (uses `frequency`, `durationMs`), `kick`, `snare`, `hat`, `bass`, `bell` (900 ms). There is no pan parameter. | Pan is a custom voice per side. `bell` is longer than 400 ms, so it may only play outside listening windows. |
| `registerVoice` | `registerVoice(name, builder)`. `VoiceBuilder = (ctx, { frequency, durationMs, gain, startSec }, output) => { durationMs, start(), sources }`. The builder must not call `start()` on a source. | Custom voices follow that contract and may create a `StereoPannerNode`. |
| Synth connects to a master bus | Synth voices connect straight to `ctx.destination`. `synth.stop()` is final: later `schedule` calls reject with `synth-stopped`. It does not touch app-owned nodes. | The Bed is an app-owned graph with its own compressor and master gain, and it has its own `stop()`. A new Synth is made per session. |
| `tap.stop()` | `stop()` sets `stopped: true` for good, and `start()` then does nothing. | A fresh `TapSource` per session, like Foley Booth's `createPlayback`. |
| `hear()` | Does not exist. | `listen()` is app code in `src/listen.ts`. |
| `createReplaySource(...)` | `createReplaySource(r: Recording): EventSource & { advance(nowMs) }`. `Recording = { version: 1, events: EarwormEvent[] }`. Events keep their recorded `source`. | Fixture tests build a `Recording` from `runFixtureByName(...).events`. |
| `match(target, reply)` | `Pattern = readonly Ms[]` of hit **timestamps** (not intervals). `MatchResult = { score, missed, extra, largestError, tempoRatio }`. `intervalsToPattern(intervals)` builds a Pattern starting at 0. Offset and tempo are ignored. | Name, Gran and hive patterns are stored as `Pattern`s. |
| `segment` | `segment(input, cfg?): Result<Mark[]>`, `Mark = { start, duration }`. `pitch` input needs `cfg.frameInterval`; `frameIntervalMs(frameSize, sampleRate): Result<number>` computes it. `tap` input pairs a `source: "tap"` onset with the next `release`. Ranges: `steadiness` 5 to 200, `maxGap` 5 to 500, `minDuration` 10 to 2000. | Hum config `{ steadiness: 80, maxGap: 60, minDuration: 300 }` is in range. |
| Detectors | `createOnsetDetector`, `createPitchDetector`, `createSoundDetector`, `createLevelDetector` each return `Result<Detector>`. `Detector.setNoiseFloor?(db)`. `OnsetDetector.configure({ threshold })` (3 to 40). Sound defaults: start 12 dB, hangover 100 ms. | Matches GDD §5.9 without overrides, except onset threshold 14 in noisy rooms. |
| Frame processor | When `start({ detectors })` is given, the processor runs exactly those detectors and does **not** apply the stored noise floor to them. The `Calibrator` applies it, by subscribing to the store and calling `setNoiseFloor` on the `detectors` it was given. The store's `latencyMs` shifts event timestamps. | The same `Detector[]` array goes to `createCalibrator` and to `capture.start`. It must include a `Sound` detector (silence) and a `Level` detector (meter), which the default list lacks. |
| `calibrator` | `Calibrator { measureNoiseFloor(opts?): Promise<number>, measureLatency, calibrate, load }`. `measureNoiseFloor` does **not** write the store and rejects with `room-too-loud` above `maxQuietLevel` (default -30 dBFS). `calibrate()` plays four ungated clicks to measure latency. There is no `calibrator.setNoiseFloor`. | See "Mic check" for the wrapper that measures the floor only. |
| `CalibrationStore` | `get()`, `set(c)`, `subscribe`, `state`. `Calibration = { noiseFloorDb, latencyMs }`. In memory only. `null` means detectors use -60 dBFS. | Supports "nothing stored". |
| `MicCheck` | `MicCheckProps = { capture, tap, calibrator, store, onSourceChange }`. It renders plain elements with `data-testid` hooks (`mic-enable`, `mic-calibrate`, `mic-tap-mode`, `mic-level`), its own English copy, and no class names. Its tap button calls `tap.start()` and then `onSourceChange(tap)`. | Restyle by CSS selectors on those hooks and by wrapping it. Do not edit it. |
| `canUseMic(env?)` | Returns `boolean`. Never throws. | Used as written. |
| UI hooks | `useInputLevel(source)` returns 0 to 1. `useEvents`, `useCalibrationState`, `useEnvelopeLevel`. | `useInputLevel` drives the flame. |
| Fixtures | `fixtures/recorded/manifest.json` marks `door` and `quiet-room` as `pending: "re-record"`. `fixtureTest(entry, title, fn)` runs `it.skip` for pending entries. | Requirement 21.10's `door` and `quiet-room` assertions are skipped until those two are re-recorded. `knock-3-even` and `fan` run now. |
| Foley Booth / Do As I Do conventions | App `package.json` has `name`, `type: module`, an `exports` map to `./src/<area>/index.ts`, workspace deps `"*"`, and a `typecheck` script. `tsconfig.json` extends the root and includes `src`. `vite.config.ts` is `defineConfig({ plugins: [react()] })`. `index.html` loads `/src/ui/main.tsx`. Tests live in `tests/<app>/{logic,integration,ui}` and import the app by package name (for example `foley-booth/logic`). Vitest projects are declared in the root `vitest.config.mts`. Boundary rules are in the root `.dependency-cruiser.js`. | See "File layout" and "Repo wiring". |

## Architecture

```mermaid
flowchart TB
  subgraph Pure["Pure (Node-testable, no DOM, no React, no @earworm/browser)"]
    J[judge/: knock, hum, silence, final]
    L[listen.ts: Listener]
    PL[plan.ts: seeded plan]
    PR[progression.ts: beat data]
    M[machine.ts: reducer]
    NB[notebook.ts]
    G[audio/gain.ts + audio/cues.ts]
    S[story/script.ts]
  end
  subgraph Runtime["runtime/ (browser)"]
    SES[session.ts: kit objects]
    IN[input.ts: gated sources, TapHouseGate]
    TK[ticker.ts]
    DIR[director.ts: runs effects, holds store]
    CLK[session-clock.ts: wall clock + seed]
    STP[stop.ts: Leave, Esc, hidden tab]
  end
  subgraph Audio["audio/ (browser)"]
    PLAY[play.ts]
    V[voices.ts]
    BED[bed.ts]
  end
  UI[ui/: React 19 screens and HUD]
  KIT[(@earworm/core, browser, ui)]

  UI -->|events| DIR
  DIR -->|state| UI
  DIR --> M
  DIR --> J
  DIR --> L
  DIR --> NB
  DIR --> PLAY
  PLAY --> G
  PLAY --> KIT
  SES --> KIT
  IN --> KIT
  TK --> DIR
  CLK --> PL
  STP --> SES
  M --> PR
  M --> PL
  UI --> S
```

Data flow for one task (a knock wake on Hive 1):

```mermaid
sequenceDiagram
  participant M as machine
  participant D as director
  participant P as play()
  participant S as Synth + Gate
  participant I as input (gated source)
  participant LS as listen()
  participant J as judgeKnock
  M->>D: effect cue(hive1-wake) + effect listen(task)
  D->>P: play each knock of the cue plan
  P->>S: schedule(voice, atMs, {gain, durationMs})
  S-->>P: { startMs, endMs }
  P-->>D: speakingUntil = endMs + 250
  D->>LS: listen(source = I, openAtMs = speakingUntil)
  I-->>LS: onset events (mic: Gate-filtered; tap: TapHouseGate-filtered)
  LS-->>D: { hits, closedBy }
  D->>J: judgeKnock(target, hits, replaysUsed)
  J-->>D: accept | ambiguous | fail
  D->>M: KNOCK_RESULT { verdict }
```

### Boundaries

- Pure files import only `@earworm/core` and sibling pure files. The dependency-cruiser rule is widened (see "Repo wiring").
- `runtime/` and `audio/play.ts`, `audio/voices.ts`, `audio/bed.ts` may import `@earworm/browser` and `@earworm/core`. They never import `ui/`.
- `ui/` imports `@earworm/ui` and the pure modules. React is a peer of `@earworm/ui` and a dependency of the app, as in Foley Booth.
- The app imports kit packages by name only.

## File layout

```
apps/dont-you-go/
  package.json            name "dont-you-go", exports map, scripts: dev, build, preview, typecheck
  tsconfig.json           extends ../../tsconfig.json, include ["src"]
  vite.config.ts          defineConfig({ plugins: [react()] })
  index.html              loads /src/ui/main.tsx
  public/art/             title.jpg name.jpg hum.jpg kitchen.jpg garden.jpg climax.jpg
                          told.jpg backdoor.jpg notebook.jpg swarm.jpg (hall, bedroom, bell: IF TIME)
  public/fonts/           woff2 files for IM Fell English SC, EB Garamond, IM Fell English
  src/
    story/script.ts       every on-screen line (L1..L45, endings, about, content note), CAPTIONS table
    progression.ts        beat data (GDD §5.2a) + constants (candle, strikes, thresholds)
    plan.ts               seeded plan: planRun, pickGran, seedFrom
    judge/
      knock.ts            judgeKnock
      hum.ts              summarisePitch, summariseHold, judgeHum, foldedCents
      silence.ts          startSilence, silenceStep
      final.ts            judgeFinal
      index.ts
    listen.ts             openListen, listenStep (pure) and listen() (subscribes)
    machine.ts            GameState, GameEvent, Effect, initialState, reduce
    notebook.ts           buildNotebook, noteName
    audio/
      gain.ts             clampGain (pure)
      cues.ts             CueId, planCue (pure cue plans and captions)
      play.ts             play(): clamp, schedule, report house-speaking span
      voices.ts           registerGameVoices(synth): tick-L/C/R, hive, keyknock, creak
      bed.ts              createBed(ctx): ungated ambient graph
    runtime/
      session.ts          createSession(engine): gate, store, capture, synth, tap, detectors, calibrator
      input.ts            gatedMic, gatedTap, TapHouseGate, input mode switch
      ticker.ts           createTicker(engine): rAF loop emitting engine.now()
      session-clock.ts    the only Date.now() read; wallAtZeroMs, seed, formatClock
      director.ts         store (getSnapshot/subscribe/dispatch), effect interpreter
      stop.ts             stopAll, Esc handler, visibilitychange suspend/resume
      index.ts
    ui/
      main.tsx App.tsx Stage.tsx tokens.css stage.css css.d.ts index.ts
      hud/                CandleTimer ActLabel HiveRow StatusLine TopNav CaptionBar VerbRule StateLine
      parts/              Button Panel Divider Prompt OrnateBar RhythmStrip Ring Pulse HumRing MicMeter ActCard
      screens/            see "Screen map"
tests/dont-you-go/
  logic/                  judges, listen, plan, machine, notebook, gain, cues, story, progression, privacy, fixtures
  integration/            runtime with a fake kit (browser project)
  ui/                     screens, a11y, MicCheck wrapper (ui project)
```

### Repo wiring (root files, not `packages/`)

- `vitest.config.mts`: add project `dont-you-go-logic` (node, `tests/dont-you-go/logic/**/*.test.ts`, `provide: { pbtRuns }`, `testTimeout: 60_000`). Add `tests/dont-you-go/integration/**/*.test.ts` to the `browser` project and `tests/dont-you-go/ui/**/*.test.{ts,tsx}` to the `ui` project.
- `.dependency-cruiser.js`: add `apps/dont-you-go/src/(judge|story|machine|progression|plan|listen|notebook|audio/gain|audio/cues)` to the pure rule (no `packages/(browser|ui)`, no React), and `apps/dont-you-go/src/(runtime|audio|judge|story)` to the "has no ui" rule's `from`, with `^apps/dont-you-go/src/ui/` as the target.
- `apps/dont-you-go/package.json` `exports`: `./judge`, `./listen`, `./plan`, `./progression`, `./machine`, `./notebook`, `./story`, `./audio/gain`, `./audio/cues`, `./runtime`, `./ui`. Tests import the app by name (`dont-you-go/judge`), as `tests/foley-booth` does.
- No new dependency. `vite`, `@vitejs/plugin-react`, `vitest`, `fast-check`, `react` and `react-dom` are already in the root `package.json`. The app's own `dependencies` list `@earworm/*`, `react` and `react-dom`, as Foley Booth does.
- `tsconfig` has `types: []`, so `css.d.ts` declares `*.css` modules, as in `apps/foley-booth/src/ui/css.d.ts`.

## Components and Interfaces

All times are `Ms` from `@earworm/core`. `Pattern` is from `@earworm/core`.

### Progression data (`src/progression.ts`)

Beats are an ordered array. Adding an `[IF TIME]` beat means adding an entry plus a screen. Nothing else in the machine changes.

```ts
export const CANDLE_START_MS = 22 * 60_000;
export const STRIKE_COST_MS = 45_000;
export const CLEAN_HIVE_BONUS_MS = 30_000;
export const STRIKES_PER_HIVE = 3;
export const MAX_TICK_DELTA_MS = 250;        // a long stall never drains the candle

export const THRESHOLDS = {                  // GDD §5.9, identical in every beat
  knockAccept: 0.60, knockAmbiguous: 0.40, maxCountError: 1, ambiguousReplays: 2,
  humVoicedFraction: 0.8, humMaxCents: 300,
  finalMin: 0.55, finalMargin: 0.10,
  wasItYouBelowMs: 250,
  listener: { debounceMs: 120, quietCloseMs: 2000, idleCloseMs: 10_000, extraHits: 2 },
  onsetThresholdDb: 10, onsetThresholdNoisyDb: 14, noisyFloorDb: -40,
  gateTailMs: 250,
} as const;

export type KnockPatternId = "even3" | "five";
export const WAKE_PATTERNS: Record<KnockPatternId, readonly number[]> = {
  even3: [600, 600],            // intervals; intervalsToPattern() makes the Pattern
  five:  [500, 350, 350, 600],
};

export interface Distractor { atStillMs: number; voice: "creak"; pan: -1 | 0 | 1 }

export type StepSpec =
  | { kind: "nameCue"; hearAgain: number }
  | { kind: "humCue" }
  | { kind: "wake"; pattern: KnockPatternId; hearAgain: number }
  | { kind: "tell"; seconds: number }
  | { kind: "still"; seconds: number; answers: boolean; resist: boolean;
      askWasItYou: boolean; distractors: readonly Distractor[] };

export type BeatSpec =
  | { id: "prologue-hum"; kind: "hum"; seconds: 2; strikesLive: false }
  | { id: "prologue-name"; kind: "name"; minHits: 3; maxHits: 6; strikesLive: false }
  | { id: "kitchen"; kind: "clock"; seconds: 8; strikesLive: false; distractors: readonly Distractor[] }
  | { id: `hive${1 | 2 | 3}`; kind: "hive"; steps: readonly StepSpec[]; strikesLive: true }
  | { id: "notebook"; kind: "notebook" }
  | { id: "last-hive"; kind: "last"; silenceSeconds: 20; silenceCutoffCandleMs: 120_000 };

export const BEATS: readonly BeatSpec[];   // order: hum, name, kitchen, hive1, hive2, hive3, notebook, last-hive
export const HIVE_COUNT: number;           // derived from BEATS, drives HiveRow
```

Tonight-cut hive steps (Requirements 8 to 10):

| Hive | Steps in order | Notes |
| --- | --- | --- |
| 1 (GDD II.1) | `wake even3 hearAgain 2` → `tell 2` → `still 6 answers` | `answers: true` means gated hive-hum pulses (300 ms, gaps ≥ 600 ms) with the silence timer paused during them. |
| 2 (GDD II.3) | `nameCue hearAgain 1` → `still 6 resist, askWasItYou false` → `tell 3` | No copy step: copying the name would be answering it. The hive knocks the stored `Name_Pattern`. |
| 3 (GDD II.4) | `humCue` → `wake five hearAgain 0` → `tell 4` → `still 10 answers, 2 creaks` | Ambiguous knock replies still replay for free; that count is separate from `hearAgain` (Requirement 10.6). |

### Judges (`src/judge/`)

Judges are stateless except `silenceStep`, whose state is passed in and returned. No judge takes a beat id.

```ts
// knock.ts
export type KnockVerdict = "accept" | "ambiguous" | "fail";
export function judgeKnock(
  target: Pattern, reply: Pattern, replaysUsed: number,
): { verdict: KnockVerdict; result: MatchResult };
// accept    : score >= 0.60 && missed + extra <= 1
// fail      : score < 0.40, or the ambiguous band with replaysUsed >= 2
// ambiguous : otherwise (0.40..0.59, or score >= 0.60 with missed + extra >= 2)

// hum.ts
export interface HumInput { voicedMs: number; midi: number | null }  // midi null in tap mode
export type HumVerdict = { ok: true } | { ok: false; reason: "too-short" | "off-note" };
export function summarisePitch(events: PitchEvent[], frameIntervalMs: number,
  gatedSpans?: Array<[Ms, Ms]>): HumInput;   // segment({kind:"pitch"}), sum of Mark durations, median midi
export function summariseHold(events: Array<OnsetEvent | ReleaseEvent>): HumInput; // segment({kind:"tap"})
export function foldedCents(midi: number, noteMidi: number): number;   // |d - 1200*round(d/1200)|, d in cents
export function judgeHum(input: HumInput, target: { seconds: number; noteMidi: number }): HumVerdict;
// ok iff voicedMs >= 0.8 * seconds * 1000 and (midi === null || foldedCents <= 300)
// A failed hum is a free retry. The machine never turns it into a strike.

// silence.ts
export interface SilenceConfig { requiredMs: number; askWasItYou: boolean }
export type SilenceStatus = "running" | "asking" | "kept" | "broken";
export interface SilenceState {
  status: SilenceStatus; elapsedMs: number; lastTickMs: Ms | null;
  open: { startMs: Ms; viaTap: boolean } | null;  // a sound or press in progress
  askedOnce: boolean;                             // at most one "Was it you?" per task
  notMeAtMs: readonly Ms[];                       // logged for the notebook
  brokenAtMs: Ms | null;
}
export type SilenceInput =
  | { type: "tick"; nowMs: Ms; speaking: boolean }
  | { type: "event"; e: EarwormEvent }            // sound-start, sound-end, onset, release; others ignored
  | { type: "answer"; itWasMe: boolean };
export function startSilence(nowMs: Ms): SilenceState;
export function silenceStep(s: SilenceState, i: SilenceInput, cfg: SilenceConfig): SilenceState;
```

Silence rules:

- `elapsedMs` grows by the tick delta only while `status === "running"` and `speaking` is false. `asking` pauses it (Requirement 7.4).
- A break starts at the first `sound-start`, or at a mic `onset` with no `sound-start` within 120 ms, or at a tap `onset`. It ends at the matching `sound-end`, a tap `release`, or immediately for a lone mic onset. Its length is `sound-end.duration`, the press length, or 0.
- A break open for 250 ms or more, or finished with length ≥ 250 ms, sets `broken`. A short break is the first one and `askWasItYou` is true: `asking` and `askedOnce = true`. Any other break sets `broken`.
- `answer(itWasMe: true)` resets `elapsedMs` to 0 and returns to `running`. `answer(false)` returns to `running` unchanged and appends the time to `notMeAtMs`. Neither costs a strike.
- `elapsedMs >= requiredMs` sets `kept`.
- Events during House_Speaking never reach the judge: mic events are removed by the kit `Gate`, tap events by `TapHouseGate`. `speaking` on the tick additionally freezes the timer.

```ts
// final.ts
export type FinalVerdict =
  | { kind: "told" } | { kind: "swarm" } | { kind: "unclear"; nameScore: number; granScore: number };
export function judgeFinal(reply: Pattern, name: Pattern, gran: Pattern): FinalVerdict;
// best = max of the two scores; chosen iff best >= 0.55 and best - other >= 0.10
```

Final silence is not judged here. After the 20 s countdown is on screen, `silenceStep` with `requiredMs: 20_000` produces `kept`, and the machine selects Unrung. A silence that began before the countdown was shown never counts (Requirement 16.9): the director starts the silence task only when the countdown screen mounts.

### Listener (`src/listen.ts`)

```ts
export interface ListenConfig {
  openAtMs: Ms;           // cue end + gate tail, from play()
  targetHits: number;
  debounceMs?: number; quietCloseMs?: number; idleCloseMs?: number; extraHits?: number; // default THRESHOLDS.listener
}
export type ListenClose = "quiet" | "idle" | "max";
export interface ListenState { hits: readonly Ms[]; closedBy: ListenClose | null }
export type ListenInput = { type: "event"; e: EarwormEvent } | { type: "tick"; nowMs: Ms };

export function openListen(): ListenState;
export function listenStep(s: ListenState, i: ListenInput, cfg: ListenConfig): ListenState;
// event: ignored when closed, when e.type !== "onset", when e.timestamp < openAtMs,
//        or within debounceMs of the last accepted hit. Closes "max" at targetHits + extraHits.
// tick : closes "quiet" when hits exist and nowMs - last >= quietCloseMs;
//        closes "idle" when no hits and nowMs - openAtMs >= idleCloseMs.

export interface Ticker { subscribe(fn: (nowMs: Ms) => void): Unsubscribe }
export function listen(source: EventSource, ticker: Ticker, cfg: ListenConfig):
  { done: Promise<{ hits: Pattern; closedBy: ListenClose }>; cancel(): void };
```

`listen()` reads no clock. Tests pass `createReplaySource(...)` as the source and a manual `Ticker`. In tap mode only `onset` events are accepted, so `release` is ignored automatically. The result's `hits` is already a `Pattern` for `judgeKnock`.

### Seeded plan (`src/plan.ts`)

```ts
export interface RunPlan {
  seed: number;
  clockPan: -1 | 0 | 1;                      // kitchen clock pan
  hive1Pan: -1 | 0 | 1;
  granPool: Readonly<Record<4 | 5, readonly Pattern[]>>;   // three variants per count, rotated by the seed
}
export function seedFrom(sessionStartMs: number): number;   // integer hash, deterministic
export function planRun(seed: number): RunPlan;             // mulberry32 inline, no dependency
export function pickGran(plan: RunPlan, name: Pattern): Pattern;
// count = name.length === 4 ? 5 : 4. Among that count's variants take the one with the lowest
// match(name, v).score, ties broken by pool order (which the seed rotated).
```

`RunPlan` holds no lengths, durations or thresholds, so Requirement 17.6 holds by type. The Gran variants are `intervalsToPattern` outputs with a long and short structure (GDD "long, short, short, long").

### State machine (`src/machine.ts`)

```ts
export type Ending = "told" | "swarm" | "unrung";
export type HiveStatus = "untold" | "told" | "left";

export type Phase =
  | { kind: "title" } | { kind: "contentNote" } | { kind: "micExplainer" }
  | { kind: "tapPath" } | { kind: "micCheck" }
  | { kind: "intro" } | { kind: "humNote"; attempts: number } | { kind: "knockName" }
  | { kind: "actCard"; act: 1 | 2 | 3 }
  | { kind: "kitchen" } | { kind: "clockStopped"; atMs: Ms }
  | { kind: "hive"; step: number }                // index into the current hive's steps
  | { kind: "hiveLeaves" } | { kind: "backDoor" }
  | { kind: "notebook" } | { kind: "lastHive" }
  | { kind: "ending"; ending: Ending }
  | { kind: "about"; from: Ending } | { kind: "left" };

export interface TaskCounters {                  // reset on every new task
  ambiguousUsed: number; hearAgainUsed: number; unclearTries: number;
}

export interface GameState {
  phase: Phase;
  mode: "mic" | "tap" | null;
  scares: boolean | null;
  plan: RunPlan | null;
  name: Pattern | null;
  noteMidi: number | null;
  candleMs: number; lastTickMs: Ms | null; paused: boolean;
  hives: readonly HiveStatus[];
  hiveIx: number;
  strikes: readonly number[];                    // per hive
  task: TaskCounters;
  askingWasItYou: boolean;
  countdownShown: boolean;                       // last hive silence option on screen
  log: readonly SessionEvent[];                  // feeds the notebook
  endingsFound: readonly Ending[];
  ending: Ending | null;
}

export type GameEvent =
  | { type: "BEGIN" } | { type: "SCARE_CHOSEN"; scares: boolean }
  | { type: "MODE_CHOSEN"; mode: "mic" | "tap"; seed: number; atMs: Ms }
  | { type: "MIC_DENIED" } | { type: "CONTINUE" }
  | { type: "HUM_RESULT"; verdict: HumVerdict; midi: number | null; atMs: Ms }
  | { type: "NAME_RESULT"; hits: Pattern; atMs: Ms }
  | { type: "KNOCK_RESULT"; verdict: KnockVerdict }
  | { type: "SILENCE_RESULT"; status: "kept" | "broken"; atMs: Ms }
  | { type: "WAS_IT_YOU"; itWasMe: boolean; atMs: Ms }
  | { type: "FINAL_RESULT"; verdict: FinalVerdict }
  | { type: "HEAR_AGAIN" } | { type: "TICK"; nowMs: Ms }
  | { type: "HIDDEN" } | { type: "VISIBLE" } | { type: "LEAVE" }
  | { type: "RETURN_LAST_HIVE" } | { type: "BEGIN_AGAIN"; seed: number } | { type: "ABOUT" } | { type: "BACK" };

export type Effect =
  | { type: "cue"; id: CueId; args?: CueArgs }          // runtime plays it through play()
  | { type: "task"; task: TaskSpec }                    // open a Listener, hum capture or silence task
  | { type: "cancelTask" }
  | { type: "stopAll" };                                // Leave

export function initialState(): GameState;
export function reduce(s: GameState, e: GameEvent): { state: GameState; effects: Effect[] };
```

Rules the reducer enforces:

- **Strike.** Counted only when the current beat has `strikesLive`. It subtracts 45 s from the candle and adds one to `strikes[hiveIx]`. The third strike sets that hive to `left`, emits the leave line and moves on.
- **Hive told.** All steps passed sets `told`. If `strikes[hiveIx] === 0` the candle gains 30 s.
- **Ambiguous knock.** A free replay while `ambiguousUsed < 2`, which re-emits the cue and a new Listener task. `judgeKnock` already turns the third ambiguous result into `fail`.
- **Hum result.** `ok: false` never strikes. In the prologue, two failed attempts store the default note (GDD §5.3).
- **Silence `broken`.** On `resist` steps it records an `answered-name` event, adds a strike and sets the pan-closer flag. Elsewhere it adds a strike if strikes are live and repeats the step, or resets without a strike in the kitchen.
- **Endings.** Candle ≤ 0 ends the current beat and selects Unrung. All hives `left` selects Swarm and skips Act III. `FINAL_RESULT` told selects Told, swarm selects Swarm. After the last hive's 20 s `kept`, Unrung. An ending is set once and never changes (`ending !== null` ignores everything except `RETURN_LAST_HIVE`, `BEGIN_AGAIN`, `ABOUT`, `BACK`, `LEAVE`).
- **Tick.** `TICK` reduces the candle by `min(nowMs - lastTickMs, MAX_TICK_DELTA_MS)` unless `paused`. It keeps running while the house is speaking (Requirement 12.7).
- **`RETURN_LAST_HIVE`.** Restarts only the last-hive beat, keeping name, note, log, hive states, candle and `endingsFound`. **`BEGIN_AGAIN`** clears name, note, log and strikes and takes a new seed. `endingsFound` survives both, in memory only.
- **`LEAVE`.** Goes to `left` and emits `stopAll`.

Hives not in play (an Act II with fewer than three hives) need no special case: `hives.length === HIVE_COUNT`.

### Session events and notebook (`src/notebook.ts`)

```ts
export type SessionEvent =
  | { type: "name"; atMs: Ms; hits: number; pattern: Pattern }
  | { type: "clock-stopped"; atMs: Ms }
  | { type: "hum"; atMs: Ms; midi: number | null }
  | { type: "not-me"; atMs: Ms }
  | { type: "answered-name"; atMs: Ms };

export interface NotebookLine { atMs: Ms; text: string; dots?: Pattern; circled?: boolean }
export function buildNotebook(log: readonly SessionEvent[], nowMs: Ms,
  opts: { mode: "mic" | "tap"; fmt: (atMs: Ms) => string }): NotebookLine[];
export function noteName(midi: number): string;   // "G", "F#" ...
```

One line per logged event kind plus the closing line at `nowMs`, sorted by `atMs`. A kind with no event produces no line. The hum line uses `noteName(midi)` in mic mode and the tap wording in tap mode. `fmt` is `session-clock.formatClock` bound to `wallAtZeroMs`, so the function stays pure.

### Audio (`src/audio/`)

```ts
// gain.ts (pure)
export type CueClass = "normal" | "scare";
export const GAIN_CAP = { normal: 0.35, scareOn: 0.5, scareOff: 0.07 } as const;
export function clampGain(requested: number, cls: CueClass, scaresOn: boolean, master: number): number;
// cap = normal ? 0.35 : scaresOn ? 0.5 : 0.07;  returns min(max(requested,0), cap) * clamp(master, 0, 1)

// cues.ts (pure)
export type CueId = "kitchen-tick" | "hive-wake" | "hive-answer" | "hive-name" | "hive-hum" | "creak" | "chime";
export interface ScheduledSound {
  offsetMs: number; voice: string; durationMs?: number; frequency?: number; gain: number;
  cls: CueClass; caption: string; pan: -1 | 0 | 1;
}
export interface CuePlan { sounds: ScheduledSound[]; overlapsListening: boolean }
export function planCue(id: CueId, args: CueArgs, plan: RunPlan): CuePlan;
```

```ts
// play.ts (browser)
export interface PlayContext { synth: Synth; engine: AudioEngine; master: () => number; scares: () => boolean;
  onSpeaking: (span: { startMs: Ms; untilMs: Ms }) => void }
export async function play(ctx: PlayContext, plan: CuePlan, atMs: Ms):
  Promise<{ startMs: Ms; endMs: Ms; speakingUntilMs: Ms }>;
```

`play()` calls `clampGain` for each sound, then `synth.schedule(voice, atMs + offsetMs, { gain, durationMs, frequency })`. It never passes `ungated: true`, because only the Bed is ungated. It returns `speakingUntilMs = last endMs + 250` and calls `onSpeaking` so the director can set the speaking state and the `TapHouseGate`. A `KitError` from `schedule` is caught and logged to the status line as a caption-less failure; the cue is skipped and the Listener still opens (Error Handling).

Gain notes:

- `GAIN_CAP.scareOff = 0.07` keeps the loudest built-in voice (`knock`, peak factor up to 1.3) under -20 dBFS (0.07 × 1.3 = 0.091, about -20.8 dBFS). The `[IF TIME]` scare cues use `cls: "scare"`. Tonight's cut has none, so Requirements 1.5 and 1.6 are enforced by `clampGain` and tested, but only bite once a scare cue exists. See "Decisions and open points".
- Gated cues that overlap a listening window are ≤ 400 ms with ≥ 600 ms gaps. `planCue` sets `overlapsListening` and a unit test asserts both limits for every plan where it is true (Requirement 13.3). The name replay and the hum-first cue play before the Listener opens, so they are exempt and may be longer.

Custom voices (`voices.ts`), registered once per Synth with `synth.registerVoice`:

| Voice | Build |
| --- | --- |
| `tick-L`, `tick-C`, `tick-R` | The built-in `click` recipe plus a `StereoPannerNode` at -1, 0, 1. |
| `hive` | Two sawtooths detuned ±7 cents at `frequency` (default 220), 18 Hz AM, band-pass, 300 ms. |
| `keyknock` | The `knock` recipe plus a 2.4 kHz ping. Used for the name replay. |
| `creak` | Band-passed noise, 300 ms, panned by a `StereoPannerNode`. |

The calibration chime uses the built-in `bell` (900 ms). It only plays on the mic check screen, when no Listener is open.

The Bed (`bed.ts`) is not a Synth voice. `createBed(ctx)` builds: a low-passed (400 Hz) noise source at about -42 dBFS, a 55 Hz sine for Act I and a band-passed noise with a slow LFO for Act II. All pass through a `DynamicsCompressorNode` (threshold -18 dB, ratio 8) and a master `GainNode` ≤ 0.5. Layers change with 1.5 s linear ramps, so there are no transients. It exposes `start()`, `setAct(act)`, `setMaster(g)` and `stop()`. The noise buffer comes from a seeded LCG. The Bed is never gated and `stopAll` stops it.

### Runtime (`src/runtime/`)

**`session.ts`.** `createSession(engine = createAudioEngine())` returns one object per play-through. Building a fresh one is how "Back to the title" works after Leave, because `Synth` and `TapSource` are final once stopped.

```ts
const store = createCalibrationStore();
const gate = unwrap(createGate({ tailMs: 250, hasCalibration: () => store.get() !== null }));
const detectors = [onset, pitch, sound, level];                 // each from unwrap(create…Detector())
const capture = createCapturePipeline(engine, { calibration: store });   // no gate option: see below
const gatedMic = gate.wrap(capture);                            // what the game listens to
const synth = createSynth(engine, { gate });  registerGameVoices(synth);
const tap = createTapSource({ now: () => engine.now(), keyTarget: window, pointerTarget });
const calibrator = createCalibrator({ engine, synth, source: capture, store, detectors });
```

`capture` is created without the `gate` option so that `MicCheck`'s own level meter keeps seeing level events during cues. The game consumes `gate.wrap(capture)`, so every judged mic event is filtered (Requirement 13.2). The engine (and so the `AudioContext`) is created inside the Begin button's click handler so the browser allows audio, and `resume()` is awaited there.

**`input.ts`.** `gatedTap = tapHouseGate(tap, spans)` drops `onset` and `release` events whose timestamp is inside any `[startMs, speakingUntilMs]` span reported by `play()`, mirroring what the kit gate does for the mic. An `activeSource` subject switches between `gatedMic` and `gatedTap` when the mode changes, so the Listener and silence tasks subscribe to one stable `EventSource`. Hum capture collects `PitchEvent`s from `gatedMic` (or `onset`/`release` from `gatedTap`) while a `humNote` or `tell` task is open and calls `summarisePitch` or `summariseHold`.

**`director.ts`.** A small store: `getSnapshot()`, `subscribe(fn)`, `dispatch(event)`. It holds `GameState`, runs `reduce`, and interprets effects:

- `cue`: `planCue` → `play()` → record the speaking span, set `speaking` for the HUD, push captions and pulses.
- `task`: open the matching task. A knock task runs `listen()`, then dispatches `KNOCK_RESULT` from `judgeKnock`. A hum task collects events until the target time then dispatches `HUM_RESULT`. A silence task feeds `silenceStep` with source events and ticks, and dispatches `SILENCE_RESULT` and `WAS_IT_YOU` prompts. A replay of the target (`HEAR_AGAIN` or an ambiguous reply) plays the cue again and opens a fresh Listener at its new `openAtMs`.
- `stopAll`: see `stop.ts`.

**`ticker.ts`.** `requestAnimationFrame` loop that calls subscribers with `engine.now()` and dispatches `TICK`.

**`stop.ts`.** Same shape as Foley Booth's `installStopHandlers`.

- Esc or the Leave button dispatches `LEAVE`. The `stopAll` effect calls, without awaiting one another, `capture.stop()`, `tap.stop()`, `synth.stop()` and `bed.stop()`, then `Promise.allSettled`. `synth.stop()` ramps to silence in 40 ms and stops sources by 50 ms; microphone tracks are stopped inside `capture.stop()`. That meets the 100 ms limit in Requirement 20.1.
- `visibilitychange` to hidden calls `engine.context.suspend()` and dispatches `HIDDEN`. Visible calls `resume()` and `VISIBLE`. With the context suspended, `engine.now()` stops, so the candle, Listener, silence timer and gate windows all freeze together. `AudioContext.suspend` is not on `BaseAudioContext`, so the call goes through a narrow cast.

**`session-clock.ts`.** Holds `wallAtZeroMs = Date.now() - engine.now()` captured at Begin, `formatClock(atMs, wallAtZeroMs): "HH:MM"` (local time via `new Date(wallAtZeroMs + atMs)`) and `seedFrom(Date.now())`. It is the only module that reads `Date.now`. A privacy/purity test greps for `Date.now`, `performance.now` and `currentTime` outside `runtime/` and `audio/play.ts`.

### Mic check wiring

- `MicCheck` is rendered inside an app panel with the app's copy around it. Its internal text is kit text and stays as it is. Restyling is by CSS on the `data-testid` hooks.
- `calibrator` passed to `MicCheck` is a wrapper object that satisfies the `Calibrator` type but replaces `calibrate`:

  ```ts
  const quiet: Calibrator = { ...calibrator, async calibrate() {
    const noiseFloorDb = await calibrator.measureNoiseFloor();   // 2 s, Bed playing
    const c = { noiseFloorDb, latencyMs: 0 }; store.set(c); return c;
  }};
  ```

  This measures only the noise floor (Requirement 4.2) and skips the four ungated latency clicks, which would add sound and fail on laptops with no speaker-to-mic path. The store write triggers `setNoiseFloor` on every detector. Latency stays 0 because `match` ignores offset and `quantise` is not used tonight.
- After the store changes, the director applies `onset.configure({ threshold: floor > -40 ? 14 : 10 })` (Requirement 4.6).
- `onSourceChange` from `MicCheck`'s own tap button switches the mode to tap. The app also renders its own "Play with taps" button next to it (Requirement 4.5).
- "Knock once" ticks when the first `onset` arrives on `gatedMic`. The chime plays through `play()` with `cls: "normal"`.
- If `capture.start()` succeeds but no `level` event arrives in 3 s, the screen shows the tap offer (Requirement 3.7). `MicCheck` shows `calibration-failed` or `room-too-loud` in its own error box; the app's Continue still works, and detectors fall back to -60 dBFS.

### HUD and screen map

Components follow `docs/ui-spec.md` §3. Every one gets its own file under `src/ui/hud/` or `src/ui/parts/`.

| Component | Props from state | Notes |
| --- | --- | --- |
| `Stage` | none | 1440 × 810, `transform: scale()` to fit, `#0A0806` letterbox. |
| `CandleTimer` | `candleMs` | Wax height `470 * minutesLeft / 22`. `role="img"`, `aria-label="Candle: {n} minutes left"`. Flame follows `useInputLevel`. |
| `ActLabel` | `phase`, act | Top-left. |
| `HiveRow` + `Tally` | `hives`, `hiveIx`, `strikes` | One skep per hive (3 tonight). `aria-label="Hive 2: told"`. Tally only under the current hive. |
| `StatusLine` | `hives`, `candleMs` | `role="status"`: "Hives: 1 told, 1 left, 1 untold" / "Candle: 15 minutes". |
| `TopNav` | none | Leave on every screen including Title (Requirement 20.6). Pause is `[IF TIME]`. |
| `CaptionBar` | latest caption | 22 px italic, never below 20 px. Text from `CAPTIONS`. |
| `VerbRule` | current verb | Knock · Hum · Keep still. |
| `StateLine` | task state | "Listening", "Accepted", "The house is speaking." (muted), "Listening for silence". `role="status"`. |
| `Prompt`, `OrnateBar` (`role="progressbar"`), `RhythmStrip`, `HumRing`, `MicMeter`, `ActCard`, `Ring`, `Pulse`, `Panel`, `Button`, `Divider` | local | Pulses are `Ring` (house, hollow) and `Dot` (player, filled gold). Reduced motion swaps them for an opacity step and freezes the flame (`prefers-reduced-motion`). |

Screens tonight (numbers are `ui-spec.md` §4):

| Phase | Screen | ui-spec |
| --- | --- | --- |
| `title` | Title | 1 |
| `contentNote` | Content note | 2 |
| `micExplainer` | Mic explainer | 3 |
| `tapPath` | Tap path | 4 |
| `micCheck` | Mic check (wraps `MicCheck`) | 5 |
| `intro` | Intro lines L1 to L5 | 7 |
| `humNote` | Hum your note | 8 |
| `knockName` | Knock your name | 9 |
| `actCard` act 1, 2, 3 | Act cards | 10, 16, 25 |
| `kitchen`, `clockStopped` | Kitchen clock, Clock stopped | 11, 12 |
| `askingWasItYou` overlay | Was it you? | 13 |
| `hive` steps | Wake, Tell, Keep still | 17, 18, 19 |
| `hive` hive 2 `still` | Don't answer your name | 21 |
| `hive` hive 3 | It hums first | 22 |
| `hiveLeaves`, `backDoor` | Hive leaves, Back door | 23, 24 |
| `notebook` | Notebook | 26 |
| `lastHive` | Last hive | 28 |
| `ending` | Told, Swarm, Unrung | 29, 30, 31 |
| `about` | About the customs | 32 |
| `left` | Left | 35 |

The UI spec numbers its hive screens "Hive 3" and "Hive 4". This cut has three hives, so the screens for its second and third hive are 21 and 22 (Requirements, "Hive mapping").

Fonts: the UI spec names Google Fonts, but Requirement 20.5 forbids network requests and a third-party font request leaks the player's address. The app ships `woff2` files in `public/fonts/` with `@font-face` rules and falls back to `Georgia, serif`. See "Decisions and open points".

### Story and captions (`src/story/script.ts`)

Typed constants: `L: Record<"L1" | … | "L45", string>`, `ENDINGS`, `ABOUT`, `CONTENT_NOTE`, `MIC_EXPLAINER`, `TAP_EXPLAINER`, `NOTEBOOK_LINES` (templates with `{t}`, `{n}`, `{note}`) and `CAPTIONS` (GDD §5.6). A test compares each string with the GDD text so a stray edit fails.

## Data Models

| Model | Shape | Lives in |
| --- | --- | --- |
| `Pattern` | `readonly Ms[]` of hit timestamps (from `@earworm/core`) | everywhere |
| `Name_Pattern` | `Pattern`, 3 to 6 hits, stored in `GameState.name` | machine |
| `Gran_Pattern` | `Pattern`, 4 or 5 hits, from `pickGran` | derived, never stored |
| `Stored_Note` | MIDI number, or the default note in tap mode and after two failed hums | `GameState.noteMidi` |
| `SessionEvent` | see Notebook | `GameState.log` |
| `RunPlan` | seed, pans, Gran pool | `GameState.plan` |
| `Calibration` | `{ noiseFloorDb, latencyMs }` from the kit store | session |
| Persistence | none. No storage API, no `fetch`. `endingsFound` lives in memory. | |

The default note is a single constant in `progression.ts` (GDD §5.3: A2 or A3 by octave; the judge folds octaves, so one value is enough).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Prework reflection merged related criteria. Requirements 1.5 and 1.6 share one gain property. Requirements 3.4, 3.5 and 11.5 share the tap equivalence property. Requirements 5.3 and 11.6 share the octave property. Requirement 6, 7 and 11.8 are covered by the silence property plus example tests. Requirements 16.11, 17.4 and 17.5 share the name-versus-Gran property. All of Requirement 12 folds into the always-completable property. P6 (ramp invariance) is left out of this cut by Requirement 21.8, so numbering skips it. P8 to P10 go beyond the six properties the requirements list. Drop them first if time runs short.

### Property 1: Name versus Gran

*For any* Name_Pattern of 3 to 6 hits with intervals between 150 and 1,200 ms and *for any* seed, `pickGran(planRun(seed), name)` has 4 or 5 hits and a hit count different from the name's (5 when the name has 4, 4 when it has 5). *For any* replay of that name at tempo ×0.7 to ×1.4 with per-hit jitter of at most ±40 ms and any start offset, `judgeFinal(reply, name, gran)` is never `swarm` and is `told`.

**Validates: Requirements 16.11, 17.4, 17.5, 21.2**

### Property 2: Silence stability

*For any* noise floor in [-70, -35] dBFS and *for any* sequence of stationary frames whose level stays within the floor ±4 dB, running the Sound and Onset detectors (with that floor set) and feeding their events and 10 s of ticks to `silenceStep` never leaves `running`. *For any* gated-through `sound-start` and `sound-end` pair of 250 ms or more, `silenceStep` ends in `broken`. *For any* first short break with `askWasItYou` true, it ends in `asking`, and `answer` returns it to `running` without a strike.

**Validates: Requirements 6.3, 6.5, 7.1, 7.2, 7.5, 7.6, 11.8, 21.3**

### Property 3: Hum octave invariance

*For any* hum input with a MIDI value, *for any* stored note and *for any* integer k in [-3, 3], `judgeHum` returns the same verdict for `midi + 12k` as for `midi`.

**Validates: Requirements 5.3, 11.6, 21.4**

### Property 4: Tap equivalence

*For any* hold duration d, *for any* target seconds N and any stored note, `judgeHum(summariseHold(press at t, release at t + d))` equals `judgeHum(summarisePitch(steady pitch run of duration d))`, and both are `ok` exactly when d ≥ 0.8 × N × 1000. *For any* tap press of length L and mic sound of length L, `silenceStep` reaches the same status.

**Validates: Requirements 3.4, 3.5, 11.5, 21.5**

### Property 5: Seed determinism

*For any* session start time, `seedFrom` returns the same seed. *For any* seed, two calls to `planRun(seed)` are deep-equal. *For any* seed and Name_Pattern, two calls to `pickGran` are deep-equal.

**Validates: Requirements 17.1, 17.3, 17.6, 21.6**

### Property 7: Always completable

*For any* finite sequence of gameplay events (passes, ambiguous replies, failures, strikes, hive-leave strikes, ticks of any size, hum retries), folding `reduce` and then continuing with a driver that passes every remaining task reaches exactly one Ending within a bounded number of steps. Once `ending` is set it never changes. The beat ordinal never decreases, except through `RETURN_LAST_HIVE` and `BEGIN_AGAIN`. When every hive is `left` the Ending is `swarm`. When the candle reaches 0 the Ending is `unrung` unless one was already set.

**Validates: Requirements 12.2, 12.3, 12.5, 12.6, 12.8, 12.9, 21.7**

### Property 8: Knock verdict partition

*For any* target and reply Patterns and *for any* `replaysUsed` in 0 to 2, `judgeKnock` returns `accept` exactly when `score ≥ 0.60` and `missed + extra ≤ 1`. It returns `fail` when `score < 0.40`. In the remaining band it returns `ambiguous` when `replaysUsed < 2` and `fail` otherwise. The verdict does not depend on any beat.

**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.9**

### Property 9: Notebook contents

*For any* session log and time, `buildNotebook` returns lines in non-decreasing time order. It contains a line for an event kind exactly when the log has an event of that kind. The closing line is always present. Two calls with the same arguments return deeply equal results.

**Validates: Requirements 15.2, 15.3, 15.7, 15.8**

### Property 10: Gain clamp

*For any* requested gain, class, scare setting and master in [0, 1], `clampGain` returns a value in [0, cap × master], where cap is 0.35 for normal cues, 0.5 for scare cues with scares on and 0.07 with scares off. It equals `requested × master` when `requested ≤ cap`, and it never increases when `requested` increases.

**Validates: Requirements 1.5, 1.6, 22.6**

## Error Handling

| Condition | Behaviour |
| --- | --- |
| `canUseMic()` is false | Show the Tap_Explainer. No error styling (Requirement 3.1). |
| `capture.start()` rejects with `permission-denied` or `no-device` | Switch to tap mode, show the Tap_Explainer (3.2). |
| `capture.start()` rejects with `audio-context-resume` or an unknown error | Same fallback to taps. The code appears only as a quiet line on the screen, never an alert. |
| `capture.start()` succeeds, no `level` event in 3 s | Offer taps on the mic check screen (3.7). |
| `measureNoiseFloor` rejects (`room-too-loud`, `calibration-failed`) | `MicCheck` shows its own message. The Continue and "Play with taps" buttons stay enabled. Detectors keep -60 dBFS. |
| `synth.schedule` rejects (`synth-stopped`, `invalid-gain`, …) | `play()` catches it, skips that sound and still reports a speaking span, so the Listener opens. After Leave no further cue is attempted. |
| A `KitError` from `createGate` or a detector factory | Thrown at session creation. The app shows the Left screen with a plain message. These only fail on invalid constants, so they indicate a bug. |
| `segment()` returns `!ok` | `summarisePitch` and `summariseHold` return `voicedMs: 0`, which is a free retry. |
| Hum too short or off-note | Free retry, line L25, no strike (11.7). |
| Fewer than 3 knocks for the name | Retry line L9. `name` stays unset (5.8). |
| More than 6 knocks for the name | The Listener closes at `targetHits + 2`. Names of 7 or 8 hits are rejected with the same retry line. |
| Tab hidden | `AudioContext.suspend()`, machine `HIDDEN`. Resume on visible. A frame gap larger than 250 ms never drains the candle. |
| Leave or Esc | `stopAll`. Fresh kit objects on "Back to the title". |
| `Date.now` unavailable or wall clock wrong | The notebook shows whatever local time the browser reports. Nothing in judging depends on it. |
| Missing art file | `object-fit: cover` on a dark `--bg` placeholder. Text and controls are live HTML, so the screen stays usable. |

## Testing Strategy

Property-based testing applies to the pure core: judges, Listener, plan, machine, notebook and gain math. It does not apply to the React screens, the art, the audio graph, the Bed or the repo wiring. Those use example, snapshot, smoke and integration tests.

**Library and parameters.** `fast-check` is already a root dev dependency. Tests import `pbtParams()` from `tests/helpers/pbt.ts`, which provides 100 runs locally and 200 in CI through the `pbtRuns` provide in `vitest.config.mts`. Each property is one test with the tag `Feature: dont-you-go, Property N: <text>`. Tests live under `tests/dont-you-go/`, import the app and the kit by package name, and read no clock.

| Property | File | Generators |
| --- | --- | --- |
| P1 | `logic/plan.test.ts` | names: 3 to 6 intervals in [150, 1200]; seed: any 32-bit int; replay: tempo [0.7, 1.4], per-hit jitter [-40, 40], offset. |
| P2 | `logic/silence.test.ts` | floor in [-70, -35]; per-frame level within ±4 dB; synthetic `Frame`s with constant RMS; sound lengths. |
| P3, P4 | `logic/hum.test.ts` | midi, stored note, k in [-3, 3], d, N. |
| P5 | `logic/plan.test.ts` | start times, seeds, names. |
| P7 | `logic/machine.test.ts` | arbitrary arrays over the gameplay event alphabet, then a passing driver. |
| P8 | `logic/knock.test.ts` | patterns of 2 to 8 hits, replay counts. |
| P9 | `logic/notebook.test.ts` | logs of any subset of event kinds with random times. |
| P10 | `logic/gain.test.ts` | requested, class, scares, master. |

**Known risks to settle when the tests are first written.**

- *P1 classification.* A hit-count difference alone does not guarantee a score margin of 0.10. `pickGran` minimises `match(name, variant).score` within the right count, but a 4-hit name against a 5-hit variant can still score up to 0.8 × term. Write the P1 test before `plan.ts`. If the ±40 ms bound falsifies, shrink the jitter to the largest passing bound or widen `granPool`, and record the change in `requirements.md`. The "never `swarm`" half is the safety half and should hold regardless.
- *P2 detector composition.* The stationary-noise half runs real detectors on synthetic frames. Frames of constant RMS avoid sample-level variance. If a boundary case (floor +4 dB next to floor -4 dB) crosses the onset threshold of 10 dB, tighten the generator rather than the judge.
- *P3 float noise.* `foldedCents` compares in cents. Generate integer cents for the stored note and an epsilon of 1e-9 in the comparison, so the ±300 boundary does not flip on rounding.

**Example and unit tests.**

- Listener: replay `knock-3-even` with `createReplaySource`, assert 3 hits, then `match` against `WAKE_PATTERNS.even3` scores ≥ 0.60. Close rules (quiet 2,000 ms, idle 10 s, `targetHits + 2`) and the 120 ms debounce have one example each.
- Fixtures (via `tests/helpers/fixtures.ts`, `fixtureTest`): `knock-3-even` accepted against Hive 1; `fan` passes a silence task for the length of the file (up to 10 s); `door` yields at most one break that reaches `asking`; `quiet-room` passes. `door` and `quiet-room` are `pending: "re-record"` in the manifest and run as visible skips until re-recorded. The three new fixtures (`name-5.wav`, `gran-4.wav`, `cough-in-silence.wav`) go in `fixtures/dont-you-go/` and need their own manifest entries when recorded; they are not needed for the tonight-cut tests.
- Data: `progression.ts` matches the GDD §5.2a values for the three hives; `script.ts` strings equal the GDD text; every `planCue` plan with `overlapsListening` has sounds ≤ 400 ms and gaps ≥ 600 ms.
- Machine examples: kitchen has no strikes, a clean hive gives +30 s, a third strike leaves the hive, `RETURN_LAST_HIVE` keeps name and note, `BEGIN_AGAIN` clears them.
- Privacy and purity scan (like `tests/foley-booth/logic/privacy.test.ts`): no `fetch`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB` or `sendBeacon` in `apps/dont-you-go/src`; no `Date.now`, `performance.now` or `currentTime` outside `runtime/` and `audio/play.ts`.
- Integration (browser project, fake kit like `tests/helpers/app-fakes.ts`): `capture.start` is never called before "Use microphone"; a rejected `start` lands on the Tap_Explainer; Leave calls `capture.stop`, `tap.stop` and `synth.stop` within 100 ms; a tap during a cue is dropped by `TapHouseGate`; hidden tab suspends and resumes the context.
- UI (ui project): content note buttons start unselected; every control is a `<button>` with a 44 px target and an accessible name; `CandleTimer` aria-label and wax height; `HiveRow` aria-labels; reduced motion removes pulses; keyboard play of Title to Hive 1 by Space and Enter; `MicCheck` is imported from `@earworm/ui` and not copied.
- Structure: `npm run typecheck`, `npm run lint:deps` and `npm test` all pass. `git diff --stat -- packages` is empty.

## Optional items (IF TIME), designed lightly

Each item is data plus one screen. None changes a tonight-cut requirement (Requirement 24.8). In priority order:

1. **Dead bell (24.1).** Add `{ id: "bell", kind: "bell", seconds: 8 }` between `notebook` and `last-hive`, a `bell` cue that toll the name at ×1.5 slowed intervals (a long cue; no Listener is open, so it may exceed 400 ms), a silence task that cannot strike, and screen 27. The machine treats `kind: "bell"` like `clock` with `strikesLive: false`.
2. **Hall clock (24.2).** Add `{ id: "hall", kind: "knockClock" }` after the kitchen: one `wake`-style step against a Gran pattern from `pickGran` (needs `name` first, which the prologue has set), the note card (screen 15, L21) and `chime` cue plan (the built-in `bell` is 900 ms, so the chime is a shortened custom voice). The silence step is 6 s.
3. **Scare 1 (24.3).** One cue `three-knocks` with `cls: "scare"`, played after Hive 1. `GAIN_CAP.scareOn/scareOff` already exist. The machine emits it on `told` of hive 1. Screen 20 has no prompt.
4. **Pause and Settings (24.4).** `Phase` gains `pause` and `settings`. `PAUSE` sets `paused: true` and suspends the context. Settings writes mode, scares, master and reduced motion into an in-memory settings object that `play()` reads through `master()` and `scares()`. Screens 33 and 34.
5. **Noisy-room prompt (24.5).** A phase between `micCheck` and `intro` shown when `store.get().noiseFloorDb > -35`. Screen 6. Uses the existing switch-to-taps path.
6. **Fourth hive (24.6).** Add `hive4` to `BEATS`: `humCue` → `wake five hearAgain 0` → `tell 4` → `still 10` with closer creaks. `HIVE_COUNT` and the HiveRow update from the data. Move the "hums your note first" step from hive 3 to hive 4 and give hive 3 a standard loop; this is a data edit.
7. **Bedroom clock (24.7).** `{ id: "bedroom", kind: "clock", seconds: 10, strikesLive: true, distractors: [{ atStillMs: 5000, voice: "creak", pan: 0 }] }` after the kitchen. First beat with live strikes, as GDD §5.2a I.2 requires, and the first to use `askWasItYou`.

## Decisions and open points

These are choices the requirements left open or where two sources conflict. Each is easy to reverse.

1. **Requirement 1.5 scope.** Read literally, "every scheduled peak at -20 dBFS" with scares off would make hive cues far too quiet. The GDD §5.10 applies -24 dBFS only to scare cues. The design caps scare-class cues at 0.07 gain with scares off, and normal cues at 0.35 always. Tonight's cut has no scare cue, so this has no audible effect yet. To follow the literal reading, change `GAIN_CAP` so `normal` also uses 0.07 when scares are off; `P10` and the data test then need a one-line update.
2. **Hive 2 asks no "Was it you?".** Requirements 7.1 and 9.5 conflict: a knock is a short break, which would always take the ambiguity path and never strike. The step sets `askWasItYou: false`, so the first break is the answer. A cough in those 6 s costs a strike.
3. **Fonts are self-hosted.** The UI spec says Google Fonts. Requirement 20.5 says no network requests. The design ships the font files in `public/fonts/`. They are not in the repo yet, so the first build uses the Georgia fallback until you add them (all three families are OFL-licensed).
4. **Seed and local time use `Date.now()` once.** Everything else uses the audio clock. `session-clock.ts` is the only reader.
5. **Calibration measures the noise floor only.** `latencyMs` is stored as 0. This skips the four click latency test (Requirement 4.2 only asks for the floor) and is fine because `match` ignores offset.
6. **`gate.wrap(tap)` is called but does nothing.** Real tap gating is `TapHouseGate`.
7. **Ambiguous knock band includes `score ≥ 0.60` with `missed + extra ≥ 2`.** Requirement 11.1 to 11.3 does not say what happens there. The GDD calls it "count ±2" and ambiguous.
8. **`door` and `quiet-room` fixtures are skipped** until re-recorded, so Requirement 21.10 is partly unverified at first.

## Task-ordering implications

Requirement 23 asks for a vertical slice first, Judges and their property tests before the screens that call them, tasks of about 45 minutes, and the app building after every task. The design implies this order:

1. **Scaffold** (`package.json`, `tsconfig`, `vite.config.ts`, `index.html`, vitest project, cruiser rule, `css.d.ts`, empty `main.tsx`). Run `typecheck`, `lint:deps` and `test`.
2. **Judges and properties, tests first** (`knock`, `hum`, `silence`, `final`): P3, P4, P8, then P2.
3. **`progression.ts`, `plan.ts`, `listen.ts`**: P1 and P5 written before `plan.ts`; Listener tests with `knock-3-even`.
4. **`machine.ts` and `script.ts`**: P7 and the machine examples. Include only the hum, name, kitchen, hive 1 and a stub-ending path first, with the other beats added behind the same reducer later.
5. **Minimal audio**: `gain.ts` (P10), `cues.ts` for `hive-wake`, `play.ts`, and the `knock` voice. No Bed yet.
6. **Slice in tap mode**: `session`, `input` (`TapHouseGate`), `ticker`, `session-clock`, `director`, then Title → content note → tap path → Prologue → Hive 1 → stub ending as plain screens. The mic stays out of this slice because hum is a hold and silence is hands-off. This must be playable inside the first two hours.
7. **Remaining beats**: kitchen clock, "Was it you?", Hive 2, Hive 3, notebook (P9), last hive, three endings, "Return to the last hive", "Begin again", About.
8. **Mic path**: detectors, `capture`, mic explainer, `MicCheck` wrapper, denied-mic fallback, 3 s no-level offer, onset threshold switch.
9. **Audio finish**: custom voices, Bed, cue gap tests.
10. **HUD and accessibility**: the HUD components, captions and pulses everywhere, reduced motion, focus and target sizes, stage scaling, fonts.
11. **Leave and hidden tab**: `stopAll`, Esc, suspend and resume, privacy and purity scan.
12. **Fixture tests and integration tests**, then `[IF TIME]` items in the order above.
13. **Final checks**: `npm test`, `npm run typecheck`, `npm run lint:deps`, empty diff under `packages/`.
