# Requirements Document

## Introduction

Foley Booth is the second app in the Earworm monorepo, in `apps/foley-booth/`. The user watches a short silent picture (the built-in scene or an imported video), taps a desk (or presses Space) in time with what they see, one layer at a time, then plays the picture back with synthesised effects landing exactly where they performed them. The result can be exported as a video, a WAV mix, WAV stems or a cue list.

Principle: timing follows the performer, never a grid. A hit 80 ms late replays 80 ms late and exports 80 ms late. Nothing is snapped, quantised, nudged or corrected. Contrast with the other apps: the game judges rhythm, Foley Booth preserves it.

Scope: one built-in scene of about 8 s or one imported local video of up to 2 minutes, up to 8 layers, a palette of 12 synthesised voices, mic or tap input, and four export formats. This spec makes no change under `packages/`. Anything the kit cannot do is listed in the design hand-off notes, not worked around in the kit.

Revision note (v2): Requirements 1 to 10 keep their numbers. Requirements 11 to 14 are new. The v2 screens in `docs/foley-booth-v2/` guide layout and wording. Where they differ from this document (for example the pre-roll shown as "2"), this document wins.

## Glossary

- **Foley_Booth**: The app in `apps/foley-booth/`.
- **Audio_Clock**: The AudioContext clock in milliseconds. Every time in this spec is on it.
- **Scene**: The picture being performed to: the built-in animation or the Imported_Video. Its duration is `D` ms.
- **Built_In_Scene**: The silent corridor animation, about 8000 ms long, rendered from the Audio_Clock.
- **Imported_Video**: A local MP4, WebM or MOV file of at most 120000 ms chosen by the user. Its duration is `D` while it is the Scene.
- **Scene_Frame**: The pure function `sceneFrame(clipMs)` returning what to draw at clip time `clipMs` for the Built_In_Scene.
- **Layer**: One track with a name, a colour, a voice and a list of Hits. A session holds 3 to 8 Layers.
- **Armed_Layer**: The one Layer that the next Pass records onto. Exactly one Layer is armed at a time.
- **Voice**: A synthesised sound registered with `synth.registerVoice`.
- **Voice_Palette**: The 12 Voices in 4 groups: Feet (step wood, step stone, step gravel), Doors (creak, slam, latch, knock), Objects (rustle coat, clink glass, keys jingle), Room (hiss candle, gust draught).
- **Hit**: One onset Event on a Layer, stored as a clip time.
- **Pass**: One run of the Scene from clip 0 to `D` while recording the Armed_Layer.
- **passStartMs**: Audio_Clock time of Scene clip 0 for a Pass.
- **clipMs**: `event.timestamp - passStartMs` for a Hit.
- **replayStartMs**: Audio_Clock time of Scene clip 0 for a replay, equal to now plus the Lookahead.
- **Lookahead**: Fixed delay of 150 ms between pressing Play and replayStartMs.
- **Layer_Store**: Pure in-memory store of the ordered list of Layers and their Hits.
- **Schedule_Plan**: Pure list of `(layer, voice, atMs)` entries built from the Layer_Store and replayStartMs, produced by `planSchedule`.
- **Capture_Pipeline**: `createCapturePipeline` from `@earworm/browser`. It applies `Calibration.latencyMs` to mic Events.
- **Tap_Source**: `createTapSource` from `@earworm/browser`. Its Events are not latency-shifted.
- **Synth**: `createSynth` from `@earworm/browser`, with the Voice_Palette added by `registerVoice`.
- **Gate**: `createGate` from `@earworm/browser`.
- **MicCheck**: The component from `@earworm/ui`.
- **Caption**: On-screen text for a sound, for example "[footstep]", "[the door creaks]", "[the door slams]".
- **Pulse**: A short visual flash tied to one sound or Hit.
- **Tap_Mode**: Input by Space or pointer through the Tap_Source, with no microphone.
- **Monitor_Mode**: Replay variant: Silent, Taps (every Hit played with the built-in `click` voice) or Finished (every Hit played with its Layer's Voice).
- **Console**: The main screen: toolbar, viewer, caption strip, layer inspector, timeline and status bar.
- **Export_Dialog**: The dialog that offers the four Export_Formats.
- **Export_Format**: One of Video_With_Foley, Foley_Mix, Stems, Cue_List.
- **Video_With_Foley**: The picture plus every Layer, as MP4 where the browser can record it, otherwise WebM.
- **Foley_Mix**: All Layers mixed into one WAV file.
- **Stems**: One WAV file per Layer.
- **Cue_List**: A CSV file with one row per Hit, holding layer, voice and clip time.

## Requirements

### Requirement 1: Record a layer by mic or by tap

**User Story:** As a filmmaker, I want to perform one layer against the picture, so that my timing becomes that layer's hits.

#### Acceptance Criteria

1. WHEN the user starts a Pass on the Armed_Layer, THE Foley_Booth SHALL show a visual 3-2-1 count-in and then play the Scene from clip 0.
2. WHILE a Pass is running, THE Foley_Booth SHALL add one Hit to the Armed_Layer for each onset Event from the Capture_Pipeline or the Tap_Source.
3. WHEN an onset Event arrives during a Pass, THE Foley_Booth SHALL compute the Hit as `clipMs = event.timestamp - passStartMs`.
4. WHEN a Hit is computed, THE Foley_Booth SHALL keep the Hit only IF `0 <= clipMs < D`.
5. WHEN a mic onset Event and a tap onset Event have the same timestamp, THE Foley_Booth SHALL produce identical Layer contents for both.
6. WHEN onset Events arrive close together, THE Foley_Booth SHALL rely only on the onset detector's own refractory period to filter them and SHALL apply no debounce.
7. WHEN the Scene reaches `D`, THE Foley_Booth SHALL end the Pass and commit its Hits to the Armed_Layer.
8. WHILE a Pass is running, THE Foley_Booth SHALL show the Hits of the other Layers as visual ticks and play no sound for them.
9. THE Foley_Booth SHALL let the user choose the Armed_Layer manually and SHALL NOT classify sounds.

### Requirement 2: Replay preserves timing exactly

**User Story:** As a filmmaker, I want playback to land where I performed, so that my late or early hits stay late or early.

#### Acceptance Criteria

1. WHEN the user presses Play, THE Foley_Booth SHALL set `replayStartMs` to the Audio_Clock time at the press plus the Lookahead.
2. WHEN the user presses Play, THE Foley_Booth SHALL call `synth.schedule` once per Hit of every Layer at `replayStartMs + clipMs`, using that Layer's Voice.
3. THE Foley_Booth SHALL store, schedule and replay each `clipMs` without quantising, snapping, rounding to a grid, nudging or correcting.
4. WHEN the user presses Play, THE Foley_Booth SHALL render the Scene from the Audio_Clock using the same `replayStartMs` as the scheduled sounds.
5. WHEN the user presses Play, THE Foley_Booth SHALL build a fresh Schedule_Plan and a fresh replay.
6. IF `synth.schedule` rejects, THEN THE Foley_Booth SHALL show a message naming the failed Layer and continue scheduling the remaining Hits.
7. THE Foley_Booth SHALL offer the Monitor_Mode values Silent, Taps and Finished.
8. WHILE a replay is running, THE Foley_Booth SHALL keep Gate windows for synth output enabled so that microphone input does not re-enter the Layer_Store.

### Requirement 3: Layer independence

**User Story:** As a filmmaker, I want to redo, change or remove one layer without disturbing the others, so that I can fix one part at a time.

#### Acceptance Criteria

1. WHEN the user redoes a Layer and the new Pass ends, THE Foley_Booth SHALL replace the Hits of that Layer with the Hits of the new Pass and leave the Hits of every other Layer unchanged.
2. WHEN the user redoes a Layer and then discards the Pass, THE Foley_Booth SHALL keep the previous Hits of that Layer.
3. WHEN the user confirms Clear all, THE Foley_Booth SHALL remove the Hits of every Layer and keep every Layer and its Voice.
4. WHEN the user deletes a Layer, THE Foley_Booth SHALL leave the Hits of every other Layer unchanged.
5. WHEN the user changes the Voice of a Layer, THE Foley_Booth SHALL leave the Hits of every other Layer unchanged.
6. THE Foley_Booth SHALL show the Hits of each Layer as ticks on the timeline row of that Layer.

### Requirement 4: Microphone fallback to tap mode

**User Story:** As a user without a usable microphone, I want to finish the whole flow by tapping, so that I am not blocked.

#### Acceptance Criteria

1. WHEN the start dialog is shown, THE Foley_Booth SHALL offer "Use microphone" and "Use Space or tap" as input choices.
2. WHEN the user chooses the microphone, THE Foley_Booth SHALL show a message before the browser permission prompt, stating that sound is analysed on this device and nothing is recorded or sent.
3. WHEN the user chooses the microphone, THE Foley_Booth SHALL show MicCheck for the noise floor measurement and the optional latency measurement.
4. IF microphone permission is denied or no input device exists, THEN THE Foley_Booth SHALL switch to Tap_Mode and show a friendly message without error styling.
5. WHEN the user chooses "Use Space or tap", THE Foley_Booth SHALL start the Tap_Source with `now` bound to the Audio_Clock.
6. THE Foley_Booth SHALL apply no latency correction of its own to any Event.
7. WHEN the user switches Input between Mic and Tap in the toolbar while no Pass is running, THE Foley_Booth SHALL use the chosen input for the next Pass.

### Requirement 5: Captions and pulses

**User Story:** As a deaf or hard-of-hearing user, I want every sound shown as text and light, so that I can use the booth without hearing it.

#### Acceptance Criteria

1. WHEN a Hit is detected during a Pass, THE Foley_Booth SHALL show a Pulse and add a tick on that Layer's row.
2. WHEN a scheduled sound starts during a replay, THE Foley_Booth SHALL show that Voice's Caption in the caption strip and show a Pulse at `replayStartMs + clipMs`.
3. WHILE the Scene runs, THE Foley_Booth SHALL derive Caption and Pulse state from the Audio_Clock and not from timers.
4. THE Foley_Booth SHALL show each Caption as text, not only as an icon or colour.
5. THE Foley_Booth SHALL provide a Caption for each of the 12 Voices in the Voice_Palette.

### Requirement 6: Escape and hidden tab stop everything

**User Story:** As a user, I want to stop at once, so that a bad pass costs me nothing.

#### Acceptance Criteria

1. WHEN the user presses Esc during a Pass, THE Foley_Booth SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms and discard the partial Pass.
2. WHEN the user presses Esc during a replay, THE Foley_Booth SHALL stop the Synth and the Scene within 100 ms.
3. WHEN the document visibility changes to hidden during a Pass or replay, THE Foley_Booth SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms and discard any partial Pass.
4. WHEN a Pass is discarded, THE Foley_Booth SHALL leave the Layer_Store unchanged.
5. WHEN a stop completes, THE Foley_Booth SHALL return to the Console with the Layer_Store intact.
6. WHEN the document visibility changes to hidden during any export, THE Foley_Booth SHALL cancel the export as in Requirement 13, offer no download and show a status line saying the export was cancelled.

### Requirement 7: Privacy and offline behaviour

**User Story:** As a privacy-conscious user, I want nothing recorded or sent, so that I can use my microphone and my video safely.

#### Acceptance Criteria

1. THE Foley_Booth SHALL make no network request.
2. THE Foley_Booth SHALL hold only Event timestamps in memory for microphone input and SHALL retain no microphone audio samples.
3. THE Foley_Booth SHALL call no storage API (`localStorage`, `sessionStorage`, `indexedDB`, Cache API, cookies).
4. THE Foley_Booth SHALL bundle no audio file and no video file, and SHALL synthesise every sound through `synth.registerVoice` and `synth.schedule`.
5. THE Foley_Booth SHALL use no speech recognition.
6. THE Foley_Booth SHALL keep the Imported_Video and every exported file on the device, and SHALL hand an exported file to the browser only as a download the user started.

### Requirement 8: Keyboard-only operation

**User Story:** As a keyboard user, I want to complete the whole flow without a mouse, so that I am not excluded.

#### Acceptance Criteria

1. THE Foley_Booth SHALL make every control reachable with Tab and operable with Enter.
2. WHILE a Pass is running, THE Foley_Booth SHALL count Space as a tap and SHALL NOT activate a focused button with Space.
3. WHILE no Pass is running and no replay is running, WHEN the user presses Space and no button or dialog control has focus, THE Foley_Booth SHALL start a replay.
4. WHILE no Pass is running, THE Foley_Booth SHALL let Space and Enter activate a focused button.
5. THE Foley_Booth SHALL give every control an accessible name.
6. THE Foley_Booth SHALL let a user with no microphone and no pointer complete this sequence: start, add a layer, record each Layer, replay, change a voice, delete a layer, redo, clear, export.
7. WHEN the user presses R and no Pass is running, THE Foley_Booth SHALL start a Pass on the Armed_Layer.
8. WHEN the user presses a digit key from 1 to 8 and a Layer exists at that position, THE Foley_Booth SHALL arm that Layer.
9. WHEN the user presses Esc, THE Foley_Booth SHALL stop the running Pass or replay, or close the open menu or dialog.
10. THE Foley_Booth SHALL let the user open the Add layer menu and the voice menu, move through their options with the arrow keys, preview an option, choose an option with Enter and close the menu with Esc.
11. WHILE a text field has focus, THE Foley_Booth SHALL treat R, Space and digit keys as text input and not as shortcuts.

### Requirement 9: Built-in scene and voice palette

**User Story:** As a filmmaker, I want a built-in scene whose picture is provably in sync with sound, and a palette of voices to perform with, so that I can trust the timing and have enough sounds to work with.

#### Acceptance Criteria

1. THE Scene_Frame SHALL be a pure function of `clipMs` and SHALL read no clock.
2. THE Foley_Booth SHALL draw the Built_In_Scene as SVG or canvas.
3. THE Built_In_Scene SHALL show a figure walking a dark corridor for about 8 steps, a door creaking open, the figure passing through, the door slamming, and a candle guttering, with no graphic violence.
4. THE Foley_Booth SHALL register all 12 Voices of the Voice_Palette with `synth.registerVoice`.
5. THE `creak` voice SHALL last under 400 ms per Hit.
6. THE Foley_Booth SHALL keep Scene and Voice data in `apps/foley-booth/src/story/`.
7. THE Foley_Booth SHALL register the Voices under these ids and groups: Feet (`step` for step wood, `step-stone`, `step-gravel`), Doors (`creak`, `slam`, `latch`, `knock`), Objects (`rustle-coat`, `clink-glass`, `keys-jingle`), Room (`hiss-candle`, `gust-draught`).

### Requirement 10: Structure, tests and steering

**User Story:** As a maintainer, I want the app to follow the monorepo layout and be testable without audio, so that the sync claim is provable.

#### Acceptance Criteria

1. THE Foley_Booth SHALL place pure logic (clip time, Layer_Store, Schedule_Plan, Scene_Frame, WAV encoding, Cue_List formatting and parsing, export timing) in `apps/foley-booth/src/logic/`, with no DOM access and no clock reads.
2. THE Foley_Booth SHALL use the layout `apps/foley-booth/src/{logic,runtime,ui,story}`, include a `package.json` with `exports`, and define a `foley-booth-logic` Vitest project that runs `tests/foley-booth/logic/`.
3. THE Foley_Booth SHALL import `@earworm/*` by package name and SHALL NOT change any file under `packages/`.
4. THE Foley_Booth SHALL add no dependency.
5. THE Foley_Booth SHALL ship `.kiro/steering/foley-booth.md` with front matter `inclusion: fileMatch` and `fileMatchPattern: apps/foley-booth/**`, and that file SHALL state the v2 rules.
6. WHEN recorded fixtures are fed through `createReplaySource` with no live audio, THE Foley_Booth logic SHALL produce 3 Hits for `knock-3-even`, 8 Hits for `clap-8`, and 0 Hits for each of `fan` and `quiet-room`, for a Pass that contains all of their onsets.

### Requirement 11: Layers and voices

**User Story:** As a filmmaker, I want to add layers, choose their voices and remove them, so that I can build a sound design with as many parts as the picture needs.

#### Acceptance Criteria

1. WHEN a session starts, THE Foley_Booth SHALL create three Layers (Footsteps with voice `step`, Door creak with voice `creak`, and Door slam with voice `slam`) and arm Footsteps.
2. WHEN the user chooses Add layer, THE Foley_Booth SHALL show the Voice_Palette in its 4 groups, with a preview control for each Voice.
3. WHEN the user chooses a Voice in the Add layer menu, THE Foley_Booth SHALL append a Layer that has that Voice, no Hits and a name taken from the Voice, and SHALL arm the new Layer.
4. IF the session already holds 8 Layers, THEN THE Foley_Booth SHALL disable Add layer and show "8 of 8" as the layer count.
5. WHEN the user previews a Voice, THE Foley_Booth SHALL play that Voice once through the Synth without adding a Hit to any Layer.
6. WHEN the user changes the Voice of a Layer, THE Foley_Booth SHALL keep every Hit of that Layer at its exact clip time.
7. WHEN the user deletes a Layer, THE Foley_Booth SHALL remove that Layer and its Hits, and SHALL arm the Layer that now occupies the deleted Layer's position, or the last Layer if no Layer occupies that position.
8. IF the session holds one Layer, THEN THE Foley_Booth SHALL disable Delete layer.
9. THE Foley_Booth SHALL keep exactly one Armed_Layer at all times.
10. THE Foley_Booth SHALL show a read-only layer inspector for the Armed_Layer containing its name, Voice, hit count and the clip time of each Hit in seconds to 3 decimals.
11. THE Foley_Booth SHALL show each Hit time in the inspector exactly as stored, with no editing control.

### Requirement 12: Import a video

**User Story:** As a filmmaker, I want to perform sound onto my own clip, so that the booth works on real footage.

#### Acceptance Criteria

1. THE Foley_Booth SHALL let the user choose an Imported_Video from the start dialog, from a drop zone in the viewer, and from the Scene menu in the toolbar.
2. WHEN the user chooses a file of type MP4, WebM or MOV whose duration is at most 120000 ms, THE Foley_Booth SHALL make it the Scene with `D` equal to its duration in ms.
3. THE Foley_Booth SHALL read the Imported_Video from the local file and SHALL NOT upload it.
4. WHILE a Pass or replay runs on an Imported_Video, THE Foley_Booth SHALL mute the video's own audio.
5. WHILE an Imported_Video is playing, THE Foley_Booth SHALL keep the video's current time within 40 ms of the clip time on the Audio_Clock by correcting the video, and SHALL NOT change any Hit.
6. IF the file type is not MP4, WebM or MOV, or the browser cannot decode the file, THEN THE Foley_Booth SHALL show a status line naming the problem and keep the current Scene.
7. IF the video is longer than 120000 ms, THEN THE Foley_Booth SHALL show a status line giving the 2 minute limit and keep the current Scene.
8. WHEN the user chooses "Use built-in scene", THE Foley_Booth SHALL make the Built_In_Scene the Scene.
9. WHEN the Scene changes while any Layer holds Hits, THE Foley_Booth SHALL ask the user to confirm before the change, and WHEN the user confirms, THE Foley_Booth SHALL remove the Hits of every Layer and keep every Layer and its Voice. WHEN the Scene changes while no Layer holds Hits, THE Foley_Booth SHALL change the Scene without asking for confirmation.
10. WHEN the Scene changes, THE Foley_Booth SHALL release the previous Imported_Video's local file reference.

### Requirement 13: Export

**User Story:** As a filmmaker, I want to take my performance out of the booth, so that I can use it in an editor or upload it.

#### Acceptance Criteria

1. WHEN the user chooses Export, THE Foley_Booth SHALL show the Export_Dialog with four formats: Video with Foley, Foley mix, Stems and Cue list.
2. THE Export_Dialog SHALL offer the options "Finished voices", "Keep the video's own audio" and a file name field.
3. WHERE the Scene is the Built_In_Scene, THE Export_Dialog SHALL disable "Keep the video's own audio".
4. WHEN the user exports Video with Foley, THE Foley_Booth SHALL produce an MP4 file if the browser can record MP4, and a WebM file otherwise.
5. WHEN the user exports Foley mix, THE Foley_Booth SHALL produce one WAV file of `D` ms holding every Layer.
6. WHEN the user exports Stems, THE Foley_Booth SHALL produce one WAV file per Layer, each of `D` ms.
7. WHEN the user exports Cue list, THE Foley_Booth SHALL produce a CSV file with a header row and one row per Hit, each row holding layer name, voice id and clip time in ms.
8. THE Foley_Booth SHALL place every sound of every Export_Format at `clipMs` from clip 0 of the export, equal to the time `planSchedule` gives for the same Layer_Store with `replayStartMs` equal to 0.
9. THE Foley_Booth SHALL write each WAV file as 48 kHz, 24-bit PCM.
10. WHEN the user exports Video with Foley, THE Foley_Booth SHALL render in real time, show a progress bar with elapsed and total time, and offer Cancel.
11. WHEN the user cancels an export, THE Foley_Booth SHALL within 100 ms stop any real-time recording, discard any rendered result and offer no download.
12. WHEN an export finishes, THE Foley_Booth SHALL offer the file as a browser download and show its name and size in a status line.
13. IF an export fails, THEN THE Foley_Booth SHALL show a status line naming the format and the cause and keep the Layer_Store unchanged.
14. THE Foley_Booth SHALL write the Cue_List so that `parseCueList(formatCueList(x))` equals `x`.
15. WHERE "Finished voices" is off, THE Foley_Booth SHALL render each Hit with the `click` voice.

### Requirement 14: Console layout

**User Story:** As a filmmaker, I want one screen that shows picture, layers and timing together, so that I can work without switching views.

#### Acceptance Criteria

1. THE Foley_Booth SHALL show a toolbar containing the Scene menu, the transport controls (Return to zero, Stop, Play, Record armed layer), a timecode readout, the Monitor control (Silent, Taps, Finished), the Input control (Mic, Tap) and Export.
2. THE Foley_Booth SHALL show the timecode readout as the current clip time over `D`, with both values formatted `mm:ss.mmm`.
3. THE Foley_Booth SHALL show a viewer containing the Scene, with a caption strip below the picture.
4. THE Foley_Booth SHALL show a layer inspector for the Armed_Layer beside the viewer.
5. THE Foley_Booth SHALL show a timeline containing a ruler, one row per Layer and a playhead positioned from the Audio_Clock.
6. THE Foley_Booth SHALL show, for each Layer, a track header containing a colour strip, an arm control, the Layer name, the Voice, the hit count and an options menu.
7. THE Foley_Booth SHALL show Add layer and Clear all below the track rows.
8. WHEN the user chooses Clear all, THE Foley_Booth SHALL ask for confirmation, naming the Layer count, before removing any Hit.
9. THE Foley_Booth SHALL show a status bar containing a keyboard hint for the current state and the line "On-device · no audio recorded or sent".
10. WHEN a Pass ends, a replay ends, a Pass is cancelled or an export finishes, THE Foley_Booth SHALL show a status line stating the outcome and offering a one-press follow-up action (Play again, Redo take or Export again).
11. WHEN the Foley_Booth loads for the first time, THE Foley_Booth SHALL show the start dialog with a Picture choice (Built-in scene or Your video) and an Input choice.
12. WHEN the user presses Return to zero, THE Foley_Booth SHALL set the playhead and the picture to clip time 0.

### Not in scope (WON'T)

Waveform editing, per-hit nudging, quantise or snap, sound classification, saving projects, loading saved takes, accounts, analytics, mixing faders.

## Correctness Properties

Tests use fast-check: 100 runs locally, 200 in CI.

- **P1 Timing round trip.** For any `passStartMs`, `replayStartMs` and clip times in `[0, D)`, recording then planning gives times exactly `replayStartMs + clipMs`, with the same count and order. Differences from the performed timing are preserved, never reduced. (Req 1, 2)
- **P2 Layer independence.** For any list of 3 to 8 Layers and any Layer A, redoing, clearing, deleting or changing the Voice of A leaves the Hits of every other Layer identical, and changing the Voice of A leaves A's own Hits identical. (Req 3, 11)
- **P3 Bounds.** Hits with `clipMs < 0` or `clipMs >= D` are excluded. All others are kept in ascending order. (Req 1.4)
- **P4 Tap equivalence.** Tap onsets and mic onsets with the same timestamps produce identical Layers. (Req 1.5)
- **P5 Latency applied once.** The clip-time function gives the same result for any `Calibration.latencyMs`. (Req 4.6)
- **P6 Scene determinism.** `sceneFrame(t)` returns an identical result for the same `t`. (Req 9.1)
- **P7 Layer count and arming.** For any sequence of add, delete and arm operations, the Layer count stays between 1 and 8 and exactly one Layer is armed. (Req 11.4, 11.8, 11.9)
- **P8 Export equals plan.** For any Layer_Store and `D`, the sound start times used by Foley mix, each stem and Cue list equal the times from `planSchedule` with `replayStartMs` 0, with the same count, in every Export_Format. (Req 13.8)
- **P9 Cue list round trip.** For any Layer_Store, `parseCueList(formatCueList(x))` equals `x`, including layer names containing commas, quotes and newlines. (Req 13.14)
- **P10 WAV header and length.** For any `D` and Layer_Store, the encoded WAV has a valid RIFF header, 48000 Hz, 24 bits, and a data length of `round(D * 48)` frames times the channel count times 3 bytes, so its duration equals `D`. (Req 13.5, 13.6, 13.9)

Fixture tests (Req 10.6) wrap onset Events from `fixtures/recorded` in a `Recording` and feed them through `createReplaySource`.
