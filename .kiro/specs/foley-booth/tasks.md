# Implementation Plan: Foley Booth (v2)

## Overview

`apps/foley-booth/` is built in TypeScript, pure logic first and tests first, then a thin runtime and UI. Tasks 1 to 12 delivered the v1 slice and tasks 13 to 22 moved it to v2 (array layer store, 12-voice palette, imported video, export, console UI). Task 23 brings the console UI in line with the wireframes in `docs/foley-booth-v2`. No change under `packages/`, no new dependency. Tests import `@earworm/*`, `foley-booth/logic` and `foley-booth/story` by name. Property tests use `pbtParams()` from `tests/helpers/pbt.ts` (100 runs locally, 200 in CI) and are tagged `Feature: foley-booth, Property N: ...` with the property numbers P1 to P12 of design.md.

Take download (old task 11) is dropped: requirements list saving and loading takes as WON'T. Numbers 11 and 12 are not reused.

## Tasks

- [x] 1. Scaffold
  - [x] 1.1 Create `apps/foley-booth/` skeleton
    - `package.json`, `tsconfig.json`, `vite.config.ts` and `index.html` follow `apps/do-as-i-do`, with `exports` for `./logic`, `./story`, `./runtime` and `./ui`. `src/{logic,runtime,ui,story}/index.ts` exist and re-export their folder.
    - _Requirements: 10.2, 10.3, 10.4_
  - [x] 1.2 Add the Vitest project and widen the boundary rules
    - `vitest.config.mts` has the `foley-booth-logic` project (node, `tests/foley-booth/logic/**`). `tests/foley-booth/integration/**` is in the `browser` include and `tests/foley-booth/ui/**` in the `ui` include. `.dependency-cruiser.js` applies the do-as-i-do rules to `apps/(do-as-i-do|foley-booth)/`.
    - _Requirements: 10.1, 10.2, 10.3_
  - [x] 1.3 Write `.kiro/steering/foley-booth.md`
    - Front matter `inclusion: fileMatch` and `fileMatchPattern: apps/foley-booth/**`. The body states the v2 rules: timing never moved, latency applied once, tap equivalent and caption for every sound, data in `src/story/`, Audio_Clock as the only clock, no network or storage, up to 8 layers, no change under `packages/`.
    - _Requirements: 10.5_
  - Done when: `npm run typecheck` and `npm run lint:deps` pass and `git diff --stat -- packages` is empty.

- [x] 2. Pure logic core, tests first
  - [x] 2.1 Write the failing tests for timing, layer store and plan
    - `tests/foley-booth/logic/timing.test.ts` covers Property 1 (timing round trip), Property 3 (bounds and order), Property 4 (tap equivalence) and Property 5 (latency applied once, with a source scan for `latencyMs`). `tests/foley-booth/logic/layer-store.test.ts` covers Property 2 (layer independence) and Property 7 (layer count and arming). `tests/foley-booth/logic/schedule-plan.test.ts` covers the plan.
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.2, 2.3, 3.1, 3.2, 3.3, 4.6, 6.4**
  - [x] 2.2 Implement `src/logic/`
    - `constants.ts` (`BUILT_IN_SCENE_MS`, `MAX_IMPORTED_VIDEO_MS`, `LOOKAHEAD_MS`, `COUNT_STEP_MS`, `CAPTION_MS`, `PULSE_MS`, `MAX_LAYERS`), `types.ts` (`LayerId`, `Layer`, `LayerStore`, `MonitorMode`, `ScheduledSound`), `clip.ts` (`clipMs`, `acceptHit` with no debounce), `layer-store.ts`, `schedule-plan.ts` (`replayStartFor`, `planSchedule`, no rounding), `count-in.ts` (`countInStep`), `timecode.ts` (`formatTimecode`) and `index.ts`.
    - No DOM, no clock reads, no `@earworm/browser`, no React.
    - _Requirements: 1.3, 1.4, 1.6, 2.1, 2.2, 2.3, 2.5, 3.1, 3.2, 3.3, 10.1, 14.2_
  - Done when: the logic tests pass with `npx vitest --run --project foley-booth-logic` and `npm run typecheck` and `npm run lint:deps` pass.

- [x] 3. Scene and voice data
  - [x] 3.1 Write the failing tests for scene and story data
    - `tests/foley-booth/logic/scene-frame.test.ts` covers Property 6 (scene determinism, clamping outside `[0, D]`). `tests/foley-booth/logic/story.test.ts` checks `creak.durationMs < 400`, that every recipe layer ends within its `durationMs`, and scans `src/logic` and `src/story` for `Date.now`, `performance.now`, `currentTime` and `Math.random`.
    - **Validates: Requirements 9.1, 9.3, 9.4, 9.5, 9.6, 10.1**
  - [x] 3.2 Implement the scene
    - `src/story/scene.ts` (`SCENE` times, `doorKeyframes`) and `src/logic/scene-frame.ts` (`sceneFrame(clipMs)`, pure, clamped, flicker from sines).
    - _Requirements: 9.1, 9.3, 9.6_
  - [x] 3.3 Implement voice and caption data
    - `src/story/voices.ts` (`VOICE_RECIPES`), `src/story/captions.ts` (`CAPTIONS`, `VOICE_LABEL`), `src/story/palette.ts` (`PALETTE`) and `src/story/index.ts`.
    - _Requirements: 5.4, 9.4, 9.5, 9.6_
  - Done when: the scene and story tests pass and `npm run typecheck` passes.

- [x] 4. Playable slice
  - [x] 4.1 Kit and voice interpreter in `src/runtime/`
    - `voice-interpreter.ts` has `buildVoice(recipe)` (oscillator and noise layers, envelope, optional filter, fixed-seed noise buffer) and `registerFoleyVoices(synth)`. `kit.ts` has `createSetupKit()` and `createPlayback(kit, pointerTarget)`, which returns a fresh Synth and Tap_Source per pass or replay.
    - _Requirements: 2.8, 4.5, 7.4, 9.4, 10.3_
  - [x] 4.2 Booth state machine in `src/runtime/booth.ts`
    - Phases `setup`, `idle`, `countIn`, `pass`, `replay`, `exporting`. `createBooth` runs the count-in, subscribes gated onsets, applies `acceptHit` and commits at `D`. `play(mode)` builds a fresh plan and Synth and calls `synth.schedule` once per entry. One animation-frame loop reads `engine.now()` and publishes a snapshot through `subscribe` and `getSnapshot`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.7, 2.1, 2.2, 2.4, 2.5, 2.6, 2.8, 3.1, 5.3_
  - [x] 4.3 Minimal UI and entry point
    - `src/ui/main.tsx`, `App.tsx` and `Stage.tsx` (SVG drawn from `sceneFrame`, also the tap pointer target). The first UI was replaced by the console in task 19.
    - _Requirements: 1.1, 1.8, 1.9, 2.4, 4.5, 9.2_
  - [x] 4.4 Write the end-to-end integration test with a fake kit
    - `tests/foley-booth/integration/slice.test.ts`: records with taps at known times, then plays. Asserts one `schedule` call per Hit at `replayStartMs + clipMs`, a late tap stays late, and a second Play builds a fresh Synth.
    - _Requirements: 1.2, 1.3, 2.1, 2.2, 2.3, 3.1_
  - Done when: `npm run typecheck`, `npm run lint:deps` and the 4.4 test pass and the app builds.

- [x] 5. Space guard, Esc and hidden-tab stop
  - [x] 5.1 Add `spaceGuard` and stop handlers
    - `runtime/space-guard.ts` (`createSpaceGuard`: capture-phase `keydown` and `keyup` that prevent default for Space outside text fields, installed at count-in and released on the first Space `keyup` after the pass) and `runtime/stop.ts` (`installStopHandlers` for Esc while not idle and for a hidden tab).
    - _Requirements: 6.1, 6.2, 6.3, 8.2, 8.3_
  - [x] 5.2 Add `stopAll()` and wire it into the booth and UI
    - `booth.stopAll` is synchronous and idempotent: phase to idle, discard the partial pass, unsubscribe input, stop the tap and the Synth, cancel the frame, release the guard, then stop capture. `App.tsx` installs the handlers once and removes them on unmount. A hidden tab during an export cancels it.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 3.2_
  - [x] 5.3 Write integration tests for stop and the Space guard
    - `tests/foley-booth/integration/stop.test.ts` (Esc in a pass, Esc in a replay, hidden tab: stop within 100 ms, partial pass discarded, store intact) and `tests/foley-booth/integration/space-guard.test.ts`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 8.2, 8.3_
  - Done when: both integration tests pass and `npm run typecheck` passes.

- [x] 6. Microphone setup and tap fallback
  - [x] 6.1 Build the setup screen
    - `ui/Setup.tsx` offers "Use microphone" and "Use Space or tap". The microphone path shows "Sound is analysed on this device. Nothing is recorded or sent." and a Continue button before any browser prompt. The AudioContext is created in the first press handler.
    - _Requirements: 4.1, 4.2, 4.5, 7.2_
  - [x] 6.2 Wire the mic path and the friendly fallback
    - Continue calls `capture.start()`. On denial, no device or `canUseMic() === false` the app switches to Tap_Mode with a `role="status"` line (`FRIENDLY_TAP`) and never mounts MicCheck. On success it mounts `MicCheck` with a setup-only tap and the calibrator, plus a Done button. No latency correction in the app.
    - _Requirements: 1.2, 1.5, 4.3, 4.4, 4.6_
  - [x] 6.3 Write UI tests for setup
    - `tests/foley-booth/ui/setup.test.tsx`: privacy text before the prompt, a denied permission gives a status line with no `role="alert"`, and "Use Space or tap" reaches the console with no microphone call.
    - _Requirements: 4.1, 4.2, 4.4, 4.5_
  - Done when: the setup tests pass and `npm run typecheck` passes.

- [x] 7. Captions and pulses
  - [x] 7.1 Write the failing cue tests
    - `tests/foley-booth/logic/cues.test.ts` covers Property 12 (cues follow the clock) and a non-empty caption for every voice.
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**
  - [x] 7.2 Implement `src/logic/cues.ts`
    - `liveCues(store, clipNowMs)` returns a `Cue` (`layer`, `caption`, `hitMs`, `pulse`) for each Hit with `hitMs <= clipNowMs < hitMs + CAPTION_MS`, with `pulse = max(0, 1 - age / PULSE_MS)`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [x] 7.3 Show captions, pulses and the count-in
    - `CaptionStrip` (`aria-live="polite"` text), dashed-ring Pulses in `Stage`, Pulse rings in `Lane` and the 3-2-1 count-in overlay in `Viewer` from `countInStep`. `useReducedMotion` turns off the pulse animation only.
    - _Requirements: 1.1, 5.1, 5.2, 5.3, 5.4_
  - Done when: the cue tests pass and `npm run typecheck` passes.

- [x] 8. Fixture and source-scan checks
  - [x] 8.1 Write the fixture test
    - `tests/foley-booth/logic/fixtures.test.ts` feeds the onsets of `fixtures/recorded` through `createReplaySource` and `acceptHit` with `BUILT_IN_SCENE_MS`: 3 Hits for `knock-3-even`, 8 for `clap-8`, 0 for `fan` and `quiet-room` (skipped while pending re-record).
    - _Requirements: 10.6_
  - [x] 8.2 Write the privacy scan test
    - `tests/foley-booth/logic/privacy.test.ts` scans `apps/foley-booth/src` for network, storage, cookie, speech recognition and bundled-media patterns.
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 9.2_
  - Done when: both tests pass with `quiet-room` reported as skipped, not failed.

- [x] 9. Keyboard-only flow and accessibility
  - [x] 9.1 Finish keyboard and naming
    - Every control is a native button, select or input with an accessible name. Enter activates buttons always and Space only while no pass runs. Focus returns to the Record button at idle. A visible `:focus-visible` outline is set in `index.html`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 9.2 Write the keyboard-only UI test
    - `tests/foley-booth/ui/keyboard.test.tsx` completes start, record each layer, play, redo and clear with the keyboard only, and checks that every control has a non-empty accessible name.
    - _Requirements: 3.1, 3.3, 8.1, 8.4, 8.5_
  - Done when: the keyboard test passes and `npm run typecheck` passes.

- [x] 10. Monitor mode
  - [x] 10.1 Add the Compare control
    - A "Monitor" radio group in `Toolbar.tsx` (Silent, Taps, Finished) passed to `booth.play(mode)`. Default is Finished. Silent shows picture, captions and pulses with no sound.
    - _Requirements: 2.7, 14.1_
  - [x] 10.2 Write the monitor-mode property test
    - In `tests/foley-booth/logic/schedule-plan.test.ts`: Property 11 (monitor modes: silent empty, taps one `click` per Hit, finished one per Hit with the layer's voice, `atMs = replayStartMs + clipMs`).
    - **Validates: Requirements 2.2, 2.7**
  - Done when: the Property 11 test passes and `npm run typecheck` passes.

- [x] 13. Rename to the v2 vocabulary and retag tests
  - [x] 13.1 Rename `CompareMode` and the scene-duration constant
    - `CompareMode` became `MonitorMode` with the value `"taps"` in place of `"yours"`. `SCENE_DURATION_MS` became `BUILT_IN_SCENE_MS`. Every import in `apps/`, `tests/` and the UI is updated.
    - _Requirements: 2.7, 9.3_
  - [x] 13.2 Retag existing tests to the v2 property numbers
    - Cues follow the clock is Property 12, monitor modes is Property 11, layer count and arming is Property 7, and the rest keep their numbers (design.md hand-off notes).
    - _Requirements: 2.7, 5.3_
  - Done when: `rg "Compare modes|Property 8: Cues"` finds nothing under `tests/foley-booth` and `npm run typecheck` passes.

- [x] 14. Layer model: array store, ids, voices, arming (design D7)
  - [x] 14.1 Write the failing tests for the v2 layer store
    - `tests/foley-booth/logic/layer-store.test.ts` covers Property 2 (independence across `commitPass`, `setVoice`, `addLayer`, `deleteLayer`, `clearAll`) and Property 7 (count between 1 and `MAX_LAYERS`, exactly one armed layer, `armedIndexAfterDelete`).
    - **Validates: Requirements 3.1, 3.3, 3.4, 3.5, 11.3, 11.4, 11.6, 11.7, 11.8, 11.9**
  - [x] 14.2 Implement the array store in `src/logic/`
    - `LayerStore` is `readonly Layer[]`. `layer-store.ts` has `defaultStore` (Footsteps `step`, Door creak `creak`, Door slam `slam`), `commitPass`, `clearAll`, `nameOf`, `addLayer` (no-op at `MAX_LAYERS = 8`), `deleteLayer` (no-op at one layer), `setVoice` (hits keep the same array) and `armedIndexAfterDelete`.
    - _Requirements: 11.1, 11.3, 11.4, 11.6, 11.7, 11.8, 11.9_
  - [x] 14.3 Migrate the runtime, UI and existing tests to the array store
    - `booth.ts` holds `armedLayerId` and exposes `armLayer`, `addLayer`, `deleteLayer`, `changeVoice` and `clearAll`. `planSchedule` reads each layer's voice. Tests that used the old fixed-key store use `defaultStore()`.
    - _Requirements: 3.3, 3.4, 3.5, 8.8, 11.1, 11.9_
  - Done when: the store tests pass and `npm run typecheck` passes.

- [x] 15. Voice palette: nine new voices, groups and captions
  - [x] 15.1 Write the failing tests for the palette data
    - `tests/foley-booth/logic/story.test.ts` and `tests/foley-booth/integration/voices.test.ts` check the 12 ids and 4 groups of Requirement 9.7, a caption for each voice, `creak` under 400 ms, and that each recipe builds.
    - **Validates: Requirements 5.5, 9.4, 9.5, 9.7**
  - [x] 15.2 Add the nine new recipes, the palette and the captions
    - `step-stone`, `step-gravel`, `latch`, `knock`, `rustle-coat`, `clink-glass`, `keys-jingle`, `hiss-candle` and `gust-draught` in `story/voices.ts`. `PALETTE` (Feet, Doors, Objects, Room) in `story/palette.ts`. `CAPTIONS` and `VOICE_LABEL` for all 12.
    - _Requirements: 5.5, 9.4, 9.7_
  - [x] 15.3 Register every voice through one function
    - `registerFoleyVoices(synth)` loops over `VOICE_RECIPES` and is used by live playback, voice preview and the offline export render.
    - _Requirements: 9.4, 11.5, 13.8_
  - Done when: the palette tests pass and `npm run typecheck` passes.

- [x] 16. Picture source
  - [x] 16.1 Add the pure picture helpers
    - `logic/picture.ts`: the `PictureSource` union (`scene` or `video` with `objectUrl`, `durationMs`, optional `fps`), `pictureDurationMs` and `needsResync(videoMs, clipMs, 40)`.
    - _Requirements: 12.2, 12.5_
  - [x] 16.2 Implement `runtime/picture-source.ts`
    - `loadVideoSource(file)` accepts MP4, WebM and MOV up to `MAX_IMPORTED_VIDEO_MS`, reads the file through an object URL and rejects with `VIDEO_TYPE_REASON`, `VIDEO_DECODE_REASON` or `VIDEO_TOO_LONG_REASON`. `releasePictureSource` revokes the URL.
    - _Requirements: 12.2, 12.3, 12.6, 12.7, 12.10_
  - [x] 16.3 Make the booth use the picture's duration and add scene changes
    - `booth.setPicture(next, confirmed?)` swaps the picture at once when no layer has Hits, otherwise returns false so the UI asks to confirm, then clears every Hit and swaps. Pass end, `planSchedule` and the timecode use `pictureDurationMs`. `Stage` mutes the video and corrects it only past 40 ms of drift.
    - _Requirements: 12.4, 12.5, 12.8, 12.9, 12.10_
  - [x] 16.4 Write integration tests for the picture source
    - `tests/foley-booth/integration/picture.test.ts` and `tests/foley-booth/logic/picture.test.ts`: type and length errors keep the current scene, a confirmed change clears Hits and keeps layers and voices, no Hit moves when the video drifts.
    - _Requirements: 12.2, 12.5, 12.6, 12.7, 12.9_
  - Done when: the picture tests pass and `npm run typecheck` passes.

- [x] 17. Export logic
  - [x] 17.1 Write the failing export tests
    - `tests/foley-booth/logic/export.test.ts` covers Property 8 (export equals plan), Property 9 (cue list round trip with commas, quotes and newlines) and Property 10 (WAV header, 48000 Hz, 24 bits, `round(D * 48)` frames).
    - **Validates: Requirements 13.5, 13.6, 13.7, 13.8, 13.9, 13.14, 13.15**
  - [x] 17.2 Implement `logic/export.ts`
    - `formatCueList`, `parseCueList` (RFC 4180 quoting), `cueRows`, `exportFrames(durationMs)` and `encodeWav(channels, sampleRate)` (44-byte RIFF header, 24-bit little-endian PCM).
    - _Requirements: 13.5, 13.6, 13.7, 13.8, 13.9, 13.14, 13.15_
  - Done when: the export logic tests pass and `npm run typecheck` passes.

- [x] 18. Export runtime
  - [x] 18.1 Offline render for Foley mix, Stems and Cue list
    - `runtime/export.ts`: `renderExport(...)` renders through an `OfflineAudioContext` (2 channels, `EXPORT_SAMPLE_RATE` 48000), schedules `planSchedule(store, 0, mode)` on a throwaway Synth with `registerFoleyVoices`, and returns `ExportFile[]` (`{ blob, fileName }`). `ExportOptions` has `format` (`video`, `mix`, `stems`, `cues`), `finishedVoices`, `keepVideoAudio` and `fileName`. Failures reject with an `ExportError` (`cancelled` or `export-failed`).
    - _Requirements: 13.5, 13.6, 13.7, 13.8, 13.9, 13.13, 13.15_
  - [x] 18.2 Video export with a second live AudioContext
    - The mix is rendered offline, then played in real time into a live context's `MediaStreamAudioDestinationNode` while `MediaRecorder` records it with `canvas.captureStream()`. MP4 where `MediaRecorder.isTypeSupported` allows it, otherwise WebM. Progress is reported as `{ doneMs, totalMs }`.
    - _Requirements: 13.4, 13.10_
  - [x] 18.3 Wire export into the booth and the stop path
    - `booth.startExport(opts)` sets phase `exporting` with `exportProgress`. `booth.cancelExport()` and a hidden tab stop recording within 100 ms and offer no download. A finished export calls `downloadFile` and sets "Exported {name} ({size})". A failure names the format and the cause and leaves the store unchanged.
    - _Requirements: 6.6, 13.10, 13.11, 13.12, 13.13_
  - [x] 18.4 Write integration tests for export
    - `tests/foley-booth/integration/export.test.ts`: cancel offers no download, a hidden tab cancels, a failure leaves the store unchanged, video records `video/mp4` only when supported, and each format places sounds at `planSchedule` times.
    - _Requirements: 6.6, 13.4, 13.8, 13.11, 13.13_
  - Done when: the export integration tests pass and `npm run typecheck` passes.

- [x] 19. Console UI
  - [x] 19.1 Timecode, Toolbar and StatusBar
    - `Toolbar.tsx` (Scene menu, Return to zero, Stop, Play, Record armed layer, `role="timer"` timecode `mm:ss.mmm / mm:ss.mmm`, Monitor and Input radio groups, Export). `StatusBar.tsx` (keyboard hint per phase, outcome line, one-press follow-up, "On-device · no audio recorded or sent").
    - _Requirements: 4.7, 14.1, 14.2, 14.9, 14.10, 14.12_
  - [x] 19.2 Viewer and CaptionStrip
    - `Viewer.tsx` (Stage, drop zone, "Choose or drop a video" button, hidden file input, count-in overlay) and `CaptionStrip.tsx`.
    - _Requirements: 5.4, 12.1, 14.3_
  - [x] 19.3 Timeline: Ruler, Lane, TrackHeader, Playhead
    - `TrackRows.tsx` lays out `Ruler`, a `TrackHeader` and `Lane` per layer, `Playhead` and the Add layer and Clear all row. `Lane` draws ticks and Pulses. `TrackHeader` has a colour strip, arm button, name, voice, hit count and an options menu (Change voice, Delete layer).
    - _Requirements: 3.6, 11.7, 11.8, 14.5, 14.6, 14.7_
  - [x] 19.4 Inspector
    - `Inspector.tsx`: read-only name, voice, hit count and each Hit time as seconds to 3 decimals, with no edit control.
    - _Requirements: 11.10, 11.11, 14.4_
  - [x] 19.5 AddLayerMenu, VoiceMenu and voice preview
    - `VoiceMenu.tsx` lists the four `PALETTE` groups with a preview button per voice. Up and Down move between voices, Right and Left move to the preview, Enter chooses, Esc closes. `AddLayerMenu.tsx` shows "n of 8" and disables Add layer at 8. `runtime/voice-preview.ts` (`createVoicePreviewer`) plays a voice once with no Hit.
    - _Requirements: 8.10, 11.2, 11.3, 11.4, 11.5_
  - [x] 19.6 Dialogs: StartDialog, InputSetup, ExportDialog, confirmations
    - `Dialog.tsx` (shell and `ConfirmDialog`), `StartDialog.tsx` (Picture choice and `InputSetup`), `InputSetup.tsx` (re-exports `Setup`), `ExportDialog.tsx` (four formats, Finished voices, Keep the video's own audio disabled for the built-in scene, file name, progress with Cancel). Clear all confirms and names the layer count. A scene change that would remove Hits confirms first.
    - _Requirements: 4.1, 4.2, 12.9, 13.1, 13.2, 13.3, 14.8, 14.11_
  - [x] 19.7 Assemble the console and the shortcuts
    - `ConsoleView.tsx` joins the booth snapshot to the Toolbar, Viewer, TrackRows, Inspector, StatusBar and dialogs. A window listener handles Space to play, R to record and 1 to 8 to arm, and ignores them in text fields and open menus. The Record button gets focus when idle.
    - _Requirements: 8.3, 8.7, 8.8, 8.9, 8.11, 14.10_
  - Done when: `npm run typecheck` and `npm run lint:deps` pass.

- [x] 20. Checkpoint - listen to and approve the nine new voices (manual, user step)
  - The user listens to `step-stone`, `step-gravel`, `latch`, `knock`, `rustle-coat`, `clink-glass`, `keys-jingle`, `hiss-candle` and `gust-draught` through the voice preview and approves or asks for changes.
  - Done when: the user has approved the voices.

- [x] 21. Console tests
  - [x] 21.1 Write UI tests for the console
    - `tests/foley-booth/ui/console.test.tsx`: the keyboard-only session, the `mm:ss.mmm` timecode, Add layer disabled at 8 of 8, Delete layer disabled at one layer, R and digits versus text fields, "Keep the video's own audio" disabled for the built-in scene, the Clear all layer count, and an accessible name on every control with menus open.
    - _Requirements: 8.1, 8.5, 8.6, 8.8, 8.11, 11.4, 11.8, 13.3, 14.2, 14.8_
  - [x] 21.2 Write the privacy stub test
    - `tests/foley-booth/integration/privacy.test.ts` stubs `fetch`, `XMLHttpRequest`, `WebSocket` and the storage APIs, runs a record, replay and export session, and asserts none was called.
    - _Requirements: 7.1, 7.3, 7.6_
  - Done when: both tests pass.

- [x] 22. Final checkpoint
  - `npm test`, `npm run typecheck` and `npm run lint:deps` pass. `tests/ui/mic-check/fake-device.test.tsx` moved into its own `ui-timing` Vitest project in `vitest.config.mts` (`fileParallelism: false`, `sequence.groupOrder: 1`) so its 100 ms meter check does not share the CPU with other browser files. `git diff --stat -- packages` is empty and no `package.json` gained a dependency.
  - Done when: all three commands exit 0.

- [ ] 23. Match the console to the wireframes in `docs/foley-booth-v2`
  - Source: `canvas.json` has 18 artboards and no notes. Every console artboard (Booth, BoothPartial, AddLayer, VoiceMenu, CountIn, Recording, Replay, ClearAll, Complete, Stopped, ImportVideo, VideoSession, Export, Exporting, Exported) is a thin wrapper that imports `Booth.dc.html` with a `view` value, so `Booth.dc.html` holds the markup for all of them. `Main.dc.html` shows the start dialog (`view="start"`). `MicCheck.dc.html` and `PhoneRecording.dc.html` have their own markup. Ignore `_runtime/`.
  - Today the app has no stylesheet beyond the focus outline in `index.html`, so most differences below are layout and styling, plus the label and state changes listed per sub-task. Keep every existing behaviour, the `aria-label` values that tests rely on, and the data flow through `booth.*`. Do not change `packages/`, the timing logic or `sceneFrame`.
  - Wireframe and requirement conflicts, resolved in favour of the requirement and noted in the sub-tasks: pre-roll shows "2" (23.3, Req 1.1); layer count "5 / 8" (23.5, Req 11.4); layer names "Cloth" and "Candle" (23.4, Req 11.3); a Voice button inside the inspector (23.4, Req 11.10); "Microphone", "Keyboard or touch" and "Your video…" labels (23.7, Req 4.1, 14.11); captions marked `aria-hidden` (23.3, Req 5.4, 8.5); "saved to Downloads" (23.8, Req 13.12); real-time render text for every format (23.9, Req 13.10); the mic panel internals and the "too noisy" state (23.7, Req 10.3); Settings and Help buttons (23.2, no requirement).
  - [x] 23.1 Console shell, design tokens and region order
    - Artboards: Booth, BoothPartial, Replay, Complete, VideoSession.
    - Add `apps/foley-booth/src/ui/console.css`, imported from `main.tsx`, with the wireframe palette as CSS variables: page `#151617`, panels `#1E1F22`, raised `#26282C`, selected `#2F3237`, edge `#0B0B0C`, lines `#3A3D42` and `#6E7279`, text `#E8E8E6`, muted `#A3A6AB`, record `#FF5A3C`, select and primary `#5BA8F5`, 12px `system-ui` text, 2px radius. Keep the `:focus-visible` outline from `index.html`.
    - Today `ConsoleView` renders Toolbar, Viewer, TrackRows, Inspector, StatusBar in one column. Change to the wireframe order and DOM order: toolbar (44px), a top band of 472px holding the viewer (flexible) and the inspector (300px, to the right of the viewer), the outcome banner (30px, only when there is a message, see 23.8), the timeline (fills the rest) and the status bar (24px). Tab order follows the DOM order, so the inspector is reached before the timeline.
    - The App shell shows the console behind the start dialog (Main artboard) instead of a bare `<h1>`.
    - Conflict: none. Visual styling stops at what the artboards show: no extra animation, no icons beyond those listed in 23.2.
    - _Requirements: 14.1, 14.3, 14.4, 14.5, 14.9, 8.1_
  - [x] 23.2 Toolbar
    - Artboards: Booth, VideoSession, Replay, Recording, CountIn, Export, ImportVideo.
    - Left to right: the text "FOLEY BOOTH", a divider, the Scene button, a spacer, the transport group, the timecode box, a spacer, "Monitor" and its radio group, "Input" and its radio group, Export.
    - Scene button: visible text "Scene {name} · {meta}" with a chevron, `aria-haspopup="menu"`. The built-in scene shows "Corridor · 8.000 s". An imported video shows its file name and "{seconds} s", plus "· {fps} fps" only when the fps is known (add an optional `name` to the `video` variant of `PictureSource` in `logic/picture.ts` and set it in `loadVideoSource`; `fps` already exists). Before a video is chosen it shows "None · drop a video" (see 23.3). The menu items stay "Use built-in scene" and "Choose video".
    - Transport: wrap the four buttons in `role="group"` with `aria-label="Transport"`, as icon buttons that keep their accessible names (Return to zero, Stop, Play, Record armed layer). Play is filled blue while a replay runs. Record is red-outlined at idle and filled red during the count-in and a pass.
    - Timecode: monospace 20px current time with a smaller "/ total" in a dark box. The current time is red during the count-in and a pass.
    - Monitor and Input: a visible label before each segmented radio group, with the selected segment highlighted. The order stays Monitor then Input.
    - Export: visible text "Export…" with `aria-label="Export"` (keeps Req 14.1 and the existing tests). Filled blue while the export dialog is open or an export runs.
    - Not adopted: the Settings and Help icon buttons. No requirement or behaviour exists for them, and a dead control would break Req 8.5.
    - Not adopted: the negative timecode `-00:01.200` during the count-in. `formatTimecode` clamps to zero and Req 14.2 defines only `mm:ss.mmm`.
    - _Requirements: 14.1, 14.2, 12.1, 8.5_
  - [x] 23.3 Viewer, picture, captions, count-in and drop zone
    - Artboards: Booth, CountIn, Recording, Replay, ImportVideo, VideoSession.
    - Layout: the picture is 16:9, 720 px wide (405 px high), on black and centred in the viewer, with the caption strip (40px) directly below it. Today the Stage is a 400×200 SVG with a stick figure and a "Choose or drop a video" button under it.
    - Picture art: redraw the built-in scene inside `Stage.tsx` to the wireframe SVG (`viewBox 0 0 1600 900`): dark back wall, ceiling, floor and side-wall polygons, a corridor end with a door (closed rectangle, or open dark doorway with the leaf polygon), a candle with a warm glow at the left, and a blocky figure (head circle, torso, two legs). Keep `sceneFrame` as the only source of motion: map `figureX` and `stride` to the figure's position and scale (foreground at the start, far and small near the door, as in the Booth, Recording and Replay artboards), `doorAngleDeg` to closed or open, and `candle` and `candleOut` to the flame. Keep `ref={svgRef}`, `role="img"` with a descriptive `aria-label`, `touch-action: none` and the dashed-ring Pulse (the wireframes are silent on the picture Pulse, and Req 5.1 and 5.2 require one).
    - Count-in: a 55% black overlay over the picture, the step number in monospace 88px, and a small caption under it in capitals, "PRE-ROLL · {LAYER NAME}". Conflict: the artboard shows "2" as its example, but Req 1.1 asks for a 3-2-1 count-in. Keep 3, 2, 1 and use the artboard's layout.
    - Captions: show up to the 2 latest live captions, 17px, each with a 3×14 px bar in its layer's colour, centred with a 24px gap. Conflict: the artboard sets `aria-hidden`. Keep `aria-live="polite"` and the text so captions stay available to assistive technology (Req 5.4, 8.5).
    - Drop zone (ImportVideo): when the user chose "Your video" and no file is loaded yet, the picture area shows a dashed 1px panel with an upload icon, "Drop a video to perform sound onto", "MP4, WebM or MOV · up to 2 minutes · the file stays on this device", and two buttons, "Choose file…" and an underlined "Use built-in scene". Keep drag and drop on the whole viewer at idle (Req 12.1). Remove the always-visible "Choose or drop a video" button (the Scene menu and this panel cover it) and keep the hidden `data-testid="video-input"` input. The waiting state is UI-only: a local `awaitingVideo` flag in `ConsoleView`, set when the Start dialog chose "Your video" and cleared when a video loads or "Use built-in scene" is chosen. While it is set, the timecode total reads `--:--.---`, the Scene button reads "None · drop a video", and Play and Record are disabled. Closing the file chooser without a file leaves the panel visible.
    - Video session (VideoSession): the artboard's film-icon placeholder only stands in for the real `<video>`. Keep the real element.
    - _Requirements: 1.1, 5.1, 5.2, 5.4, 9.2, 9.3, 12.1, 12.6, 12.8, 14.2, 14.3_
  - [x] 23.4 Inspector
    - Artboards: Booth, BoothPartial, VoiceMenu.
    - A 300px panel headed "LAYER" (small capitals) with, top to bottom: a row with the layer's colour bar, the name (15px bold) and the hit count at the right ("3 hits", "1 hit", "0 hits"); a "Voice" label and row (see below); two info cells, "TIMING / As performed" and "GRID / SNAP / None"; a table headed "HIT" and "TIME (S)" with rows numbered "01", "02", … and the time to 3 decimals in monospace (stored value divided by 1000, no rounding to a grid); "No take" in place of the table when the layer has no Hits (today: "No hits yet."); and a footer with a red-outlined record button and a "Delete layer" button.
    - Record button label: "Record take" with no Hits, "Redo take" with Hits, "Recording…" during the count-in and a pass, each followed by the key hint "R". It calls `booth.record()`. Delete layer calls `booth.deleteLayer` and is disabled at one layer (Req 11.8). Both are disabled outside idle, like the toolbar controls.
    - Layer colour: replace `COLORS` in `TrackRows.tsx` with the wireframe order `#C8A35C`, `#6FA3C8`, `#C8746F`, `#8DB07A`, `#A58BC8`, followed by three more distinct colours for layers 6 to 8. Export it so the inspector, track header, lane and captions share it.
    - Conflict (names): the artboards name added layers "Cloth" and "Candle". Req 11.3 names a new layer from its voice, so keep `VOICE_LABEL` names ("Coat rustle", "Candle hiss").
    - Conflict (read-only): the artboards put a Voice button and a Preview voice button in the inspector, while Req 11.10 calls the inspector read-only. Req 11.10 and 11.11 protect the name, the hit count and the Hit times, which stay without edit controls. The Voice button and the Preview voice button were left out because Req 11.10 wins. The inspector shows the voice as plain text using `VOICE_MENU_LABEL`, and the voice menu stays on the track options only.
    - _Requirements: 11.3, 11.5, 11.6, 11.8, 11.10, 11.11, 14.4_
  - [x] 23.5 Timeline: ruler, track headers, lanes, playhead, Add layer and Clear all
    - Artboards: Booth, BoothPartial, Recording, Replay, Complete, VideoSession.
    - Layout: a 240px header column and a lane column filling the rest. Today the header column is 260px with an 8px gap, the header is one line of text, and Add layer and Clear all sit below with a separate "n of 8".
    - Ruler header: the left cell reads "LAYERS" with the layer count at the right. Conflict: the artboard writes "5 / 8" here but "5 of 8" in the Add layer menu. Use "n of 8" in both places (Req 11.4). The right cell has 33 tick marks (4px, with an 8px major tick every fourth) and a label at each major tick written `m:ss` (`0:00`, `0:01`, … for 8 s; `0:00`, `0:03`, … `0:24` for 24 s), placed from the picture duration `D`. Today the ruler has a label for every second in `mm:ss` and is `aria-hidden`.
    - Track header (44px high), left to right: a 4px colour strip; an arm button showing the letter "R" (22×20px, red outline when armed, filled red while a pass or count-in runs, grey outline when not armed); a two-line block with the layer name in bold and the voice label under it in muted 11px (today one line, "name · voice · n"); the hit count in monospace ("—" when none); and a "⋯" options menu. The arm buttons form a `role="radiogroup"` with `aria-label="Layers"`, each with `role="radio"` and `aria-checked` (today `aria-pressed`), keeping `aria-label="Arm {name}"`, and the menu button keeps `aria-label="Options for {name}"`. The armed header has the `#2F3237` background. The voice label uses `VOICE_MENU_LABEL` from 23.6.
    - Lane: alternating row backgrounds (`#17181A` and `#151617`) and `#1B1D20` for the armed layer. Ticks are 2px wide and 26px high. The slam voice uses a 4px tick with a 10×3px cap at the top. Voices with a tail (creak, coat rustle, candle hiss) add a 35%-opacity 4px bar from the tick for the voice's `durationMs`. A tick turns white for 300 ms after its Hit time during a replay, and for the armed layer during a pass. During the count-in and a pass, every layer except the armed one is dimmed to 45% opacity (their ticks still show, Req 1.8). Keep the Pulse ring from `Lane`.
    - Playhead: the line runs through the ruler and every row with a 10px triangle at the top. Blue at idle and during replay, red during the count-in and a pass. The position comes from the Audio_Clock, clamped to the last millisecond.
    - Bottom row (32px): "+ Add layer" and an underlined, link-style "Clear all" in the 240px header column, with the rest empty. Keep the accessible names "Add layer" and "Clear all".
    - _Requirements: 1.8, 3.6, 5.1, 11.2, 11.4, 11.9, 14.5, 14.6, 14.7_
  - [x] 23.6 Add layer menu and voice menu
    - Artboards: AddLayer, VoiceMenu.
    - Add layer menu: a 300px `role="dialog"` named "Add layer", anchored above the Add layer button (today a `role="menu"` without a header). Header row: "Add layer" at the left and "n of 8" at the right. Groups are labelled in capitals: FEET, DOORS, OBJECTS, ROOM (today "Feet", "Doors", …). Each row has a small play button named "Preview" on the left (today a "▶" at the right named "Preview {label}"), the voice label, and "in use" at the right when a layer already has that voice. Footer text: "Every voice is synthesised on this device." Keep arrow-key navigation, Enter to choose, preview, and Esc to close (Req 8.10). Move the Right-arrow to Left-arrow preview key mapping to match the preview's new position.
    - Voice menu (change a layer's voice): a `role="listbox"` named "Voice" under the inspector's Voice row (see 23.4), the full inspector width, with the same four groups. Each row is `role="option"` with `aria-selected`, a "✓" for the current voice, the label, and a play icon at the right. Footer: "Changing the voice keeps every hit where it is." The track header options menu keeps "Change voice" and "Delete layer" and opens the same listbox.
    - Voice labels: add `VOICE_MENU_LABEL` to `story/captions.ts` for the menus, the inspector and the track header: "Step · Wood", "Step · Stone", "Step · Gravel", "Creak · Old hinge", "Slam · Heavy door", "Latch · Click", "Knock · Wood", "Rustle · Coat", "Clink · Glass", "Keys · Jingle", "Hiss · Candle", "Gust · Draught". Leave `VOICE_LABEL` as it is: it supplies the default layer names (Req 11.1, 11.3) and existing tests read it.
    - _Requirements: 8.10, 11.2, 11.3, 11.4, 11.5, 11.6_
  - [x] 23.7 Start dialog and input setup
    - Artboards: Main, MicCheck.
    - Start dialog (Main): a 520px dialog over the dimmed console with "FOLEY BOOTH", the headline "Perform sound to picture.", the text "Hit along with the scene, one layer at a time. Every hit plays back exactly when you made it.", a "PICTURE" label with two cards (`aria-pressed`, the selected card has a blue border): "Built-in scene / Corridor · 8 s · silent" and "Your video / MP4, WebM, MOV · up to 2 min" (dashed border); an "INPUT" label with two cards; and a footer "Video and input stay on this device. Nothing is uploaded." with "3 layers to start" at the right. Today: a radiogroup of two buttons and the `Setup` buttons, with no text.
    - Conflict (labels): the artboard titles the input cards "Microphone" and "Keyboard or touch" and the picture card "Your video…". Req 4.1 and 14.11 fix the input choices as "Use microphone" and "Use Space or tap" and the picture choice as "Built-in scene" or "Your video". Keep the requirement's names and use the artboard's sub-lines ("Knock or tap on your desk", "Space bar, click or tap") as the card descriptions.
    - Microphone path: keep the privacy text before the prompt (Req 4.2). Rename the Continue button to "Allow microphone" (artboard state `mic.ready`). After the click, show "Waiting for browser" and "Choose Allow in the prompt by the address bar." while the permission is pending. Wrap `MicCheck` in an "Input setup" frame: a top bar "FOLEY BOOTH | Input setup" with a "Use Space or tap" button at the right, a "MICROPHONE" panel, the copy "Listening only. Foley Booth detects sharp sounds and keeps the time of each one. No audio is recorded, stored or sent.", and a footer with Cancel and "Open session" (replacing Done; it runs the same action).
    - Friendly states (no error styling, no browser error text, `role="status"`): blocked ("Microphone blocked. Keyboard and touch work the same. Allow it later in site settings.", primary "Use Space or tap") and no device ("No input device. Connect a microphone, or use Space or tap.", secondary "Try again", which calls `capture.start()` again). Today one text, `FRIENDLY_TAP`, covers both. Map the kit's `permission-denied` and `no-device` error codes to the two texts. Req 4.4 asks only for a friendly message, so either text meets it.
    - Not adopted: the device select, input level meter, noise and latency tiles, "Measuring room" strip and "Measure latency" button are inside `MicCheck` from `@earworm/ui`, which this spec does not change (Req 10.3). The "Room too loud" state has no kit signal. The right-hand "STATUS LINE BY STATE" table is a copy spec, not a screen.
    - Input switch notice: after the toolbar Input control changes, show "Input: Tap" or "Input: Mic" in the status bar (artboard row `notice`).
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 14.11, 10.3_
  - [x] 23.8 Outcome banner and status bar
    - Artboards: Complete, Stopped, Exported, CountIn, Recording, Replay, Booth.
    - Outcome banner (30px, between the top band and the timeline, shown only when there is a message): an 8×8px square in a status colour (blue for playback, muted for cancel, green for export), the message, and at the right a one-press button. Today the outcome sits inside the footer next to the hint.
    - Texts. Playback finished: "Playback complete · {n} layers · {hits} hits · timing as performed" with "Play again". Pass cancelled by Esc or a hidden tab: "Pass cancelled · {layer} keeps its previous take ({n} hits)" with "Redo take" (use "no previous take" when the layer had no Hits). Export finished: "Exported {file name} · {size}" with "Export again". Pass completed (not drawn): "Take saved · {layer} · {n} hits" with "Play again". Today the booth sets no message at the end of a replay or when a pass ends or is cancelled, and the export message is "Exported {name} ({size}). Export again?". Req 14.10 asks for a status line for each of these outcomes. Build the lines in `ConsoleView` from the phase change and the store, or add an `outcome` field to the booth snapshot if a finished pass cannot be told from a cancelled one.
    - Conflict: the artboard says the file was "saved to Downloads". The browser decides where a download goes and Req 13.12 asks only for the name and size, so leave that out.
    - Status bar (24px): the hint at the left, "On-device · no audio recorded or sent" at the right. Hints by state: idle "Space = play · R = record armed layer · 1–8 = arm layer · Esc = stop"; count-in "Pre-roll · Space = hit · Esc cancels, previous take kept"; pass "Recording {layer} · Space or click the picture = hit · Esc cancels, previous take kept"; replay "Playing · Monitor: {Silent, Taps or Finished} · Esc stops". Keep "Esc to cancel the export" for the exporting phase. Pass the layer name and monitor mode into `keyboardHint`. Keep `role="status"` on the live message.
    - _Requirements: 6.5, 14.9, 14.10, 13.12_
  - [x] 23.9 Export, rendering and Clear all dialogs
    - Artboards: Export, Exporting, Exported, ClearAll.
    - Shared shell in `Dialog.tsx`: a full-window scrim (45 to 60% black) and a centred panel on `#1E1F22` with a 1px `#6E7279` border and a drop shadow, over the console.
    - Export dialog (560px): a header with the title "Export" and the picture summary at the right ("{scene name} · {mm:ss.mmm} · {n} layers · {n} hits"); a "FORMAT" label and four radio rows, each with a radio input, a bold name, a muted description and the file type at the right: "Video with Foley / Your picture plus every layer, ready to upload / .mp4 / .webm", "Foley mix / All layers mixed to one stereo file / .wav", "Stems / One file per layer, for a DAW or editor / {n} × .wav", "Cue list / Every hit with its layer and time / .csv". The selected row has a blue border. Then a "Sound" row with "Finished voices" and "Keep the video's own audio" (disabled for the built-in scene, Req 13.3), an "Audio" row "48 kHz · 24-bit" (Req 13.9), a "File name" field, and a footer "Rendered on this device. Hits play at their recorded times." with Cancel and a blue "Export". Today the formats are `role="radio"` buttons with no description and the default file name is `foley-booth`. Default the file name to `{scene or video name without extension}_foley` (`interview_cut_foley`, `corridor_foley`).
    - Foley mix wording: the artboard says "stereo". `runtime/export.ts` renders 2 channels, so the text is true, and Req 13.5 asks only for one WAV.
    - Rendering dialog (460px): "Rendering {file name}.{ext}", the line "Picture and sound render in real time. Keep this tab open.", a 6px progress bar, "{mm:ss.mmm} / {mm:ss.mmm}" at the left and the percentage at the right, and a "Cancel export" button (today "Cancel"). Conflict: Req 13.10 asks for real-time rendering only for Video with Foley. Show that sentence only for the video format, and "Rendering on this device." for the other formats. Esc still cancels.
    - Exported: the dialog closes and the banner of 23.8 shows the result.
    - Clear all dialog (360px, `role="alertdialog"`, raised `#2F3237` panel): title "Clear all {n} layers?", text "Removes every hit on every layer. Layers and voices stay. This can’t be undone.", buttons Cancel (focused first) and a red "Clear hits". Req 14.8 asks for the layer count, which the title provides. Use the same panel for the scene-change confirmation with its existing text.
    - _Requirements: 13.1, 13.2, 13.3, 13.9, 13.10, 13.11, 13.12, 14.8_
  - [ ] 23.10 Narrow (phone) recording layout
    - Artboards: PhoneRecording (390×844).
    - Below 600px wide, while the count-in or a pass runs, show a compact recording screen, top to bottom: a 44px top bar with "FOLEY BOOTH" at the left and the running timecode at the right (red, 17px); the picture at full width (390×219); a 36px caption line; a compact timeline with a 104px header column (colour strip, name 11px, hit count) and a 36px lane per layer, ruler labels `0:00`, `0:04`, `0:08`, non-armed layers at 45% opacity and a red playhead; the status line "Recording {layer} · Stop cancels, previous take kept"; and a bottom panel with an 88px "Tap here to hit" button (red outline, light red fill) and a 44px "Stop" button.
    - Hidden in this layout: the toolbar, the inspector, the arm and options controls, the banner and the Add layer row. They are disabled during a pass anyway and return at idle. At idle below 600px the console stacks into one column (toolbar controls wrap, viewer, inspector, timeline) with no other change; the artboard does not draw it.
    - The "Tap here to hit" button must feed the Tap_Source like the picture does. `createPlayback` takes one `pointerTarget`: use a wrapper element that contains the picture and the Tap button but not Stop, so Stop never counts as a Hit. Space still counts as a tap (Req 8.2).
    - The Stop button calls `booth.stopAll` (Req 6.1) and keeps the accessible name "Stop".
    - Conflict: none. The artboard covers only the recording state. The count-in below 600px uses the same layout with the overlay of 23.3.
    - _Requirements: 1.1, 1.2, 4.5, 6.1, 8.2, 14.3_
  - [ ] 23.11 Update the `tests/foley-booth/ui` tests the changes break
    - Update `tests/foley-booth/ui/console.test.tsx`, `tests/foley-booth/ui/keyboard.test.tsx` and `tests/foley-booth/ui/setup.test.tsx` for: the Continue label now "Allow microphone", the arm buttons as `role="radio"` with `aria-checked`, the new "Cancel export", "Clear hits" and "Open session" labels, the Add layer dialog and its "Preview" buttons, the "n of 8" count in the ruler header and the menu, the inspector Record take button, Voice button and "No take" text, the outcome banner and its follow-up buttons, and the Start dialog card names (which stay "Use microphone", "Use Space or tap", "Built-in scene", "Your video").
    - Add UI tests for: the banner texts and follow-ups of 23.8 for a completed replay, a cancelled pass and a finished export; the waiting-for-video state of 23.3 (Play and Record disabled, `--:--.---`); the export dialog defaults of 23.9 (file name, Keep the video's own audio disabled for the built-in scene, no real-time text for Cue list); `VOICE_MENU_LABEL` on the track header and the inspector; and the narrow layout of 23.10 (Tap here to hit feeds the tap source, Stop does not).
    - Keep every test that checks an accessible name, the keyboard-only session and the Space guard passing.
    - Done when: `npm test`, `npm run typecheck` and `npm run lint:deps` pass.
    - _Requirements: 4.1, 4.2, 8.1, 8.5, 8.6, 11.4, 11.8, 13.3, 14.8, 14.10_

## Notes

- Tasks 1 to 22 are complete. Task 23 is not started.
- Property tests use P1 to P12 from design.md: P1 timing round trip, P2 layer independence, P3 bounds and order, P4 tap equivalence, P5 latency applied once, P6 scene determinism, P7 layer count and arming, P8 export equals plan, P9 cue list round trip, P10 WAV header and length, P11 monitor modes, P12 cues follow the clock.
- Kit gaps (permission prompts that cannot be cancelled, MicCheck internals, non-exported synth helpers) are handled in the app per design.md and are not worked around in `packages/`.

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
    { "id": 16, "tasks": ["10.2", "13.1"] },
    { "id": 17, "tasks": ["13.2", "14.1"] },
    { "id": 18, "tasks": ["14.2"] },
    { "id": 19, "tasks": ["14.3", "15.1", "16.1", "17.1"] },
    { "id": 20, "tasks": ["15.2", "16.2", "17.2"] },
    { "id": 21, "tasks": ["15.3", "16.3"] },
    { "id": 22, "tasks": ["16.4", "18.1"] },
    { "id": 23, "tasks": ["18.2"] },
    { "id": 24, "tasks": ["18.3"] },
    { "id": 25, "tasks": ["18.4", "19.1", "19.2", "19.3"] },
    { "id": 26, "tasks": ["19.4", "19.5"] },
    { "id": 27, "tasks": ["19.6"] },
    { "id": 28, "tasks": ["19.7"] },
    { "id": 29, "tasks": ["21.1", "21.2"] },
    { "id": 30, "tasks": ["23.1"] },
    { "id": 31, "tasks": ["23.2", "23.5", "23.9"] },
    { "id": 32, "tasks": ["23.3", "23.6"] },
    { "id": 33, "tasks": ["23.4", "23.7"] },
    { "id": 34, "tasks": ["23.8"] },
    { "id": 35, "tasks": ["23.10"] },
    { "id": 36, "tasks": ["23.11"] }
  ]
}
```
