# Requirements Document

## Introduction

DON'T YOU GO is a 15-minute psychological horror game in `apps/dont-you-go`, built on the Earworm kit (`@earworm/core`, `@earworm/browser`, `@earworm/ui`). The player keeps three old mourning customs by knocking, humming and keeping still, by microphone or by taps. This spec covers the TONIGHT CUT: title and onboarding, prologue, Act I (kitchen clock only), Act II (three hives), Act III (notebook and last hive), and three endings. Items marked **[IF TIME]** are optional and come last in the task order.

Sources: `docs/dont-you-go-gdd.md` ("GDD", §5 is the game description, STEP 6 holds the properties P1 to P7) and `docs/ui-spec.md` ("UI spec"). Story text is not copied here. "GDD §5.5 L{n}" refers to a numbered line in the GDD §5.5 script. Thresholds come from GDD §5.9.

Hive mapping for this cut (GDD §5.2a): Hive 1 is GDD II.1, Hive 2 is GDD II.3 ("don't answer your name"), Hive 3 is GDD II.4 ("hums your note first"). Assumption: because copying the player's own name would be answering it, Hive 2 has no copy step. The hive knocks the name, the player keeps still for 6 s, and then tells the hive.

Constraint: no file under `packages/` changes, and no dependency is added without asking first.

## Glossary

- **Game**: The DON'T YOU GO app in `apps/dont-you-go`.
- **Kit**: `@earworm/core`, `@earworm/browser` and `@earworm/ui`, imported by package name.
- **Input_Layer**: The app code that wires capture, tap, gate, detectors and `listen()` into the Game.
- **Listener**: The `listen()` function in `src/listen.ts` that collects gated onsets for one task.
- **Judges**: The pure functions in `src/judge/` for knock, hum, silence and final choice.
- **Knock_Judge**: The Judge that scores a knock reply with `match` and returns accept, ambiguous or fail.
- **Hum_Judge**: The Judge that decides whether a hum or hold is long enough and, in mic mode, close enough to the stored note.
- **Silence_Judge**: The Judge that decides whether a silence task is kept, broken or ambiguous.
- **Final_Judge**: The Judge that compares a reply against the player's name and the Gran pattern.
- **Machine**: The state machine in `src/machine.ts` for beats, candle, strikes, hive states and endings.
- **Progression**: The beat data file `src/progression.ts` (targets, durations, replays, candle and strike rules).
- **Script**: The file `src/story/script.ts` that holds every on-screen line.
- **Audio_Layer**: The code in `src/audio/`: custom voices, ambient bed and `play()`.
- **Play**: The `play()` function that every scheduled sound goes through and that clamps gain.
- **Bed**: The ungated ambient sound with no transients and no pitched content above 80 Hz.
- **Cue**: A gated sound scheduled through the synth.
- **Gate**: The kit gate with a 250 ms tail that blocks the mic and tap while a Cue plays.
- **House_Speaking**: The UI state shown while a Cue is gated: "The house is speaking."
- **Knock**: A detected onset (mic) or a tap (tap mode).
- **Hum**: A voiced pitch Mark (mic) or a Space hold (tap mode).
- **Keep_Still**: No Knock and no sound-start (mic) or no tap (tap mode) for a set duration.
- **Mark**: A segmented event from `segment()` with a start and duration.
- **Name_Pattern**: The player's 3 to 6 knock rhythm stored in memory.
- **Gran_Pattern**: The seeded knock pattern that stands for Gran ("her knock"), 4 to 5 hits.
- **Stored_Note**: The player's hummed MIDI median, or the default note in tap mode.
- **Seeded_Plan**: The run plan derived from a seed taken at session start.
- **Strike**: A penalty on the current hive. Three Strikes make the hive leave.
- **Candle**: The 22 minute timer, minus 45 s per Strike, plus 30 s per hive told with no Strikes.
- **HUD**: CandleTimer, ActLabel, HiveRow with Tally, StatusLine, CaptionBar, VerbRule and StateLine (UI spec §3).
- **Notebook**: The Act III screen generated from this session's real events (GDD §5.5 L37).
- **Ending**: One of Told, Swarm or Unrung.
- **Tap_Explainer**: The no-microphone screen (UI spec §4 screen 4).
- **Mic_Check**: The screen that wraps `MicCheck` from `@earworm/ui` (UI spec §4 screen 5).

## Requirements

### Requirement 1: Title, content note and scare choice

**User Story:** As a player, I want to choose my scare level before play, so that I am never surprised by sudden loud sounds I did not accept.

#### Acceptance Criteria

1. WHEN the Game loads, THE Game SHALL show the Title screen (UI spec §4 screen 1) with Begin and Settings controls and a Leave control.
2. WHEN the player activates Begin, THE Game SHALL show the Content_Note screen with the text from GDD §5.10 and two buttons: "Play with jump scares" and "Play without".
3. WHEN the Content_Note screen appears, THE Game SHALL leave both buttons unselected and unfocused until the player acts.
4. WHEN the player picks a scare option, THE Game SHALL store the choice in memory and continue to the Mic_Explainer screen.
5. WHERE jump scares are off, THE Audio_Layer SHALL cap every scheduled peak at -20 dBFS.
6. WHERE jump scares are on, THE Audio_Layer SHALL cap scare peaks at 0.5 times master gain through Play.

### Requirement 2: Mic explainer before the browser prompt

**User Story:** As a player, I want to be told what the microphone is used for before the browser asks, so that I can choose to play without it.

#### Acceptance Criteria

1. WHEN the player has chosen a scare option, THE Game SHALL show the mic explainer (UI spec §4 screen 3) with the text from GDD §5.8 step 2 before any call to `capture.start()`.
2. WHEN the player chooses "Use microphone", THE Input_Layer SHALL call `capture.start()`.
3. WHEN the player chooses "Play with taps", THE Input_Layer SHALL select tap mode without calling `capture.start()`.
4. THE mic explainer SHALL give the two choices equal visual weight.

### Requirement 3: Tap path for denied or missing microphone

**User Story:** As a player without a usable microphone, I want to play by tapping with no error messaging, so that I can finish the game.

#### Acceptance Criteria

1. WHEN `canUseMic()` returns false, THE Game SHALL show the Tap_Explainer.
2. WHEN `capture.start()` rejects with `permission-denied` or `no-device`, THE Game SHALL switch to tap mode and show the Tap_Explainer without error styling.
3. THE Tap_Explainer SHALL list "Knock = tap Space or the screen", "Hum = hold it down" and "Keep still = hands off" and SHALL offer a Continue button.
4. WHEN the player chooses tap mode, THE Game SHALL accept a tap for every Knock, a hold for every Hum and no input for every Keep_Still.
5. THE Game SHALL make every mechanic playable in tap mode and SHALL NOT require a pitch in tap mode.
6. WHEN tap mode is active and the Stored_Note is needed, THE Game SHALL use the default note from GDD §5.3.
7. IF `capture.start()` succeeds but no level event arrives for 3 s, THEN THE Game SHALL offer tap mode on the Mic_Check screen.

### Requirement 4: Mic check

**User Story:** As a player, I want to see that the game hears me before it starts, so that I trust the input.

#### Acceptance Criteria

1. WHEN mic mode is active, THE Game SHALL show the Mic_Check screen (UI spec §4 screen 5) wrapping `MicCheck` from `@earworm/ui` and restyle it only through app CSS.
2. WHEN the Mic_Check screen appears, THE Game SHALL measure the noise floor for 2 s with the Bed playing.
3. WHEN the Mic_Check screen shows the calibration chime step, THE Game SHALL play the chime through Play.
4. WHEN the player knocks once during Mic_Check, THE Game SHALL tick the step, show a pulse and show "Heard."
5. THE Game SHALL offer "Play with taps" on the Mic_Check screen at all times.
6. WHEN the noise floor is above -40 dBFS, THE Input_Layer SHALL set the onset threshold to 14 dB, otherwise 10 dB (GDD §5.9).
7. THE Game SHALL import `MicCheck` only through `@earworm/ui` and SHALL NOT edit it.

### Requirement 5: Prologue

**User Story:** As a player, I want the house to learn my note and my knock, so that later beats use things that are mine.

#### Acceptance Criteria

1. WHEN the Mic_Check or Tap_Explainer step completes, THE Game SHALL show the intro lines GDD §5.5 L1 to L5 (UI spec §4 screen 7).
2. WHEN the "Hum your note" screen appears, THE Game SHALL ask for a 2 s Hum in mic mode or a 2 s Space hold in tap mode (GDD §5.5 L6).
3. WHEN a voiced Mark of at least 2 s is segmented in mic mode, THE Game SHALL store its median MIDI as the Stored_Note and show GDD §5.5 L7 (success).
4. WHEN a Space hold of at least 2 s completes in tap mode, THE Game SHALL accept it and store the default note.
5. IF the Hum is shorter than 2 s, THEN THE Game SHALL show the retry line from GDD §5.5 L7 and SHALL NOT count a Strike.
6. IF two Hum attempts fail, THEN THE Game SHALL store the default note and continue.
7. WHEN the "Knock your name" screen appears, THE Listener SHALL collect 3 to 6 Knocks and the Game SHALL store them as the Name_Pattern in memory (GDD §5.5 L8, L9).
8. IF fewer than 3 Knocks are collected, THEN THE Game SHALL show the retry line from GDD §5.5 L9 and keep the Name_Pattern unset.
9. WHEN the Name_Pattern is stored, THE Game SHALL show the real rhythm as gold dots with real spacing.

### Requirement 6: Act I, kitchen clock

**User Story:** As a player, I want to stop one clock by keeping still, so that I learn the silence verb safely.

#### Acceptance Criteria

1. WHEN Act I starts, THE Game SHALL show the act card (GDD §5.5 L11, L12) and then the kitchen clock screen (UI spec §4 screen 11).
2. WHILE the kitchen clock beat runs, THE Game SHALL treat it as practice and SHALL NOT count Strikes.
3. WHEN the kitchen clock starts, THE Silence_Judge SHALL require 8 s of Keep_Still with no distractor Cue.
4. WHEN the 8 s of Keep_Still completes, THE Game SHALL show "Stopped at {HH:MM}" using the player's real local time and show GDD §5.5 L14.
5. IF a break occurs during the kitchen clock, THEN THE Game SHALL show GDD §5.5 L15 and reset the 8 s count with no Strike.
6. WHEN the kitchen clock completes, THE Game SHALL record its real time for the Notebook.

### Requirement 7: "Was it you?" choice

**User Story:** As a player, I want to say whether a stray sound was mine, so that a false trigger is never punished.

#### Acceptance Criteria

1. WHEN a silence task sees its first break shorter than 250 ms, THE Game SHALL ask "Was it you?" (GDD §5.5 L16) and SHALL NOT count a Strike.
2. WHEN the player picks "It was me", THE Silence_Judge SHALL restart the silence count.
3. WHEN the player picks "It wasn't me", THE Silence_Judge SHALL continue the count, show GDD §5.5 L17 and log the moment for the Notebook.
4. WHILE the "Was it you?" panel is open, THE Game SHALL pause the silence timer and show the bar as paused.
5. WHEN a silence task sees a second break or a break of 250 ms or longer, THE Game SHALL treat it as a broken silence.
6. THE "Was it you?" check SHALL occur at most once per silence task.
7. THE Game SHALL give neither choice a cost.

### Requirement 8: Act II hive loop and hive 1

**User Story:** As a player, I want each hive to follow wake, tell, keep still, so that I learn one loop and use it three times.

#### Acceptance Criteria

1. WHEN Act II starts, THE Game SHALL show the act card (GDD §5.5 L22, L23) and the first hive.
2. WHEN Hive 1 is woken, THE Audio_Layer SHALL play an even 3-knock pattern (GDD §5.2a II.1) and THE Game SHALL show the caption for it.
3. WHEN Hive 1 is woken, THE Game SHALL allow 2 replays of the target through a "Hear it again" button.
4. WHEN the wake reply is accepted, THE Game SHALL move to the tell step.
5. WHEN the tell step starts for Hive 1, THE Hum_Judge SHALL require 2 s of Hum or hold.
6. WHEN the keep-still step starts for Hive 1, THE Silence_Judge SHALL require 6 s of Keep_Still while the hive answers.
7. WHEN all three steps pass, THE Game SHALL mark the hive told and show the told line (GDD §5.5 L26).
8. WHEN a hive is told with no Strikes, THE Machine SHALL add 30 s to the Candle.
9. THE Game SHALL use the Progression values for every target length, duration and replay count.

### Requirement 9: Hive 2, don't answer your name

**User Story:** As a player, I want a hive to knock my own name so that silence becomes resistance.

#### Acceptance Criteria

1. WHEN Hive 2 starts, THE Audio_Layer SHALL schedule a Cue that replays the Name_Pattern and THE Game SHALL show the caption "[the hive knocks your name]" (GDD §5.6).
2. WHEN Hive 2 starts, THE Game SHALL show GDD §5.5 L29.
3. WHILE the Name_Pattern Cue plays, THE Game SHALL pause the silence timer and show House_Speaking.
4. WHEN the Cue and Gate tail end, THE Silence_Judge SHALL require 6 s of Keep_Still.
5. IF the player knocks during the 6 s, THEN THE Machine SHALL count a Strike, show the failure line from GDD §5.5 L30 and record the answer for the Notebook.
6. WHEN the 6 s of Keep_Still completes, THE Game SHALL show the success line from GDD §5.5 L30.
7. WHEN Hive 2 passes the silence step, THE Hum_Judge SHALL require 3 s of Hum or hold, and THE Game SHALL allow 1 replay of the pattern before the silence step.

### Requirement 10: Hive 3, it hums your note first

**User Story:** As a player, I want the last hive to test what I learned, so that the loop has a harder final use.

#### Acceptance Criteria

1. WHEN Hive 3 starts, THE Audio_Layer SHALL schedule a Cue that hums the Stored_Note before the player acts and THE Game SHALL show GDD §5.5 L32 and the caption "[the hive hums your note]".
2. WHEN Hive 3 starts, THE Game SHALL offer 0 replays of the target.
3. WHEN the Hive 3 wake pattern plays, THE Audio_Layer SHALL play a 5-knock pattern once.
4. WHEN the tell step starts for Hive 3, THE Hum_Judge SHALL require 4 s of Hum or hold.
5. WHEN the keep-still step starts for Hive 3, THE Silence_Judge SHALL require 10 s of Keep_Still with distractor creaks.
6. IF an ambiguous reply occurs on Hive 3, THEN THE Game SHALL replay the target for free, as it does on every hive (GDD §5.2a).
7. WHEN Hive 3 completes, THE Game SHALL show the back-door line (GDD §5.5 L34).

### Requirement 11: Knock, hum and silence judgement

**User Story:** As a player, I want fair judging, so that one cough never ends my run.

#### Acceptance Criteria

1. WHEN a knock reply scores >= 0.60 with missed + extra <= 1, THE Knock_Judge SHALL accept it.
2. IF a reply scores between 0.40 and 0.59, THEN THE Game SHALL replay the target without a Strike, at most twice per task.
3. IF a reply scores below 0.40, THEN THE Machine SHALL count a Strike.
4. WHEN the same task has had 2 free replays, THE Knock_Judge SHALL treat a further 0.40 to 0.59 reply as a Strike.
5. WHEN a Hum or hold is judged, THE Hum_Judge SHALL require voiced time of at least 0.8 times the target duration.
6. WHILE mic mode is active, THE Hum_Judge SHALL require the Mark to be within 300 cents of the Stored_Note after octave folding, with confidence at least 0.8.
7. IF a Hum is too short, THEN THE Game SHALL show GDD §5.5 L25 and SHALL NOT count a Strike.
8. WHEN a break occurs in a silence task after the Gate tail ends, THE Silence_Judge SHALL count a `sound-start` or an onset as a break.
9. THE Game SHALL use the same `match`, hum and silence thresholds in every beat.
10. THE Progression SHALL change difficulty only through target length, duration, distractors and replay counts.
11. THE Judges SHALL take every time as a parameter and SHALL NOT read the clock.

### Requirement 12: Strikes, hive leaving and the Candle

**User Story:** As a player, I want clear stakes that cost time, not progress, so that a mistake never restarts the run.

#### Acceptance Criteria

1. THE Machine SHALL start the Candle at 22 minutes.
2. WHEN a Strike is counted, THE Machine SHALL reduce the Candle by 45 s and mark one Tally notch on the current hive.
3. WHEN a hive has 3 Strikes, THE Machine SHALL mark that hive as left and show GDD §5.5 L33.
4. WHEN a hive leaves, THE Game SHALL move to the next hive or to Act III if none remain.
5. WHEN all hives have left, THE Machine SHALL skip to the Swarm ending.
6. WHEN the Candle reaches zero, THE Machine SHALL end the current beat and select Unrung.
7. WHILE House_Speaking is shown, THE Machine SHALL pause the current silence-task countdown and SHALL keep the Candle running in real time.
8. THE Machine SHALL reach exactly one Ending for any sequence of passes and Strikes.
9. THE Game SHALL count no Strikes during the kitchen clock beat.

### Requirement 13: Gated sounds and the speaking state

**User Story:** As a player, I want to see why the house isn't hearing me, so that being ignored never feels like a bug.

#### Acceptance Criteria

1. WHILE a gated sound plays, THE Game SHALL show the "house is speaking" state and SHALL NOT judge input.
2. THE Input_Layer SHALL route all mic events through `gate.wrap(capture)` and all tap events through `gate.wrap(tap)` with a 250 ms tail.
3. THE Audio_Layer SHALL keep each Cue that overlaps a listening window at 400 ms or less with gaps of 600 ms or more.
4. THE Audio_Layer SHALL play the Bed ungated, with no transients and no pitched content above 80 Hz.
5. WHEN a Cue and its Gate tail end, THE Silence_Judge SHALL resume its countdown.
6. THE Game SHALL show the StateLine text "The house is speaking." in the muted style while gated.

### Requirement 14: Listener

**User Story:** As a developer, I want one collector for knock replies, so that every beat collects input the same way.

#### Acceptance Criteria

1. WHEN a cue's Gate window and tail end, THE Listener SHALL open.
2. WHILE open, THE Listener SHALL ignore a Knock within 120 ms of the previous accepted Knock.
3. WHEN 2,000 ms pass after the last accepted Knock, THE Listener SHALL close.
4. WHEN 10 s pass with no accepted Knock, THE Listener SHALL close.
5. WHEN the count of accepted Knocks reaches the target count plus 2, THE Listener SHALL close.
6. THE Listener SHALL take time from event timestamps and a clock parameter and SHALL NOT read `Date.now`, `performance.now` or `AudioContext.currentTime`.
7. THE Listener SHALL work from a `createReplaySource` stream so tests can run without audio.

### Requirement 15: Act III notebook

**User Story:** As a player, I want to see my own sounds written down with real times, so that I understand what the house has been hearing.

#### Acceptance Criteria

1. WHEN Act III starts, THE Game SHALL show the act card (GDD §5.5 L35, L36) and the Notebook (UI spec §4 screen 26).
2. WHEN the Notebook builds, THE Game SHALL include each GDD §5.5 L37 line only if the matching event happened, in time order.
3. THE Notebook SHALL include the name line with the real Knock count, the kitchen clock line, the humming line, the "It wasn't me" line, the "answered your name" line and the closing line, each with its real time.
4. WHERE tap mode is active, THE Notebook SHALL use the tap wording for the humming line and SHALL NOT name a note.
5. WHEN the Notebook builds, THE Game SHALL draw the real Name_Pattern dots with real spacing.
6. WHEN the Notebook finishes, THE Game SHALL show GDD §5.5 L38 to L40 and a Continue button.
7. IF no recorded event matches a line, THEN THE Game SHALL omit that line.
8. THE Notebook builder SHALL be a pure function of the session event log and a time-format parameter.

### Requirement 16: Last hive and final choice

**User Story:** As a player, I want the last choice to be mine, made with my own sounds, so that the ending is a confession.

#### Acceptance Criteria

1. WHEN the last hive screen appears, THE Game SHALL show GDD §5.5 L42 to L45 and accept a knock reply or silence.
2. WHEN the final reply's best score is >= 0.55 with a margin >= 0.10, THE Final_Judge SHALL select the matching ending.
3. WHEN the best score matches the Name_Pattern, THE Machine SHALL select Told.
4. WHEN the best score matches the Gran_Pattern, THE Machine SHALL select Swarm.
5. IF the final reply is below 0.55 or the margin is below 0.10, THEN THE Game SHALL show "Who?" and let the player try again.
6. WHEN two unclear tries have occurred, THE Game SHALL show both rhythms as dots (GDD §5.5 L44).
7. WHEN the first unclear try occurs, THE Game SHALL show the silence option (GDD §5.5 L45) with a visible 20 s countdown.
8. WHEN the 20 s countdown completes in Keep_Still, THE Machine SHALL select Unrung.
9. WHILE the silence countdown has not been shown, THE Final_Judge SHALL NOT count silence as a choice.
10. WHERE the Candle is under 2 minutes at the last hive, THE Game SHALL start the 20 s countdown immediately.
11. THE Seeded_Plan SHALL choose a Gran_Pattern whose hit count differs from the player's Name_Pattern.

### Requirement 17: Seeded plan

**User Story:** As a player, I want each run to differ slightly, so that a second run is not memorised.

#### Acceptance Criteria

1. WHEN a session starts, THE Game SHALL derive a seed from the session start time passed in as a parameter.
2. THE Seeded_Plan SHALL choose the Gran_Pattern, the Hive 1 pattern's panning and the clock pan positions from the seed.
3. THE Seeded_Plan SHALL give the same output for the same seed and Name_Pattern.
4. THE Seeded_Plan SHALL choose a Gran_Pattern with 4 or 5 hits and a hit count different from the Name_Pattern.
5. WHEN the Name_Pattern has 4 hits, THE Seeded_Plan SHALL choose a 5-hit Gran_Pattern, and WHEN it has 5 hits, THE Seeded_Plan SHALL choose a 4-hit one.
6. THE Seeded_Plan SHALL never change the Progression lengths or durations.

### Requirement 18: Endings and after-ending controls

**User Story:** As a player or judge, I want to reach each ending quickly, so that I can see all outcomes.

#### Acceptance Criteria

1. WHEN Told is selected, THE Game SHALL show the Told screen with the lines from GDD §5.5 (Told) and the HUD hidden.
2. WHEN Swarm is selected, THE Game SHALL show the Swarm screen with the lines from GDD §5.5 (Swarm).
3. WHEN Unrung is selected, THE Game SHALL show the Unrung screen with the lines from GDD §5.5 (Unrung), play the ticking Cue with its caption and show GDD §5.5 L31 caption text.
4. WHEN an Ending shows, THE Game SHALL list the endings found this session and "1 still hidden" where an Ending remains unfound.
5. WHEN an Ending shows, THE Game SHALL show "Return to the last hive", "Begin again", "About the customs" and "Leave" and the forgetting line.
6. WHEN the player chooses "Return to the last hive", THE Game SHALL restart only the last hive beat with this session's Notebook, hive states, candle and stored data.
7. WHEN the player chooses "Begin again", THE Game SHALL clear the Name_Pattern, Stored_Note and event log and reseed.
8. WHEN the player chooses "About the customs", THE Game SHALL show the text from GDD §5.5 and a Back button.
9. THE Game SHALL keep the "endings found" list in memory only.

### Requirement 19: HUD, captions and pulses

**User Story:** As a player, I want to see and read every sound, so that I can play with low hearing or with sound off.

#### Acceptance Criteria

1. THE Game SHALL show a caption and a pulse for every scheduled sound and every detected input.
2. THE Game SHALL use the GDD §5.6 caption table for caption text.
3. THE Game SHALL draw house sounds as hollow rings and the player's sounds as filled dots.
4. WHILE a gameplay screen is shown, THE Game SHALL show CandleTimer, ActLabel, HiveRow with Tally, StatusLine, CaptionBar, VerbRule and StateLine as laid out in UI spec §3.
5. THE CandleTimer SHALL show `role="img"` with `aria-label="Candle: {n} minutes left"` and a wax height of 470 × minutes left / 22.
6. THE StatusLine SHALL show hive counts and candle minutes with `role="status"`.
7. THE HiveRow SHALL give each hive an `aria-label` of the form "Hive 2: told".
8. THE Game SHALL set captions to 20 px or larger.
9. THE Game SHALL scale the 1440 × 810 stage to fit the window with a `#0A0806` letterbox.
10. THE Game SHALL use the UI spec tokens and fonts, put gold `#C98A3A` only on flame, the player's dots, told skeps, strike slashes and progress fills, and put no text in art.
11. THE UI SHALL provide one component per UI spec component and one screen per UI spec screen in the tonight cut.
12. WHEN the user prefers reduced motion, THE Game SHALL replace pulses with an opacity step and freeze the flame.
13. THE Game SHALL use real buttons with 44 px targets and visible focus.

### Requirement 20: Leave, pause on hidden tab, privacy

**User Story:** As a player, I want to be able to stop everything instantly, so that I stay in control of my microphone.

#### Acceptance Criteria

1. WHEN the player presses Esc or Leave, THE Game SHALL stop capture, tap and synth within 100 ms.
2. WHEN the player has left, THE Game SHALL show the Left screen (UI spec §4 screen 35) with its text and a button back to the Title.
3. WHEN the browser tab is hidden, THE Game SHALL pause the Candle, the Listener and all timers.
4. WHEN the tab is visible again, THE Game SHALL resume from the paused state.
5. THE Game SHALL make no network requests and SHALL NOT write to any storage API.
6. THE Game SHALL expose Leave on every screen, including the Title.
7. THE Game SHALL keep the Name_Pattern, Stored_Note and event log in memory only.

### Requirement 21: Pure judges and properties

**User Story:** As a developer, I want the judges testable in Node, so that fairness is proven rather than hoped for.

#### Acceptance Criteria

1. THE Judges SHALL live in `src/judge/` with no DOM, React or `@earworm/browser` imports.
2. THE Game SHALL implement P1 (Name vs Gran): for any Name_Pattern of 3 to 6 hits with 150 to 1,200 ms intervals, the Gran_Pattern differs in count, and replaying the name at tempo ×0.7 to ×1.4 with ±40 ms jitter classifies as "self".
3. THE Game SHALL implement P2 (Silence stability): for any floor in [-70, -35] dBFS and stationary level events within the floor ±4 dB, THE Silence_Judge never breaks, and any gated-through `sound-start` breaks it.
4. THE Game SHALL implement P3 (Hum octave invariance): `judgeHum(midi + 12k)` equals `judgeHum(midi)`.
5. THE Game SHALL implement P4 (Tap equivalence): a tap hold of duration d is judged the same as a pitch Mark of d.
6. THE Game SHALL implement P5 (Seed determinism): the same seed gives the same plan.
7. THE Game SHALL implement P7 (Always completable): for any sequence of strikes and passes, THE Machine reaches exactly one Ending and never an earlier beat.
8. THE Game SHALL leave P6 (ramp invariance) out of this cut.
9. THE property tests SHALL live in `tests/` at the repo root, import packages by name and use fast-check with at least 100 runs locally and 200 in CI.
10. THE Game SHALL include fixture tests that run the Listener and Judges on recorded kit fixtures through `createReplaySource`: `knock-3-even` accepted against hive 1, `fan` and `quiet-room` pass a 10 s silence, and `door` causes at most one break.

### Requirement 22: Code structure and boundaries

**User Story:** As a developer, I want a fixed layout and package boundaries, so that the code stays testable and checkable.

#### Acceptance Criteria

1. THE Game SHALL keep all its code under `apps/dont-you-go` and import the Kit only by package name.
2. THE Game SHALL make no change under `packages/`.
3. THE Game SHALL keep beat data only in `src/progression.ts`.
4. THE Game SHALL keep all on-screen lines only in `src/story/script.ts`, matching GDD §5.5 word for word.
5. THE Game SHALL keep the state machine in `src/machine.ts` and the audio code in `src/audio/`.
6. THE Game SHALL route all playback through Play, which clamps gain to 0.35 times master, or 0.5 times master for scares.
7. THE Game SHALL treat React as a peer dependency of the Kit and use React 19 in the app.
8. THE Game SHALL add no dependency without the user's approval.
9. THE Game SHALL pass `npm run typecheck`, `npm run lint:deps` and `npm test`.
10. THE Game SHALL keep Game-specific data inside `apps/dont-you-go` and not in `packages/`.
11. THE Game SHALL use TypeScript strict mode and ESM.
12. THE Game SHALL ship art as background only in `public/art/`.

### Requirement 23: Delivery order

**User Story:** As the builder, I want a task order that keeps the app running and gives me something playable early, so that I never end a session with a broken build.

#### Acceptance Criteria

1. THE task plan SHALL order tasks so that the app builds and runs after each task.
2. THE task plan SHALL build a vertical slice first: Title, then Prologue, then Hive 1, then a stub Ending, playable by tap, within the first two hours of work.
3. THE task plan SHALL keep each task to about 45 minutes or less.
4. THE task plan SHALL place every [IF TIME] item after all tonight-cut tasks, in the order listed in Requirement 24.
5. THE task plan SHALL place Judges and their property tests before the screens that call them.
6. THE task plan SHALL end with deploy-ready checks: `npm test`, `npm run typecheck` and `npm run lint:deps`.

### Requirement 24: [IF TIME] optional items

**User Story:** As the builder, I want optional work listed in priority order, so that I can cut from the bottom without rework.

#### Acceptance Criteria

1. WHERE time allows, THE Game SHALL add the dead bell: an 8 s Keep_Still beat at the bell that cannot fail, with the bell Cue and caption (GDD §5.2a III.2, UI spec §4 screen 27).
2. WHERE time allows, THE Game SHALL add the hall clock beat with Gran's knock and the note card (GDD §5.5 L18 to L21, UI spec §4 screens 14 and 15).
3. WHERE time allows, THE Game SHALL add scare 1, three knocks inside the house, with jump-scare on and off variants (GDD §5.10).
4. WHERE time allows, THE Game SHALL add the Pause screen and the Settings screen (UI spec §4 screens 33 and 34).
5. WHERE time allows, THE Game SHALL add the noisy-room prompt when the noise floor is above -35 dBFS (GDD §5.8 step 6).
6. WHERE time allows, THE Game SHALL add a fourth hive that hums before the player and uses no replays (GDD §5.2a II.2 and II.4).
7. WHERE time allows, THE Game SHALL add the bedroom clock (GDD §5.2a I.2).
8. THE optional items SHALL NOT change any tonight-cut requirement.
