# Implementation Plan: Foley Booth

## Overview

Build `apps/foley-booth/` in TypeScript (as in design.md), pure logic first and tests first, then a thin runtime and UI. Task 4 ends with a playable slice in tap mode: record one layer, replay it. Everything after that adds safety, mic, captions, checks and polish. Budget is about 4 hours, shown as a rough time per task. No change under `packages/`, no new dependency. Tests import `@earworm/*`, `foley-booth/logic` and `foley-booth/story` by name. Property tests use `pbtParams()` from `tests/helpers/pbt.ts` (100 runs locally, 200 in CI) and are tagged `Feature: foley-booth, Property N: ...`.

## Tasks

- [x] 1. Scaffold the app and wire the repo (about 20 min)
  - [x] 1.1 Create `apps/foley-booth/` skeleton
    - Copy `package.json`, `tsconfig.json`, `vite.config.ts` and `index.html` from `apps/do-as-i-do`. Set the name, keep the same dependencies and versions, and add `exports` for `./logic`, `./story`, `./runtime` and `./ui`.
    - Add empty `src/{logic,runtime,ui,story}/index.ts` files.
    - _Requirements: 10.2, 10.3, 10.4_
  - [x] 1.2 Add the Vitest project and widen the boundary rules
    - In the root `vitest.config.mts`, add the `foley-booth-logic` project after `do-as-i-do-logic` (node, `tests/foley-booth/logic/**/*.test.ts`, `provide: { pbtRuns }`, `testTimeout: 60_000`).
    - Add `tests/foley-booth/integration/**/*.test.ts` to the `browser` include and `tests/foley-booth/ui/**/*.test.{ts,tsx}` to the `ui` include.
    - In `.dependency-cruiser.js`, change the two do-as-i-do rules from `apps/do-as-i-do/` to `apps/(do-as-i-do|foley-booth)/`.
    - _Requirements: 10.1, 10.2, 10.3_
  - [x] 1.3 Write `.kiro/steering/foley-booth.md`
    - Front matter `inclusion: fileMatch` and `fileMatchPattern: apps/foley-booth/**`.
    - Body states the six rules of Requirement 10.5, one line each.
    - _Requirements: 10.5_
  - Done when: `npm run typecheck` and `npm run lint:deps` pass, `npx vitest --run --project foley-booth-logic` reports no failures (no test files is fine, use `--passWithNoTests`), and `git diff --stat -- packages` is empty.

- [~] 2. Pure logic core, tests first (about 40 min)
  - [ ]\* 2.1 Write the failing tests for timing, layer store and plan
    - `tests/foley-booth/logic/timing.test.ts`: **Property 1: Timing round trip**, **Property 3: Bounds and order**, **Property 4: Tap equivalence**, **Property 5: Latency applied once** (includes a source scan finding no `latencyMs` under `apps/foley-booth/src`).
    - `tests/foley-booth/logic/layer-store.test.ts`: **Property 2: Layer independence**, including that a discarded pass leaves the store unchanged.
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.2, 2.3, 3.1, 3.2, 3.3, 4.6, 6.4**
  - [-] 2.2 Implement `src/logic/`
    - `constants.ts` and `types.ts` (D, Lookahead, count step, caption and pulse ms, `LayerId`, `LayerStore`, `CompareMode`, `ScheduledSound`).
    - `clip.ts` (`clipMs`, `acceptHit` with no debounce), `layer-store.ts` (`emptyStore`, `commitPass`, `clearAll`), `schedule-plan.ts` (`replayStartFor`, `planSchedule` for all three modes, no rounding), `count-in.ts` (`countInStep`), and `index.ts`.
    - `planSchedule` takes the voice per layer from a `LAYER_VOICE` map; add that map to `src/story/voices.ts` as a three-line stub if task 3 has not run yet, and task 3.3 completes the file.
    - No DOM, no clock reads, no `@earworm/browser`, no React.
    - _Requirements: 1.3, 1.4, 1.6, 2.1, 2.2, 2.3, 2.5, 3.1, 3.2, 3.3, 10.1_
  - Done when: the tests from 2.1 pass with `npx vitest --run --project foley-booth-logic`, `npm run typecheck` passes, and `npm run lint:deps` passes. (If 2.1 is skipped, run a one-line `acceptHit` and `planSchedule` check in a scratch test and delete it.)

- [ ] 3. Scene and voice data, tests first (about 30 min)
  - [ ]\* 3.1 Write the failing tests for scene and story data
    - `tests/foley-booth/logic/scene-frame.test.ts`: **Property 6: Scene determinism**, including values outside `[0, D]` equalling the frame at the nearest end, and picture cues (door open, slam, candle) landing at the times in `SCENE`.
    - `tests/foley-booth/logic/story.test.ts`: `creak.durationMs < 400`, each recipe layer ends within its `durationMs`, voices `step`, `creak`, `slam` all present, and a scan of `src/logic` and `src/story` for `Date.now`, `performance.now`, `currentTime` and `Math.random`.
    - **Validates: Requirements 9.1, 9.3, 9.4, 9.5, 9.6, 10.1**
  - [ ] 3.2 Implement the scene
    - `src/story/scene.ts` (`SCENE` times, `doorKeyframes`) and `src/logic/scene-frame.ts` (`sceneFrame(clipMs)`, pure, clamped, flicker from sines, no `Math.random`). Export both through the index files.
    - _Requirements: 9.1, 9.3, 9.6_
  - [ ] 3.3 Implement voice and caption data
    - `src/story/voices.ts` (`VOICE_RECIPES` for `step`, `creak`, `slam` per the design table, plus `LAYER_VOICE`), `src/story/captions.ts` (`CAPTIONS`, `LAYER_LABEL`) and `src/story/index.ts`.
    - _Requirements: 5.4, 9.4, 9.5, 9.6_
  - Done when: `npx vitest --run --project foley-booth-logic` passes (or, if 3.1 is skipped, `npm run typecheck` passes and `sceneFrame(0)` and `sceneFrame(8000)` return without throwing in a REPL check).

- [ ] 4. Playable slice: record one layer in tap mode, replay it (about 60 min)
  - [ ] 4.1 Kit and voice interpreter in `src/runtime/`
    - `voice-interpreter.ts`: `buildVoice(recipe)` per the design (osc and noise layers, envelope, optional filter, fixed-seed noise buffer cached in a `WeakMap`).
    - `kit.ts`: `createSetupKit()` (engine, gate with mode `ignore-synth`, calibration store, capture) and `createPlayback(kit, pointerTarget)` returning a fresh `{ synth, tap }` with `step`, `creak`, `slam` registered by `registerVoice`.
    - _Requirements: 2.8, 4.5, 7.4, 9.4, 10.3_
  - [ ] 4.2 Booth state machine in `src/runtime/booth.ts`
    - Phases `setup`, `idle`, `countIn`, `pass`, `replay`. `record(layer)` runs the 3-step count-in, subscribes `gate.wrap(tap)` onsets only, applies `acceptHit`, and at `D` commits with `commitPass`. `play(mode)` builds a fresh plan and Synth, calls `synth.schedule` once per entry, and records a message naming the layer on a rejection without stopping the loop.
    - One `requestAnimationFrame` loop reads `engine.now()` and publishes a snapshot through `useSyncExternalStore`. No input is subscribed during replay.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.7, 2.1, 2.2, 2.4, 2.5, 2.6, 2.8, 3.1, 5.3_
  - [ ] 4.3 Minimal UI and entry point
    - `src/ui/main.tsx`, `App.tsx`, `Booth.tsx` (layer radio group, Record, Play, Clear all), `Stage.tsx` (SVG from `sceneFrame(engine.now() - startMs)`, also the tap `pointerTarget`) and `Timeline.tsx` (three rows with ticks). A temporary start button goes straight to Tap_Mode.
    - Other layers' ticks show during a pass and make no sound.
    - _Requirements: 1.1, 1.8, 1.9, 2.4, 3.3, 3.4, 4.5, 9.2_
  - [ ]\* 4.4 Write the end-to-end integration test with a fake kit
    - `tests/foley-booth/integration/slice.test.ts`: with a fake engine clock and fake Synth, record Footsteps with taps at known times, then Play. Assert `schedule` is called once per Hit with `replayStartMs + clipMs`, a late tap stays late, and a second Play builds a fresh Synth.
    - _Requirements: 1.2, 1.3, 2.1, 2.2, 2.3, 2.5, 3.1_
  - Done when: `npm run typecheck`, `npm run lint:deps` and the 4.4 test pass, and `npm run build -w apps/foley-booth` (or the app's build script) succeeds. At this point the app is playable by Space or tap: one layer, record, replay.

- [ ] 5. Space guard, Esc and hidden-tab stop (about 30 min)
  - [ ] 5.1 Add `spaceGuard` and stop handlers
    - `src/runtime/space-guard.ts`: capture-phase `keydown` and `keyup` on `window` calling `preventDefault()` for `code === "Space"` except in input, textarea, select or contenteditable. No `stopPropagation`. Installed at count-in start, removed on the first Space `keyup` after the pass ends or stops.
    - `src/runtime/stop.ts`: `installStopHandlers(win, doc, stopAll)` for Escape while `phase !== idle` and for `visibilitychange` to hidden.
    - _Requirements: 6.1, 6.2, 6.3, 8.2, 8.3_
  - [ ] 5.2 Add `stopAll()` and wire it into the booth and UI
    - Synchronous and idempotent, in the order the design gives: phase to `idle` and discard `passHits`, unsubscribe input, `tap.stop()`, `synth.stop()`, cancel the frame, `spaceGuard.release()`, then `void capture.stop().catch(report)`. Install the handlers once in `App.tsx` and remove them on unmount. Show an Esc hint.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 3.2_
  - [ ]\* 5.3 Write integration tests for stop and the Space guard
    - `tests/foley-booth/integration/stop.test.ts`: with a fake clock and fake kit, Esc during a pass, Esc during a replay and a hidden tab each stop within 100 ms, discard the partial pass and keep the store intact.
    - `tests/foley-booth/integration/space-guard.test.ts`: a focused button is not clicked by Space while a pass runs (the tap still counts), and Space and Enter do activate it when idle.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 8.2, 8.3_
  - Done when: the 5.3 tests pass and `npm run typecheck` passes.

- [ ] 6. Microphone setup and tap fallback (about 35 min)
  - [ ] 6.1 Build the setup screen
    - `src/ui/Setup.tsx`: "Use microphone" and "Use Space or tap". The mic path shows "Sound is analysed on this device. Nothing is recorded or sent." and a "Continue" button before any browser prompt. The `AudioContext` is created and resumed inside the first button handler.
    - _Requirements: 4.1, 4.2, 4.5, 7.2_
  - [ ] 6.2 Wire the mic path and the friendly fallback
    - On Continue call `capture.start()`. On `permission-denied`, `no-device` or `canUseMic() === false`, switch to Tap_Mode and show a `role="status"` line without error styling, and never mount MicCheck. On success mount `MicCheck` with the setup kit (capture, a setup-only tap, calibrator, store) and a "Done" button. `onSourceChange` stops the setup tap and switches mode. In mic mode, a pass subscribes `gate.wrap(capture)` onsets; a `capture.start()` failure during a pass discards it and falls back to Tap_Mode.
    - Add no latency correction of the app's own.
    - _Requirements: 1.2, 1.5, 4.3, 4.4, 4.6_
  - [ ]\* 6.3 Write UI tests for setup
    - `tests/foley-booth/ui/setup.test.tsx`: the privacy text appears before the prompt, a denied permission shows the friendly status line with no `role="alert"`, and "Use Space or tap" reaches the Booth with no microphone call.
    - _Requirements: 4.1, 4.2, 4.4, 4.5_
  - Done when: the 6.3 tests pass and `npm run typecheck` passes.

- [ ] 7. Captions and pulses (about 25 min)
  - [ ]\* 7.1 Write the failing cue tests
    - `tests/foley-booth/logic/cues.test.ts`: **Property 8: Cues follow the clock**, plus non-empty caption text for every layer.
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
  - [ ] 7.2 Implement `src/logic/cues.ts`
    - `liveCues(store, clipNowMs)` returning cues for Hits with `hitMs <= clipNowMs < hitMs + CAPTION_MS`, `pulse = max(0, 1 - age / PULSE_MS)`. Export it from the logic index.
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [ ] 7.3 Show captions, pulses and the count-in
    - In the snapshot, compute cues from `engine.now() - startMs`. During a pass use `commitPass(store, layer, passHits)` as the store argument. Render a caption text region (`aria-live="polite"`), a Pulse on the Stage and on the matching Timeline row, and the 3-2-1 count-in from `countInStep`. Text and shape carry the meaning, not colour alone. `prefers-reduced-motion` turns off the pulse animation only.
    - _Requirements: 1.1, 5.1, 5.2, 5.3, 5.4_
  - Done when: the cue tests pass and `npm run typecheck` passes.

- [ ] 8. Fixture and source-scan checks (about 20 min)
  - [ ]\* 8.1 Write the fixture test
    - `tests/foley-booth/logic/fixtures.test.ts`: for each entry use `runFixtureByName(name).events`, keep onsets, wrap as `{ version: 1, events }`, feed `createReplaySource`, collect with `acceptHit(hits, e.timestamp, 0, SCENE_DURATION_MS)`, and call `advance(SCENE_DURATION_MS)`. Expect `knock-3-even` 3, `clap-8` 8, `fan` 0, `quiet-room` 0. Register each case with `fixtureTest(entry, title, fn)` so `quiet-room` stays skipped while it is pending re-record.
    - _Requirements: 10.6_
  - [ ]\* 8.2 Write the privacy scan test
    - `tests/foley-booth/integration/privacy.test.ts`: scan `apps/foley-booth/src` for `fetch(`, `XMLHttpRequest`, `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `document.cookie`, `<video`, `SpeechRecognition`, and for audio or video file extensions in imports.
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 9.2_
  - Done when: both tests pass, with `quiet-room` reported as skipped, not failed.

- [ ] 9. Keyboard-only flow and accessibility (about 30 min)
  - [ ] 9.1 Finish keyboard and naming
    - Every control is a native `button`, `select` or `input` with an accessible name. Tab order follows the screen order. Enter activates buttons at all times, Space only when no pass runs. Set focus sensibly after Stop and after a pass ends. Add visible focus styles.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [ ]\* 9.2 Write the keyboard-only UI test
    - `tests/foley-booth/ui/keyboard.test.tsx`: with a fake kit and no pointer events, complete start in Tap_Mode, record each of the three Layers, Play, redo one Layer, and Clear all. Assert every control has a non-empty accessible name.
    - _Requirements: 3.1, 3.3, 8.1, 8.4, 8.5_
  - Done when: the 9.2 test passes (or, if skipped, `npm run typecheck` passes and every `button`, `select` and `input` in `src/ui` has a visible label or `aria-label` by grep).

- [ ] 10. Compare mode (SHOULD, built late) (about 15 min)
  - [ ] 10.1 Add the Compare control
    - A labelled `select` in `Booth.tsx` with Silent, Your taps and Finished, passed to `play(mode)`. Default is Finished. The logic is already in `planSchedule`; Silent shows picture, captions and pulses without sound.
    - _Requirements: 2.7_
  - [ ]\* 10.2 Write the compare-mode property test
    - Add to `tests/foley-booth/logic/schedule-plan.test.ts`: **Property 7: Compare modes** (silent empty, yours one `click` per Hit, finished one per Hit with the layer voice, `atMs = replayStartMs + clipMs` in all modes).
    - **Validates: Requirements 2.2, 2.7**
  - Done when: the Property 7 test passes and `npm run typecheck` passes.

- [ ] 11. Optional last: take download as JSON (COULD, only after tasks 1 to 10 are done) (about 20 min)
  - [ ]\* 11.1 Save and load a take
    - Add Save take and Load take buttons that use `serialiseRecording` and `parseRecording` from `@earworm/core`, with Events only and no audio. Loading replaces the Layer_Store through `commitPass`, with no snapping. Handle a parse failure with a status line.
    - _Requirements: 7.2, 8.1, Optional (COULD) section_
  - Done when: a round-trip test in `tests/foley-booth/logic/` (save then load gives the same store) passes.

- [ ] 12. Final checkpoint
  - Run `npm test`, `npm run typecheck` and `npm run lint:deps`. Ensure all tests pass, ask the user if questions arise.
  - Done when: all three commands exit 0, `git diff --stat -- packages` is empty and `package.json` files show no new dependency.

## Notes

- Tasks marked with `*` are optional per workflow convention. Because tests come first for pure logic, run 2.1, 3.1 and 7.1 before their implementation tasks unless you are short on time.
- Each task references the requirement clauses it covers. Property tests cover P1 to P8 from the design.
- Kit gaps (permission prompts that cannot be cancelled, MicCheck raw error codes, non-exported synth helpers) are handled in the app per design.md and are not worked around in `packages/`.
- Rough time total: about 4 hours including the optional task.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["2.1", "3.1", "7.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3"] },
    { "id": 6, "tasks": ["4.1"] },
    { "id": 7, "tasks": ["4.2"] },
    { "id": 8, "tasks": ["4.3"] },
    { "id": 9, "tasks": ["4.4", "5.1"] },
    { "id": 10, "tasks": ["5.2", "6.1"] },
    { "id": 11, "tasks": ["5.3", "6.2"] },
    { "id": 12, "tasks": ["6.3", "7.2", "8.1", "8.2"] },
    { "id": 13, "tasks": ["7.3"] },
    { "id": 14, "tasks": ["9.1"] },
    { "id": 15, "tasks": ["9.2", "10.1"] },
    { "id": 16, "tasks": ["10.2"] },
    { "id": 17, "tasks": ["11.1"] }
  ]
}
```
