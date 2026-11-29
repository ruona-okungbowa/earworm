# Requirements Document

## Introduction

Foley Booth is the second app in the Earworm monorepo, in `apps/foley-booth/`. The user watches a short silent scene, taps a desk (or presses Space) in time with what they see, one layer at a time, then plays the scene back with synthesised effects landing exactly where they performed them.

Principle: timing follows the performer, never a grid. A hit 80 ms late replays 80 ms late. Nothing is snapped, quantised, nudged or corrected. Contrast with the other apps: the game judges rhythm, Foley Booth preserves it.

Scope: one built-in scene of about 8 s, three layers (Footsteps, Door creak, Door slam), mic or tap input. Budget is about 4 hours of build. This spec makes no change under `packages/`. Anything the kit cannot do is listed in the design hand-off notes, not worked around in the kit.

## Glossary

- **Foley_Booth**: The app in `apps/foley-booth/`.
- **Audio_Clock**: The AudioContext clock in milliseconds. Every time in this spec is on it.
- **Scene**: The built-in silent animation, rendered from the Audio_Clock, with duration `D` ms (about 8000).
- **Scene_Frame**: The pure function `sceneFrame(clipMs)` returning what to draw at clip time `clipMs`.
- **Layer**: One of three tracks: Footsteps (voice `step`), Door creak (voice `creak`), Door slam (voice `slam`).
- **Hit**: One onset Event on a Layer, stored as a clip time.
- **Pass**: One run of the Scene from clip 0 to `D` while recording one Layer.
- **passStartMs**: Audio_Clock time of Scene clip 0 for a Pass.
- **clipMs**: `event.timestamp - passStartMs` for a Hit.
- **replayStartMs**: Audio_Clock time of Scene clip 0 for a replay, equal to now plus the Lookahead.
- **Lookahead**: Fixed delay of 150 ms between pressing Play and replayStartMs.
- **Layer_Store**: Pure in-memory store of Hits per Layer.
- **Schedule_Plan**: Pure list of `(voice, atMs)` pairs built from the Layer_Store and replayStartMs.
- **Capture_Pipeline**: `createCapturePipeline` from `@earworm/browser`. It applies `Calibration.latencyMs` to mic Events.
- **Tap_Source**: `createTapSource` from `@earworm/browser`. Its Events are not latency-shifted.
- **Synth**: `createSynth` from `@earworm/browser`, with the Foley Booth voices added by `registerVoice`.
- **Gate**: `createGate` from `@earworm/browser`.
- **MicCheck**: The component from `@earworm/ui`.
- **Caption**: On-screen text for a sound: "[footstep]", "[the door creaks]", "[the door slams]".
- **Pulse**: A short visual flash tied to one sound or Hit.
- **Tap_Mode**: Input by Space or pointer through the Tap_Source, with no microphone.
- **Compare_Mode**: Replay variant: Silent, Your taps, or Finished.

## Requirements

### Requirement 1: Record a layer by mic or by tap

**User Story:** As a filmmaker, I want to perform one layer against the picture, so that my timing becomes that layer's hits.

#### Acceptance Criteria

1. WHEN the user starts a Pass on a Layer, THE Foley_Booth SHALL show a visual 3-2-1 count-in and then play the Scene from clip 0.
2. WHILE a Pass is running, THE Foley_Booth SHALL add one Hit to the selected Layer for each onset Event from the Capture_Pipeline or the Tap_Source.
3. THE Foley_Booth SHALL compute each Hit as `clipMs = event.timestamp - passStartMs`.
4. THE Foley_Booth SHALL keep a Hit only WHEN `0 <= clipMs < D`.
5. THE Foley_Booth SHALL produce identical Layer contents for a mic onset Event and a tap onset Event that have the same timestamp.
6. THE Foley_Booth SHALL leave all Hit filtering of close onsets to the onset detector's own refractory period and add no debounce.
7. WHEN the Scene reaches `D`, THE Foley_Booth SHALL end the Pass and commit its Hits to the selected Layer.
8. WHILE a Pass is running, THE Foley_Booth SHALL show the Hits of the other Layers as visual ticks and play no sound for them.
9. THE Foley_Booth SHALL let the user choose the Layer manually and SHALL NOT classify sounds.

### Requirement 2: Replay preserves timing exactly

**User Story:** As a filmmaker, I want playback to land where I performed, so that my late or early hits stay late or early.

#### Acceptance Criteria

1. WHEN the user presses Play, THE Foley_Booth SHALL set `replayStartMs` to the Audio_Clock time now plus the Lookahead.
2. WHEN the user presses Play, THE Foley_Booth SHALL call `synth.schedule` once per Hit of every Layer at `replayStartMs + clipMs`, using that Layer's voice.
3. THE Foley_Booth SHALL store, schedule and replay each `clipMs` without quantising, snapping, rounding to a grid, nudging or correcting.
4. THE Foley_Booth SHALL render the Scene from the Audio_Clock using the same `replayStartMs` as the scheduled sounds.
5. THE Foley_Booth SHALL build a fresh Schedule_Plan and a fresh replay for every Play press.
6. IF `synth.schedule` rejects, THEN THE Foley_Booth SHALL show a message naming the failed Layer and continue scheduling the remaining Hits.
7. WHERE Compare_Mode is available, THE Foley_Booth SHALL offer Silent, Your taps (every Hit played with the built-in `click` voice) and Finished.
8. WHILE a replay is running, THE Foley_Booth SHALL keep Gate windows for synth output enabled so that microphone input does not re-enter the Layer_Store.

### Requirement 3: Layer independence

**User Story:** As a filmmaker, I want to redo one layer without losing the others, so that I can fix one part at a time.

#### Acceptance Criteria

1. WHEN the user redoes a Layer and the new Pass ends, THE Foley_Booth SHALL replace only that Layer's Hits.
2. WHEN the user redoes a Layer and the Pass is discarded, THE Foley_Booth SHALL keep the previous Hits of that Layer.
3. WHEN the user presses Clear all, THE Foley_Booth SHALL remove the Hits of all three Layers.
4. THE Foley_Booth SHALL show each Layer's Hits as ticks on that Layer's timeline row.

### Requirement 4: Microphone fallback to tap mode

**User Story:** As a user without a usable microphone, I want to finish the whole flow by tapping, so that I am not blocked.

#### Acceptance Criteria

1. WHEN the start screen is shown, THE Foley_Booth SHALL offer "Use microphone" and "Use Space or tap".
2. WHEN the user chooses the microphone, THE Foley_Booth SHALL explain that sound is analysed on this device and nothing is recorded or sent, before the browser prompt.
3. WHEN the user chooses the microphone, THE Foley_Booth SHALL show MicCheck for the noise floor and the optional latency measurement.
4. IF microphone permission is denied or no input device exists, THEN THE Foley_Booth SHALL switch to Tap_Mode and show a friendly line without error styling.
5. WHEN the user chooses "Use Space or tap", THE Foley_Booth SHALL start the Tap_Source with `now` bound to the Audio_Clock.
6. THE Foley_Booth SHALL apply no latency correction of its own to any Event.

### Requirement 5: Captions and pulses

**User Story:** As a deaf or hard-of-hearing user, I want every sound shown as text and light, so that I can use the booth without hearing it.

#### Acceptance Criteria

1. WHEN a Hit is detected during a Pass, THE Foley_Booth SHALL show a Pulse and add a tick on that Layer's row.
2. WHEN a scheduled sound starts during a replay, THE Foley_Booth SHALL show that Layer's Caption and a Pulse at `replayStartMs + clipMs`.
3. WHILE the Scene runs, THE Foley_Booth SHALL derive Caption and Pulse state from the Audio_Clock and not from timers.
4. THE Foley_Booth SHALL show each Caption as text, not only as an icon or colour.

### Requirement 6: Escape and hidden tab stop everything

**User Story:** As a user, I want to stop at once, so that a bad pass costs me nothing.

#### Acceptance Criteria

1. WHEN the user presses Esc during a Pass, THE Foley_Booth SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms and discard the partial Pass.
2. WHEN the user presses Esc during a replay, THE Foley_Booth SHALL stop the Synth and the Scene within 100 ms.
3. WHEN the document becomes hidden during a Pass or replay, THE Foley_Booth SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms and discard any partial Pass.
4. WHEN a Pass is discarded, THE Foley_Booth SHALL leave the Layer_Store unchanged.
5. WHEN a stop completes, THE Foley_Booth SHALL return to the Booth screen with the Layer_Store intact.

### Requirement 7: Privacy and offline behaviour

**User Story:** As a privacy-conscious user, I want nothing recorded or sent, so that I can use my microphone safely.

#### Acceptance Criteria

1. THE Foley_Booth SHALL make no network request.
2. THE Foley_Booth SHALL hold only Event timestamps in memory and SHALL retain no audio samples.
3. THE Foley_Booth SHALL call no storage API (`localStorage`, `sessionStorage`, `indexedDB`, Cache API, cookies).
4. THE Foley_Booth SHALL contain no audio file, video file or third-party asset, and synthesise every sound through `synth.registerVoice` and `synth.schedule`.
5. THE Foley_Booth SHALL use no speech recognition.

### Requirement 8: Keyboard-only operation

**User Story:** As a keyboard user, I want to complete the whole flow without a mouse, so that I am not excluded.

#### Acceptance Criteria

1. THE Foley_Booth SHALL make every control reachable with Tab and operable with Enter.
2. WHILE a Pass is running, THE Foley_Booth SHALL count Space as a tap and SHALL NOT activate a focused button with Space.
3. WHILE no Pass is running, THE Foley_Booth SHALL let Space and Enter activate a focused button.
4. THE Foley_Booth SHALL give every control an accessible name.
5. THE Foley_Booth SHALL let a user with no microphone and no pointer complete: start, record each Layer, replay, redo, clear.

### Requirement 9: Scene and voices

**User Story:** As a filmmaker, I want a scene whose picture is provably in sync with sound, so that I can trust the timing.

#### Acceptance Criteria

1. THE Scene_Frame SHALL be a pure function of `clipMs` and SHALL read no clock.
2. THE Foley_Booth SHALL draw the Scene as SVG or canvas and SHALL use no `<video>` element.
3. THE Scene SHALL show a figure walking a dark corridor for about 8 steps, a door creaking open, the figure passing through, the door slamming, and a candle guttering, with no graphic violence.
4. THE Foley_Booth SHALL register voices `step`, `creak` and `slam` with `synth.registerVoice`.
5. THE `creak` voice SHALL last under 400 ms per Hit.
6. THE Foley_Booth SHALL keep Scene and voice data in `apps/foley-booth/src/story/`.

### Requirement 10: Structure, tests and steering

**User Story:** As a maintainer, I want the app to follow the monorepo layout and be testable without audio, so that the sync claim is provable.

#### Acceptance Criteria

1. THE Foley_Booth SHALL place pure logic (clip time, Layer_Store, Schedule_Plan, Scene_Frame) in `apps/foley-booth/src/logic/` with no DOM and no clock reads.
2. THE Foley_Booth SHALL use the layout `apps/foley-booth/src/{logic,runtime,ui,story}`, a `package.json` with `exports`, and a `foley-booth-logic` Vitest project running `tests/foley-booth/logic/`.
3. THE Foley_Booth SHALL import `@earworm/*` by package name and change nothing under `packages/`.
4. THE Foley_Booth SHALL add no dependency.
5. THE Foley_Booth SHALL ship `.kiro/steering/foley-booth.md` with front matter `inclusion: fileMatch` and `fileMatchPattern: apps/foley-booth/**`, stating: timing follows the performer and is never quantised, snapped or nudged; picture and sound both run from the Audio_Clock; latency is applied once by the capture pipeline; scene and voice data stay in the app; every input has a tap equivalent and every sound has a Caption and a Pulse; no network, no storage, no audio retained.
6. WHEN recorded fixtures are fed through `createReplaySource` with no live audio, THE Foley_Booth logic SHALL produce 3 Hits for `knock-3-even`, 8 for `clap-8`, and 0 for `fan` and `quiet-room`, for a Pass that contains all their onsets.

### Not in scope (WON'T)

Importing video, waveform editing, per-hit nudging, quantise or snap, sound classification, more than one scene, more than three layers, exporting audio, saving projects, accounts, analytics, mixing faders.

### Optional (COULD, only after every requirement above is done)

WHERE take download is offered, THE Foley_Booth SHALL save and load a take as JSON with `serialiseRecording` and `parseRecording`, containing Events only.

## Correctness Properties

Tests use fast-check: 100 runs locally, 200 in CI.

- **P1 Timing round trip.** For any `passStartMs`, `replayStartMs` and clip times in `[0, D)`, recording then planning gives times exactly `replayStartMs + clipMs`, with the same count and order. Differences from the performed timing are preserved, never reduced. (Req 1, 2)
- **P2 Layer independence.** For any Layers A and B, redoing or clearing A leaves B's Hits identical. (Req 3)
- **P3 Bounds.** Hits with `clipMs < 0` or `clipMs >= D` are excluded. All others are kept in ascending order. (Req 1.4)
- **P4 Tap equivalence.** Tap onsets and mic onsets with the same timestamps produce identical Layers. (Req 1.5)
- **P5 Latency applied once.** The clip-time function gives the same result for any `Calibration.latencyMs`. (Req 4.6)
- **P6 Scene determinism.** `sceneFrame(t)` returns an identical result for the same `t`. (Req 9.1)

Fixture tests (Req 10.6) wrap onset Events from `fixtures/recorded` in a `Recording` and feed them through `createReplaySource`.
