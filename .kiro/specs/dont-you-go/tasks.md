# Implementation Plan: DON'T YOU GO

## Overview

TypeScript (strict, ESM), React 19, Vite, Vitest and fast-check, all already in the root `package.json`. The plan builds a playable vertical slice first (Title, Prologue, Hive 1, stub ending, all by tap), then fills in the rest of the tonight cut, then the mic path, HUD polish, Leave and privacy checks, then the `[IF TIME]` items.

Ordering rules used throughout:

- The app builds, starts and passes `npm test` after every task. Each task is about 45 minutes or less.
- The slice (tasks 1 to 4) uses **early versions** of some modules. Each early version names what a later task completes: `silence.ts` (6.1), `machine.ts` (7.3, 7.4), `script.ts` (7.1), `cues.ts` (9.1), `director.ts` (10.1), the HUD (12.1). Judges exist before any screen that calls them. Their property tests follow the slice, because the slice cannot wait for them.
- `packages/` never changes. `dependency-cruiser` and Vitest are configured by root files only (task 1.2).
- No task needs a new dependency. Two items need your input and are not tasks: (1) `npm install` may be needed once after task 1.1 so npm links the new workspace (no new package is downloaded); (2) the self-hosted `woff2` font files named in task 12.3 must be supplied by you. The task falls back to Georgia until then. If either answer is "add a package", stop and ask.
- Property tests use `pbtParams()` from `tests/helpers/pbt.ts` (100 runs locally, 200 in CI), import the app and the kit by package name, and read no clock.

## Tasks

- [x] 1. Scaffold the app and wire the root tooling
  - [x] 1.1 Create the app skeleton in `apps/dont-you-go`
    - Add `package.json` (name `dont-you-go`, `type: module`, `exports` map from the design, workspace deps `@earworm/*` as `"*"`, `react`, `react-dom`, scripts `dev`, `build`, `preview`, `typecheck`), `tsconfig.json` extending the root with `include: ["src"]`, `vite.config.ts`, `index.html` loading `/src/ui/main.tsx`, `src/ui/css.d.ts`, and a `main.tsx` that renders a placeholder. Copy conventions from `apps/foley-booth`.
    - Create empty `src/` folders named in the design only when a task fills them.
    - Run `npm run typecheck`. Do not edit anything under `packages/`.
    - _Requirements: 22.1, 22.2, 22.7, 22.8, 22.11_

  - [x] 1.2 Edit the root files: `vitest.config.mts` and `.dependency-cruiser.js`
    - `vitest.config.mts`: add project `dont-you-go-logic` (node, `tests/dont-you-go/logic/**/*.test.ts`, `provide: { pbtRuns }`, `testTimeout: 60_000`). Add `tests/dont-you-go/integration/**/*.test.ts` to the `browser` project and `tests/dont-you-go/ui/**/*.test.{ts,tsx}` to the `ui` project.
    - `.dependency-cruiser.js`: extend the pure rule to `apps/dont-you-go/src/(judge|story|machine|progression|plan|listen|notebook|audio/gain|audio/cues)` (no `packages/(browser|ui)`, no React). Extend the "no ui" rule so `runtime`, `audio`, `judge` and `story` never import `^apps/dont-you-go/src/ui/`.
    - Run `npm run lint:deps` and `npm test` with zero tests in the new projects (the config must still load).
    - _Requirements: 22.1, 22.9, 21.1, 21.9_

- [x] 2. Pure foundations for the slice (early versions where noted)
  - [x] 2.1 Write `src/progression.ts`
    - Constants (candle 22 min, strike 45 s, bonus 30 s, 3 strikes, `MAX_TICK_DELTA_MS`), `THRESHOLDS` (GDD §5.9), `WAKE_PATTERNS`, the default note, `BeatSpec`/`StepSpec` types and `BEATS` for the full tonight cut (hum, name, kitchen, hive1 to hive3, notebook, last-hive), `HIVE_COUNT`.
    - Hive 1, 2, 3 steps exactly as in the design table. This is the only file holding beat data.
    - _Requirements: 8.9, 9.7, 10.2, 10.3, 10.4, 10.5, 11.9, 11.10, 12.1, 22.3_

  - [x] 2.2 Write `src/story/script.ts` (slice subset, early version)
    - Typed `L` record with only the lines the slice needs (L1 to L9, L22 to L26, content note, mic explainer, tap explainer, one stub ending line) plus the `CAPTIONS` table from GDD §5.6. Text copied word for word from GDD §5.5. Task 7.1 adds the rest.
    - _Requirements: 1.2, 2.1, 3.3, 5.1, 19.2, 22.4_

  - [x] 2.3 Write `src/judge/knock.ts`
    - `judgeKnock(target, reply, replaysUsed)` using `match` from `@earworm/core`: accept, ambiguous, fail, per the design partition (including score ≥ 0.60 with missed + extra ≥ 2 as ambiguous).
    - No DOM, React or `@earworm/browser` imports.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.9, 11.11, 21.1_

  - [x] 2.4 Write `src/judge/hum.ts`
    - `summarisePitch`, `summariseHold`, `foldedCents`, `judgeHum` (voiced ≥ 0.8 × target, ≤ 300 cents after octave folding, `midi: null` in tap mode). Use `segment()`; on `!ok` return `voicedMs: 0`.
    - _Requirements: 3.5, 5.3, 5.4, 11.5, 11.6, 11.7, 11.11, 21.1_

  - [x] 2.5 Write `src/judge/silence.ts` (early version)
    - `startSilence` and `silenceStep` with `tick` and `event` inputs: elapsed grows only while running and not speaking; any tap press or gated `sound-start` breaks; `elapsedMs >= requiredMs` is `kept`. No "Was it you?" yet. Task 6.1 adds `asking`, `answer` and the 250 ms rule.
    - _Requirements: 6.3, 8.6, 11.8, 11.11, 13.5, 21.1_

  - [x] 2.6 Write `src/plan.ts`
    - `seedFrom`, `planRun` (inline mulberry32, pans, three Gran variants per count of 4 and 5), `pickGran` (lowest `match` score, other hit count than the name).
    - _Requirements: 16.11, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_

  - [x] 2.7 Write `src/listen.ts`
    - Pure `openListen`/`listenStep` (120 ms debounce, 2,000 ms quiet close, 10 s idle close, `targetHits + 2` max, ignore events before `openAtMs`, onsets only) and the `listen()` wrapper that subscribes to an `EventSource` and a `Ticker` and returns `{ done, cancel }`. No clock reads.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_

  - [x] 2.8 Write `src/machine.ts` (early version) and the `SessionEvent` type in `src/notebook.ts`
    - `GameState`, `GameEvent`, `Effect`, `initialState`, `reduce` for: title, content note, mic explainer, tap path, intro, humNote (two failed hums store the default note, no strike), knockName (3 to 6 hits), hive 1 steps, `TICK` with the 250 ms delta cap, strikes (45 s, three leave the hive), +30 s clean-hive bonus, and a stub ending (`told`) after hive 1. `LEAVE` goes to `left`.
    - `notebook.ts` holds only the `SessionEvent` type for now (task 8.1 adds the builder).
    - Tasks 7.3 and 7.4 add kitchen, "Was it you?", hives 2 and 3, notebook, last hive, all endings, return and begin again.
    - _Requirements: 3.6, 5.5, 5.6, 5.7, 5.8, 8.4, 8.7, 8.8, 12.1, 12.2, 12.3, 12.7, 22.5_

- [x] 3. Audio and runtime for the slice (tap mode only)
  - [x] 3.1 Write `src/audio/gain.ts` and `src/audio/cues.ts` (early version)
    - `clampGain` with `GAIN_CAP` (0.35, 0.5, 0.07). `planCue` for `hive-wake` only: the knock plan from `WAKE_PATTERNS`, each knock ≤ 400 ms with gaps ≥ 600 ms, caption from `CAPTIONS`, `overlapsListening: true`. Task 9.1 adds the other cues.
    - _Requirements: 1.5, 1.6, 8.2, 13.3, 19.1, 22.6_

  - [x] 3.2 Write `src/audio/play.ts`
    - `play(ctx, plan, atMs)`: clamp gain, `synth.schedule` with the built-in `knock` voice (never `ungated`), catch `KitError` and skip the sound, return `{ startMs, endMs, speakingUntilMs }` with the 250 ms tail, and call `onSpeaking`.
    - _Requirements: 13.1, 13.2, 22.6_

  - [x] 3.3 Write `src/runtime/session.ts`, `session-clock.ts` and `ticker.ts`
    - `createSession(engine)`: gate (`tailMs: 250`), calibration store, synth, tap source, capture pipeline (not started). Fresh objects per session.
    - `session-clock.ts` is the only reader of `Date.now` (wall-clock offset, `formatClock`, seed).
    - `ticker.ts`: rAF loop emitting `engine.now()`.
    - _Requirements: 13.2, 17.1, 20.7, 22.1_

  - [x] 3.4 Write `src/runtime/input.ts`
    - `TapHouseGate` that drops tap `onset` and `release` events inside speaking spans. `gate.wrap(capture)` and `gate.wrap(tap)` as the spec words it, and an `activeSource` subject switching between mic and tap.
    - _Requirements: 3.4, 13.1, 13.2, 13.6_

  - [x] 3.5 Write `src/runtime/director.ts` (early version)
    - Store with `getSnapshot`, `subscribe`, `dispatch`. Interprets `cue` (via `planCue` and `play`), knock tasks (via `listen` and `judgeKnock`), hold tasks (via `summariseHold` and `judgeHum`) and silence tasks (via `silenceStep`) in tap mode, and exposes the `speaking` flag and the latest caption. Task 10.1 extends it to every task kind.
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.6, 13.1, 13.5, 14.1_

- [x] 4. Vertical slice UI: Title to Hive 1 to stub ending, by tap
  - [x] 4.1 Build the UI shell
    - `tokens.css` from `docs/ui-spec.md`, `Stage` (fixed 1440 × 810 for now), `Button`, `Panel`, `Prompt`, `App.tsx` phase router, `main.tsx` creating the session and director. Real `<button>`s, 44 px targets, visible focus.
    - _Requirements: 19.10, 19.11, 19.13, 22.1_

  - [x] 4.2 Add the Title, Content note, Mic explainer and Tap explainer screens, and a Leave control
    - Content note buttons start unselected and unfocused. Mic explainer has two equal-weight choices. In this task "Use microphone" is wired to the tap path as a placeholder; task 11.2 calls `capture.start()`. `TopNav` Leave on every screen.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.3, 2.4, 3.1, 3.3, 20.6_

  - [x] 4.3 Add the Prologue screens
    - Intro lines L1 to L5, "Hum your note" (2 s hold in tap mode, retry line without a strike), "Knock your name" (3 to 6 taps, retry line below 3), `RhythmStrip` showing the real rhythm as gold dots with real spacing.
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9_

  - [x] 4.4 Add the Hive 1 screens and the minimal HUD
    - Act II card, wake step with "Hear it again" (2 replays), tell step (2 s hold), keep-still step (6 s while the hive answers), told line L26. Minimal `CandleTimer`, `StatusLine`, `CaptionBar`, `StateLine` ("The house is speaking." while gated) and `VerbRule`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 13.1, 13.6, 19.4_

  - [x] 4.5 Add the stub ending and the Left screen
    - A plain Told screen reached after Hive 1, with "Begin again". Esc and Leave call `stopAll` (basic form) and show the Left screen with a button back to the Title. Task 10.6 builds the real endings and task 13.1 completes the stop handlers.
    - _Requirements: 18.1, 20.1, 20.2, 23.2_

- [x] 5. Checkpoint - slice is playable by tap
  - Ensure `npm test`, `npm run typecheck` and `npm run lint:deps` pass. Play Title to stub ending by tap. Ask the user if questions arise.

- [x] 6. Complete the judges and their property tests
  - [x] 6.1 Complete `src/judge/silence.ts`
    - Add the `asking` status, `answer` input, `askedOnce` (one check per task), `notMeAtMs`, mic breaks by `sound-start` or an onset with no `sound-start` within 120 ms, and the 250 ms rule. A pause while `asking`. Neither answer costs anything.
    - _Requirements: 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 11.8_

  - [x] 6.2 Write `src/judge/final.ts` and `src/judge/index.ts`
    - `judgeFinal(reply, name, gran)`: chosen only when best ≥ 0.55 and margin ≥ 0.10, otherwise `unclear` with both scores.
    - _Requirements: 16.2, 16.3, 16.4, 16.5_

  - [ ]\* 6.3 Write property test for hum octave invariance
    - **Property 3: Hum octave invariance**
    - **Validates: Requirements 5.3, 11.6, 21.4**
    - File `tests/dont-you-go/logic/hum.test.ts`. Use integer cents and an epsilon of 1e-9 at the 300 cent boundary.

  - [ ]\* 6.4 Write property test for tap equivalence
    - **Property 4: Tap equivalence**
    - **Validates: Requirements 3.4, 3.5, 11.5, 21.5**
    - Add to `hum.test.ts`; the silence half goes in `silence.test.ts`.

  - [ ]\* 6.5 Write property test for the knock verdict partition
    - **Property 8: Knock verdict partition**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.9**

  - [ ]\* 6.6 Write property test for silence stability
    - **Property 2: Silence stability**
    - **Validates: Requirements 6.3, 6.5, 7.1, 7.2, 7.5, 7.6, 11.8, 21.3**
    - Use synthetic constant-RMS frames. If a boundary case crosses the 10 dB onset threshold, tighten the generator, not the judge.

  - [ ]\* 6.7 Write property test for name versus Gran
    - **Property 1: Name versus Gran**
    - **Validates: Requirements 16.11, 17.4, 17.5, 21.2**
    - If the ±40 ms jitter bound falsifies, shrink the bound or widen `granPool` and record the change in `requirements.md`. The "never `swarm`" half must hold regardless.

  - [ ]\* 6.8 Write property test for seed determinism
    - **Property 5: Seed determinism**
    - **Validates: Requirements 17.1, 17.3, 17.6, 21.6**

  - [ ]\* 6.9 Write unit tests for the Listener
    - Replay `knock-3-even` through `createReplaySource` with a manual ticker. One example each for the 120 ms debounce, 2,000 ms quiet close, 10 s idle close and `targetHits + 2` close.
    - _Requirements: 14.2, 14.3, 14.4, 14.5, 14.7_

- [x] 7. Complete the script and the state machine
  - [x] 7.1 Complete `src/story/script.ts`
    - All lines L1 to L45, Told, Swarm and Unrung endings, About the customs, notebook line templates, forgetting line, full `CAPTIONS`. Word for word from GDD §5.5 and §5.6.
    - _Requirements: 15.6, 18.1, 18.2, 18.3, 18.8, 19.2, 22.4_

  - [ ]\* 7.2 Write the story and progression data tests
    - Each `script.ts` string equals the GDD text. `progression.ts` matches GDD §5.2a for the three hives.
    - _Requirements: 22.3, 22.4_

  - [x] 7.3 Extend `src/machine.ts`: kitchen, "Was it you?", hives 2 and 3
    - Kitchen beat with no strikes and the real-time clock-stopped record. `WAS_IT_YOU` handling. Hive 2 (name cue, resist step: a knock is a strike and logs `answered-name`; hum 3 s) and Hive 3 (hum cue, 5-knock wake with no replay, hum 4 s, still 10 s with creaks). Ambiguous replies replay free up to twice. Hive leaves at 3 strikes and moves on. Pause on `HIDDEN` and `VISIBLE`.
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 12.2, 12.3, 12.4, 12.9, 20.3, 20.4_

  - [x] 7.4 Extend `src/machine.ts`: Act III, endings and restart
    - Notebook, last hive (`judgeFinal` verdicts, "Who?" retry, rhythm dots after two tries, 20 s silence option shown after the first unclear try or immediately under 2 minutes of candle), Told, Swarm and Unrung, candle at zero selecting Unrung, all hives left selecting Swarm, `RETURN_LAST_HIVE`, `BEGIN_AGAIN`, `ABOUT`, `BACK`, `endingsFound` in memory, an ending set once and fixed.
    - _Requirements: 12.5, 12.6, 12.8, 15.1, 16.1, 16.5, 16.6, 16.7, 16.8, 16.9, 16.10, 18.4, 18.6, 18.7, 18.8, 18.9_

  - [ ]\* 7.5 Write property test for always completable
    - **Property 7: Always completable**
    - **Validates: Requirements 12.2, 12.3, 12.5, 12.6, 12.8, 12.9, 21.7**
    - File `tests/dont-you-go/logic/machine.test.ts`: arbitrary gameplay event arrays, then a passing driver.

  - [ ]\* 7.6 Write machine example tests
    - No strikes in the kitchen, +30 s for a clean hive, third strike leaves the hive, `RETURN_LAST_HIVE` keeps name and note, `BEGIN_AGAIN` clears them, candle ticks keep running while speaking.
    - _Requirements: 6.2, 8.8, 12.2, 12.3, 12.7, 18.6, 18.7_

- [x] 8. Notebook
  - [x] 8.1 Complete `src/notebook.ts`
    - `buildNotebook(log, nowMs, { mode, fmt })` and `noteName`. One line per logged event kind plus the closing line, sorted by time, tap wording and no note name in tap mode, name line with the real knock count and the pattern dots.
    - _Requirements: 15.2, 15.3, 15.4, 15.5, 15.7, 15.8_

  - [ ]\* 8.2 Write property test for notebook contents
    - **Property 9: Notebook contents**
    - **Validates: Requirements 15.2, 15.3, 15.7, 15.8**

- [x] 9. Complete the audio
  - [x] 9.1 Complete `src/audio/cues.ts` and write `src/audio/voices.ts`
    - Cue plans for `kitchen-tick`, `hive-answer`, `hive-name`, `hive-hum`, `creak`, `chime`, `hive-wake` (seeded pans), with captions. Register `tick-L/C/R`, `hive`, `keyknock`, `creak` voices per synth (voice builders never call `start()`); register them in `session.ts`. The name and hum-first cues play before the Listener opens and are exempt from the 400 ms limit.
    - _Requirements: 4.3, 8.2, 9.1, 10.1, 10.3, 13.3, 17.2, 19.1_

  - [x] 9.2 Write `src/audio/bed.ts` and hook it into the director
    - `createBed(ctx)`: ungated, low-passed noise, 55 Hz layer for Act I, band-passed layer for Act II, compressor, master ≤ 0.5, 1.5 s ramps, nothing pitched above 80 Hz, `start`, `setAct`, `setMaster`, `stop`.
    - _Requirements: 4.2, 13.4, 22.5_

  - [ ]\* 9.3 Write gain and cue tests
    - **Property 10: Gain clamp**
    - **Validates: Requirements 1.5, 1.6, 22.6**
    - Also a unit test: every plan with `overlapsListening` has sounds ≤ 400 ms and gaps ≥ 600 ms (Requirement 13.3).

- [x] 10. Remaining screens and the full director
  - [x] 10.1 Extend `src/runtime/director.ts` to every task kind
    - Name-pattern cue and hum-first cue, replay of the target on `HEAR_AGAIN` or an ambiguous reply (fresh Listener), "Was it you?" prompts with the silence timer paused, final-choice Listener, 20 s countdown task started only when the countdown mounts, kitchen real-time record via `session-clock`, Bed `setAct`.
    - _Requirements: 7.4, 9.3, 9.4, 10.6, 13.5, 16.7, 16.9, 17.2_

  - [x] 10.2 Add the kitchen clock, Clock stopped and "Was it you?" screens
    - Act I card, "Stopped at {HH:MM}" with the player's local time, the paused bar while the panel is open, both choices costless.
    - _Requirements: 6.1, 6.4, 6.5, 7.1, 7.2, 7.3, 7.4, 7.7, 19.11_

  - [x] 10.3 Add the Hive 2 and Hive 3 screens, Hive leaves and Back door
    - Name-knock caption, House_Speaking state, "It hums first" screen, no replay on Hive 3, L33 on leaving, L34 at the back door.
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6, 10.1, 10.2, 10.7, 12.3, 12.4, 19.11_

  - [x] 10.4 Add the Act III card and the Notebook screen
    - Notebook from `buildNotebook`, real Name_Pattern dots, L38 to L40 and a Continue button.
    - _Requirements: 15.1, 15.5, 15.6, 19.11_

  - [x] 10.5 Add the Last hive screen
    - L42 to L45, "Who?" retry, both rhythms as dots after two unclear tries, the silence option with a visible 20 s countdown.
    - _Requirements: 16.1, 16.5, 16.6, 16.7, 16.8, 16.10, 19.11_

  - [x] 10.6 Add the Told, Swarm, Unrung and About screens, and the after-ending controls
    - Told, Swarm and Unrung with HUD hidden, ticking cue and caption for Unrung, endings-found list with "1 still hidden", "Return to the last hive", "Begin again", "About the customs" with Back, "Leave", the forgetting line. Replaces the stub from task 4.5.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9_

- [x] 11. Microphone path
  - [x] 11.1 Extend the session, input and director for the mic
    - Detectors (onset, pitch, sound, level) created once and passed to both `createCalibrator` and `capture.start({ detectors })`. Mic mode through `gate.wrap(capture)`. Hum capture via `summarisePitch` with `frameIntervalMs`. Onset threshold 14 dB when the floor is above -40 dBFS, otherwise 10 dB. Calibrator wrapper that measures the noise floor only and sets latency to 0.
    - _Requirements: 4.2, 4.6, 5.3, 11.6, 13.2_

  - [x] 11.2 Add the Mic check screen and wire the mic explainer
    - "Use microphone" calls `capture.start()` only on click. `permission-denied`, `no-device` and `canUseMic() === false` switch to tap mode without error styling. Wrap `MicCheck` from `@earworm/ui` and restyle it by CSS on its `data-testid` hooks. Chime through `play()`, one-knock tick with "Heard.", "Play with taps" always visible, 3 s no-level offer.
    - _Requirements: 2.2, 3.1, 3.2, 3.7, 4.1, 4.3, 4.4, 4.5, 4.7_

  - [ ]\* 11.3 Write integration tests for the mic path
    - Fake kit in the browser project (`tests/dont-you-go/integration/`): `capture.start` is not called before "Use microphone", a rejected start lands on the Tap_Explainer, the noisy floor sets the 14 dB threshold.
    - _Requirements: 2.2, 3.2, 4.6_

- [x] 12. HUD, captions, pulses and accessibility
  - [x] 12.1 Complete the HUD components
    - `CandleTimer` (`role="img"`, `aria-label="Candle: {n} minutes left"`, wax height 470 × minutes / 22, flame from `useInputLevel`), `ActLabel`, `HiveRow` with `Tally` (`aria-label="Hive 2: told"`), `StatusLine` with `role="status"`, `VerbRule`, `OrnateBar` (`role="progressbar"`), `MicMeter`, `HumRing`.
    - _Requirements: 19.4, 19.5, 19.6, 19.7, 19.10, 19.11_

  - [x] 12.2 Add captions and pulses for every sound and input
    - Hollow `Ring` for house sounds, filled gold dot for the player's. Captions at 20 px or larger from the GDD §5.6 table. Reduced motion replaces pulses with an opacity step and freezes the flame.
    - _Requirements: 19.1, 19.2, 19.3, 19.8, 19.12_

  - [x] 12.3 Scale the stage and add fonts
    - `Stage` scales 1440 × 810 to fit with a `#0A0806` letterbox. `@font-face` rules for self-hosted `woff2` files in `public/fonts/`, falling back to Georgia. 44 px targets and visible focus checked on every control. Gold `#C98A3A` only where the UI spec allows. Art is background only in `public/art/`.
    - _Requirements: 19.9, 19.10, 19.13, 22.12_

  - [ ]\* 12.4 Write UI tests
    - Content note buttons start unselected, every control is a `<button>` with a 44 px target and an accessible name, `CandleTimer` label and wax height, `HiveRow` labels, reduced motion removes pulses, keyboard play from Title to Hive 1 with Space and Enter, `MicCheck` imported from `@earworm/ui`.
    - _Requirements: 1.3, 19.5, 19.7, 19.12, 19.13, 4.7_

- [x] 13. Leave, hidden tab and privacy
  - [x] 13.1 Write `src/runtime/stop.ts` and finish the handlers
    - Esc and Leave dispatch `LEAVE`; `stopAll` runs `capture.stop()`, `tap.stop()`, `synth.stop()` and `bed.stop()` in parallel. `visibilitychange` suspends and resumes the `AudioContext` through a narrow cast and dispatches `HIDDEN` and `VISIBLE`. Back to the Title builds a fresh session.
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.6_

  - [ ]\* 13.2 Write the privacy and purity scan
    - No `fetch`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB` or `sendBeacon` in `apps/dont-you-go/src`. No `Date.now`, `performance.now` or `currentTime` outside `runtime/` and `audio/play.ts`. `git diff --stat -- packages` is empty.
    - _Requirements: 11.11, 14.6, 20.5, 20.7, 22.2_

  - [ ]\* 13.3 Write integration tests for Leave and hidden tab
    - Leave calls `capture.stop`, `tap.stop` and `synth.stop` within 100 ms. A tap during a cue is dropped by `TapHouseGate`. A hidden tab suspends and resumes the context.
    - _Requirements: 13.1, 20.1, 20.3, 20.4_

- [ ] 14. Fixture tests
  - [ ]\* 14.1 Write fixture tests through `createReplaySource`
    - `knock-3-even` is accepted against Hive 1. `fan` passes a 10 s silence. `door` causes at most one break and `quiet-room` passes a silence; both are `pending: "re-record"` in the manifest, so they run as visible skips until re-recorded.
    - _Requirements: 21.10_

- [x] 15. Checkpoint - tonight cut complete
  - Ensure all tests pass, ask the user if questions arise. Play every ending by tap and, if a microphone is available, once by mic.

- [ ] 16. [IF TIME] Optional items, in priority order
  - [ ]\* 16.1 Dead bell
    - 8 s Keep_Still beat at the bell that cannot fail, with the bell cue (outside any listening window) and caption. New beat entry in `BEATS`, machine treats it like `clock` with no strikes, screen 27.
    - _Requirements: 24.1, 24.8_

  - [ ]\* 16.2 Hall clock and note card
    - Knock-clock beat with Gran's knock from `pickGran`, 6 s silence, the note card (L18 to L21) and a shortened chime voice. Screens 14 and 15.
    - _Requirements: 24.2, 24.8_

  - [ ]\* 16.3 Scare 1, three knocks inside the house
    - `three-knocks` cue with `cls: "scare"`, played after Hive 1, with jump-scare on and off variants using the existing `GAIN_CAP`.
    - _Requirements: 24.3, 24.8, 1.5, 1.6_

  - [ ]\* 16.4 Pause and Settings
    - `pause` and `settings` phases, in-memory settings read by `play()`, screens 33 and 34, `TopNav` Pause.
    - _Requirements: 24.4, 24.8_

  - [ ]\* 16.5 Noisy-room prompt
    - Phase between `micCheck` and `intro` when the noise floor is above -35 dBFS, screen 6, reusing the switch-to-taps path.
    - _Requirements: 24.5, 24.8_

  - [ ]\* 16.6 Fourth hive
    - Add `hive4` to `BEATS`. Hum-first and zero replays move to hive 4. `HIVE_COUNT` and `HiveRow` update from the data.
    - _Requirements: 24.6, 24.8_

  - [ ]\* 16.7 Bedroom clock
    - `{ id: "bedroom", kind: "clock", seconds: 10, strikesLive: true }` after the kitchen with a creak at 5 s. First live-strike beat and first to use "Was it you?".
    - _Requirements: 24.7, 24.8_

- [x] 17. Final checkpoint - `npm test`
  - Run `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 18. Final checkpoint - `npm run typecheck`
  - Run `npm run typecheck`. Ensure it passes, ask the user if questions arise.

- [x] 19. Final checkpoint - `npm run lint:deps`
  - Run `npm run lint:deps` and confirm `git diff --stat -- packages` is empty. Ask the user if questions arise.

## Notes

- Tasks marked `*` are optional. Task 16 items are `[IF TIME]` work and are cut from the bottom without rework. Tasks 6.3 to 6.9, 7.2, 7.5, 7.6, 8.2, 9.3, 11.3, 12.4, 13.2, 13.3 and 14.1 are test tasks.
- P6 (ramp invariance) is out of this cut (Requirement 21.8). P8, P9 and P10 go beyond the six properties the requirements list; drop them first.
- Early versions in tasks 2.2, 2.5, 2.8, 3.1, 3.5 and 4.2 to 4.5 are completed by tasks 7.1, 6.1, 7.3 and 7.4, 9.1, 10.1 and 10.2 to 10.6.
- `door` and `quiet-room` fixtures stay skipped until re-recorded, so Requirement 21.10 is partly unverified at first.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7"] },
    { "id": 2, "tasks": ["2.8", "3.1", "3.3"] },
    { "id": 3, "tasks": ["3.2", "3.4"] },
    { "id": 4, "tasks": ["3.5"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2"] },
    { "id": 7, "tasks": ["4.3"] },
    { "id": 8, "tasks": ["4.4"] },
    { "id": 9, "tasks": ["4.5"] },
    {
      "id": 10,
      "tasks": [
        "6.1",
        "6.2",
        "6.3",
        "6.5",
        "6.7",
        "6.8",
        "6.9",
        "7.1",
        "8.1",
        "9.1"
      ]
    },
    { "id": 11, "tasks": ["6.4", "6.6", "7.2", "7.3", "8.2", "9.2", "9.3"] },
    { "id": 12, "tasks": ["7.4", "14.1"] },
    { "id": 13, "tasks": ["7.5", "7.6", "10.1"] },
    { "id": 14, "tasks": ["10.2", "11.1"] },
    { "id": 15, "tasks": ["10.3"] },
    { "id": 16, "tasks": ["10.4"] },
    { "id": 17, "tasks": ["10.5"] },
    { "id": 18, "tasks": ["10.6"] },
    { "id": 19, "tasks": ["11.2", "12.1"] },
    { "id": 20, "tasks": ["11.3", "12.2"] },
    { "id": 21, "tasks": ["12.3", "13.1"] },
    { "id": 22, "tasks": ["12.4", "13.2", "13.3"] },
    { "id": 23, "tasks": ["16.1"] },
    { "id": 24, "tasks": ["16.2"] },
    { "id": 25, "tasks": ["16.3"] },
    { "id": 26, "tasks": ["16.4"] },
    { "id": 27, "tasks": ["16.5"] },
    { "id": 28, "tasks": ["16.6"] },
    { "id": 29, "tasks": ["16.7"] }
  ]
}
```
