# Requirements Document

## Introduction

Don't You Go is a 15-minute psychological horror game for the browser in `apps/dont-you-go` (Vite + React), built on the Earworm Kit (`@earworm/core`, `@earworm/browser`, `@earworm/ui`; see the `earworm-kit` and `do-as-i-do` specs). Someone in the house has died, and the bees must be told before the Candle burns out. The Player knocks on a desk, hums and keeps still. Input comes from a microphone (Microphone mode) or the space bar (Tap mode): a tap is a knock, a hold is a hum, and hands off is keeping still. Tap mode reaches every screen.

The App is a story told in a Prologue and three Acts (Stop the clocks, Tell the bees, Ring the bell), then one of three Endings (Told, Swarm, Unrung). One state machine drives every screen. The App changes nothing under `packages/`.

**Status of this document.** The game design document (the source of truth for story, mechanics, thresholds, script and the "Step 6" EARS requirements) was not available when this document was written. The Player chose to proceed without it. This document therefore holds only what the request states. Every value, text and rule that the request does not state is marked "TBD from game design document" and listed in the Open Items section. Nothing in this document invents a threshold, a script line or a Step 6 requirement. WHEN the game design document is supplied, this document MUST be reconciled with it before design starts.

Conventions inherited from the workspace rules:

- Every time value is in milliseconds on the Audio_Clock. Pure functions and judges take the current time as a parameter and never read `Date.now`, `performance.now` or `AudioContext.currentTime`.
- The App imports `@earworm/*` by package name. App-specific data (the Story_Script, the Progression_Data) stays in the App.
- `@earworm/core` stays pure. The App's judges are App code and may use `@earworm/core` functions.
- Tests live in `tests/` at the repository root, run with Vitest, and import packages by name. Property tests use fast-check with at least 100 runs locally and 200 in CI. The test list is TBD from game design document.

## Glossary

- **App**: The Don't You Go web app in `apps/dont-you-go`.
- **Kit**: The packages `@earworm/core`, `@earworm/browser` and `@earworm/ui`.
- **Player**: The person using the App.
- **House**: The unseen source of the sounds the Player must answer. It exists only as sound, text and picture.
- **Session**: One play-through from the Title_Screen to an Ending or to the Left_Screen.
- **Game_Machine**: The single App state machine that drives every screen and takes the current time as a parameter.
- **Screen**: One state of the Game_Machine that the App shows. The Screens are listed in Requirement 2.
- **Prologue**: The three Screens after the Noisy_Room_Prompt: intro lines, Hum your note, Knock your name.
- **Act**: One of Act I "Stop the clocks", Act II "Tell the bees", Act III "Ring the bell".
- **Hive**: One of the four skep hives of Act II. Hive states: untold, told, current, left.
- **Strike**: One failed attempt at the current Hive, shown as a Tally mark. Three marks are shown under the current Hive. The effect of a Strike is TBD from game design document.
- **Scare**: The three-knocks event of Act II (Requirement 8).
- **Candle**: The 22-minute countdown whose wax height is the only timer on screen.
- **Verb**: One of KNOCK, HUM or KEEP STILL.
- **Tap_Mode**: The Input_Mode in which a Space press or a pointer press on the stage is the input.
- **Mic_Mode**: The Input_Mode in which the Capture_Pipeline provides the input.
- **Input_Mode**: Either Mic_Mode or Tap_Mode.
- **Knock**: A single Onset_Event from the Input_Mode's source. In Tap_Mode a Knock is a press shorter than the Hum_Hold_Minimum.
- **Hum**: A sustained input. In Mic_Mode it is a pitched sound segment. In Tap_Mode it is a held Space press or pointer press. A Hum is judged by duration, not by pitch accuracy.
- **Hum_Hold_Minimum**: The shortest press that Tap_Mode counts as a Hum. TBD from game design document.
- **Keep_Still**: The input state in which no accepted input occurs for the required silence time.
- **Judge**: A pure function of the collected input events and the current time that returns a verdict. The Judges are the Knock_Judge, the Hum_Judge, the Silence_Judge and the Final_Choice_Judge.
- **Listener**: The App function `listen()` that collects the gated Onset_Events and other events of one step into a list for a Judge.
- **Story_Script**: The single file `src/story/script.ts`. It holds all story text.
- **Progression_Data**: The single App data file that holds every progression value (thresholds, counts, durations, hive order, Candle length).
- **Caption**: A bracketed italic text that describes a sound or a detected input, with its direction.
- **Stage**: The 1440 by 810 pixel layout area that the App scales to fit the window.
- **Scene_Art**: A 16:9 background picture in `public/art/*.jpg` with no text in the image.
- **HUD**: The heads-up display on gameplay Screens: ActLabel, SkepRow, Tally, Status, CandleTimer, Pause and Leave.
- **Footer**: The three-part block at the bottom of every gameplay Screen: CaptionBar, VerbRule and StateLine.
- **Gameplay_Screen**: Any Screen from the first Prologue Screen up to and including an Ending Screen, except the pre-play Screens, Pause, Settings and Left_Screen. (Whether ending Screens show the HUD is TBD from game design document.)
- **State_Line**: The italic line under the VerbRule (for example "Listening", "Accepted", "The house is speaking.").
- **Gated_Sound**: A House sound that the Synth plays through the Gate, so that the Gate drops Onset_Events inside its Gate_Window.
- **Scare_Choice**: The Player's choice on the Content_Note Screen, with no default value: scares on or scares off.
- **Notebook_Lines**: The lines of Gran's notebook, generated from the real events and times of the current Session.
- **Real_Local_Time**: The Player's local clock time, read once when the stopped-clock moment happens, and passed to the pure function that builds the clock text.
- **Final_Choice**: The choice at the last Hive in Act III between the two rhythms and saying nothing.
- **Say_Nothing_Countdown**: The 20,000 ms period in which the Player may choose to say nothing at the last Hive.
- **Unclear_Try**: One input at the last Hive that the Final_Choice_Judge cannot classify as either rhythm.
- **Ending**: One of Told, Swarm or Unrung.
- **Endings_Found**: The list of Endings the Player has reached, shown on the Ending Screens. Persistence of this list across page loads is TBD from game design document. The App writes nothing to storage (Requirement 18).
- **Reduced_Motion**: The `prefers-reduced-motion: reduce` media setting.
- **Kit terms**: Onset_Event, Frame, Pattern, Match_Score, Gate, Gate_Window, Synth, Voice, Tap_Source, Capture_Pipeline, Calibrator, Calibration, MicCheck, canUseMic, Noise_Floor, Replay_Source, Recording, Kit_Error, Audio_Clock and Timestamp are as defined in the `earworm-kit` spec.

## Requirements

### Requirement 1: App scope and boundaries

**User Story:** As a developer, I want the game to sit on top of the Kit without changing it, so that the Kit stays reusable by the other apps.

#### Acceptance Criteria

1. THE App SHALL live in `apps/dont-you-go` and SHALL be built with Vite and React 19.
2. THE App SHALL import `@earworm/core`, `@earworm/browser` and `@earworm/ui` by package name only, and SHALL contain zero relative or path-based imports that resolve into `packages/` (for example `../../packages/...`).
3. THE App SHALL leave every file under `packages/` byte-identical to its state before the App was added, so that `git diff` against the base commit reports zero changed paths under `packages/`.
4. THE App SHALL keep its Story_Script, Progression_Data, Scene_Art references and Judges inside `apps/dont-you-go` and SHALL place none of them in `packages/`.
5. THE App SHALL declare `react` and `react-dom` as dependencies, and SHALL declare `@earworm/core`, `@earworm/browser` and `@earworm/ui` with the version `*`, matching the `do-as-i-do` App `package.json`.
6. WHEN `npm run lint:deps` runs, THE dependency-cruiser configuration SHALL report zero violations for `apps/dont-you-go` and SHALL exit with code 0.
7. WHEN `npm run typecheck` runs, THE workspace SHALL type-check `apps/dont-you-go` in TypeScript strict mode, report zero errors and exit with code 0.
8. THE App SHALL be completable by a Player within a play time of 15 minutes, with a tolerance of plus or minus 3 minutes, measured from the Title Screen to an Ending Screen. The exact pacing targets per Act are TBD from game design document.
9. THE App SHALL add no dependency beyond React, react-dom and the three Kit packages without prior approval, and SHALL list every other dependency it declares in the Open Items section. The list of any additional dependencies is TBD from game design document.
10. IF a change to a file under `packages/` is required for the App to work, THEN THE App SHALL NOT include that change, and the need SHALL be recorded in the Open Items section as a request for a separate Kit change.

### Requirement 2: Game state machine and Screens

**User Story:** As a player, I want one consistent flow from the title to an ending, so that I always know where I am.

#### Acceptance Criteria

1. THE Game_Machine SHALL be the only owner of the current Screen, and SHALL drive every Screen listed in criteria 2 to 7. WHEN the App loads, THE Game_Machine SHALL start on the Title Screen.
2. THE Game_Machine SHALL provide these pre-play Screens in this order: Title, Content note, Mic explainer, Tap explainer, Mic check, Noisy room prompt. WHILE the Input_Mode is Tap_Mode, THE Game_Machine SHALL skip the Mic check Screen. WHILE the Input_Mode is Mic_Mode, THE Game_Machine SHALL skip the Tap explainer Screen (Requirement 4 criteria 3 to 8).
3. THE Game_Machine SHALL provide these Prologue Screens in this order: intro lines, Hum your note, Knock your name.
4. THE Game_Machine SHALL provide these Act I Screens in this order: act card, kitchen clock, clock stopped at the Player's real local time, "Was it you?" choice, Gran's hall clock (copy her knock), note card from M.
5. THE Game_Machine SHALL provide these Act II Screens: act card, then for each Hive a wake step, a tell step and a keep-still step, the Scare, the Hive 3 name knock, the Hive 4 note hum, the Hive leaving, and the back door.
6. THE Game_Machine SHALL provide these Act III Screens in this order: act card, Gran's notebook, dead bell, last Hive (Final_Choice).
7. THE Game_Machine SHALL provide the three Ending Screens Told, Swarm and Unrung, and the system Screens Pause, Settings and Left_Screen.
8. WHEN the Game_Machine receives an event, THE Game_Machine SHALL compute the next Screen and the next state as a pure function of the current state, the event and the supplied current time in milliseconds on the Audio_Clock, and SHALL read no clock.
9. IF the Game_Machine receives an event that is not valid in the current Screen, THEN THE Game_Machine SHALL keep the current Screen and the current state unchanged, SHALL start no sound, SHALL show no error indication, and SHALL return no error.
10. THE Game_Machine SHALL expose the order and transitions of the Screens as data that tests can read. The data SHALL list, for every Screen, the events valid on it and the Screen each event leads to, so that a test can walk every path from Title to each of the Told, Swarm and Unrung Endings.
11. THE exact transitions between the Act II Screens (the order of Hives, which Hive is the Scare Hive, which Hive leaves) are TBD from game design document, except the placements stated in criterion 5.
12. WHEN the Game_Machine moves to a Screen, THE App SHALL show that Screen and no other Screen, and THE Game_Machine SHALL end in the Screen the transition data names for that state and event.
13. WHEN the Player opens Pause or Settings from a Gameplay_Screen, THE Game_Machine SHALL keep the Screen it came from and the state of its step, so that Resume (Requirement 16 criterion 3) returns to that Screen with the same state. The Screen that Settings returns to when opened from Pause is TBD from game design document.
14. IF the Game_Machine reaches an Ending Screen or the Left_Screen, THEN THE Game_Machine SHALL accept only the events of that Screen as listed in the transition data (Requirement 10 criteria 5 to 8 for Ending Screens, Requirement 16 criterion 16 for the Left_Screen).

### Requirement 3: Content note and Scare_Choice

**User Story:** As a player, I want to choose whether I get jump scares before anything frightening happens, so that I can play comfortably.

#### Acceptance Criteria

1. WHEN the Content note Screen is shown, THE App SHALL present the Scare_Choice with exactly two options, "scares on" and "scares off", with neither option selected, and with no sound or flash played before the Player makes the Scare_Choice.
2. WHILE no Scare_Choice has been made, THE App SHALL disable the control that continues past the Content note Screen, and the disabled control SHALL not advance the Game_Machine when activated by pointer, Enter or Space.
3. WHEN the Player selects one option, THE App SHALL enable the continue control, SHALL mark the selected option with text and with a visible selected state, and SHALL mark the other option as not selected.
4. WHEN the Player selects the other option before continuing, THE App SHALL replace the earlier selection, so that exactly one option is selected at a time.
5. THE App SHALL make each Scare_Choice option reachable with the Tab key and operable with Enter or Space, SHALL give each option an accessible name, and SHALL expose its selected state to assistive technology.
6. WHERE scares are off, THE App SHALL replace every sudden loud sound and every sudden visual flash with the quiet alternative defined for it in the Story_Script, including during the Scare (Requirement 8 criterion 1).
7. WHERE scares are on, THE App SHALL play the full-strength scare sounds defined in the Story_Script.
8. WHEN the Player changes the jump-scare setting in Settings, THE App SHALL apply the new value to every scare that starts after the change, SHALL leave any scare already playing unchanged, and SHALL keep the Game_Machine state otherwise unchanged.
9. WHEN the Player continues from the Content note Screen, THE App SHALL hold the Scare_Choice in memory for the Session and SHALL show the Mic explainer Screen (Requirement 4 criterion 2).
10. WHEN the Player activates Begin again, THE App SHALL clear the Scare_Choice, so that the Content note Screen shows neither option selected (Requirement 10 criterion 6).
11. IF the Game_Machine reaches the Scare, or any other scare sound or flash, with no Scare_Choice recorded, THEN THE App SHALL treat scares as off.
12. THE gain limits, the list of scare sounds, the list of sudden visual flashes, and the quiet alternative for each are TBD from game design document.
13. THE Content note text is TBD from game design document.

### Requirement 4: Microphone setup and Tap_Mode

**User Story:** As a player without a usable microphone, I want a full keyboard route through the game, so that I can play every screen.

#### Acceptance Criteria

1. WHEN the App loads, THE App SHALL create no AudioContext, SHALL produce no audio output, and SHALL make zero microphone permission requests until the Player activates the microphone control on the Mic explainer Screen.
2. WHEN the Player continues from the Content note Screen, THE App SHALL show the Mic explainer Screen, which explains why the microphone is used and offers two controls: use the microphone, and use Tap_Mode. Each control SHALL be reachable with the Tab key and operable with Enter or Space.
3. IF `canUseMic` returns false, THEN THE App SHALL set the Input_Mode to Tap_Mode, SHALL make zero microphone permission requests, and SHALL show the Tap explainer Screen. The App SHALL not show the microphone control as available on the Mic explainer Screen.
4. WHEN the Player activates the microphone control on the Mic explainer Screen and `canUseMic` returns true, THE App SHALL make exactly one microphone permission request.
5. IF the microphone permission request returns "denied" or reports that no microphone exists, THEN THE App SHALL set the Input_Mode to Tap_Mode and SHALL show the Tap explainer Screen with the same neutral styling as every other Screen and with no error styling, error code or error wording.
6. WHEN the Player chooses Tap_Mode on the Mic explainer Screen, THE App SHALL set the Input_Mode to Tap_Mode, SHALL make zero microphone permission requests, and SHALL show the Tap explainer Screen.
7. THE Tap explainer Screen SHALL state that a tap is a knock, a hold is a hum and hands off is keeping still. The remaining text is TBD from game design document.
8. WHEN the microphone permission request is granted, THE App SHALL set the Input_Mode to Mic_Mode and SHALL show the Mic check Screen, which wraps the `@earworm/ui` MicCheck.
9. THE Mic check Screen SHALL show a MicMeter with level bars only and SHALL show no waveform.
10. WHEN the Player continues from the Mic check Screen, THE App SHALL show the Noisy room prompt Screen. The condition that triggers the prompt, and its text, are TBD from game design document.
11. WHILE the Input_Mode is Tap_Mode, THE App SHALL accept the Space key and a pointer press on the Stage as the only inputs on every Gameplay_Screen, using the Kit Tap_Source, and SHALL treat an input from the microphone as no input.
12. WHILE the Input_Mode is Tap_Mode and a step is open, THE App SHALL treat a Space press as one input only, SHALL ignore the repeated key events produced by holding Space, and SHALL not let that Space press activate a focused control.
13. WHEN a Tap_Mode press is released, THE App SHALL classify it as a Knock IF its duration is shorter than the Hum_Hold_Minimum, and as a Hum IF its duration is equal to or longer than the Hum_Hold_Minimum. The Hum_Hold_Minimum value is TBD from game design document and lives in the Progression_Data.
14. WHILE the Input_Mode is Mic_Mode, THE App SHALL accept microphone input on every Gameplay_Screen and SHALL offer a control in Settings to switch to Tap_Mode.
15. WHEN the Player changes the Input_Mode in Settings, THE App SHALL stop the old source, start the new source, discard the events collected in the current step, and keep every other Game_Machine state, including the Candle's remaining time and the Session record, unchanged.
16. IF the new source cannot start when the Player changes the Input_Mode in Settings, THEN THE App SHALL keep the previous Input_Mode and its source running, SHALL keep the Game_Machine state unchanged, and SHALL show the Kit_Error code in Settings.
17. WHILE the Input_Mode is Mic_Mode, WHEN the Player activates the recalibrate control in Settings, THE App SHALL run the Kit Calibrator and SHALL apply the resulting Calibration to the Capture_Pipeline.
18. IF the Calibrator returns a Kit_Error, THEN THE App SHALL keep the previous Calibration applied, SHALL show the Kit_Error code in Settings, and SHALL keep the Game_Machine state unchanged.
19. IF the Capture_Pipeline or the Tap_Source returns a Kit_Error during a step, THEN THE App SHALL pause the current step, SHALL show the Kit_Error code with a control to switch to Tap_Mode and a control to retry, SHALL discard the events collected in that step, and SHALL count no Strike.
20. THE App SHALL give every Screen a keyboard route to its primary action, so that a Player using only the Space key, the Enter key and the Tab key can reach an Ending from the Title Screen.

### Requirement 5: Prologue

**User Story:** As a player, I want the game to learn my note and my knock name first, so that the house can call me by them later.

#### Acceptance Criteria

1. WHEN the Prologue intro lines Screen is shown, THE App SHALL show the intro lines from the Story_Script and SHALL offer a continue control that is reachable with the Tab key and operable with Enter or Space. The text is TBD from game design document.
2. WHEN the Hum your note Screen is shown, THE App SHALL collect the Player's Hum with the Listener. WHEN the Listener returns an accepted Hum, THE App SHALL store the Hum's pitch in hertz (in Mic_Mode) or its duration in milliseconds (in Tap_Mode) as the Player_Note, replacing any earlier Player_Note.
3. WHEN the Knock your name Screen is shown, THE App SHALL collect the Player's Knocks with the Listener. WHEN the Listener returns an accepted set of Knocks, THE App SHALL store the intervals in milliseconds between consecutive Knock Timestamps, in order, as the Player_Name_Pattern, replacing any earlier Player_Name_Pattern.
4. THE App SHALL keep the Player_Note and the Player_Name_Pattern in memory for the Session only, SHALL write neither to storage, and SHALL discard both when the Session ends or begins again.
5. WHEN the Hive 3 name knock occurs (Requirement 8), THE App SHALL play the Player_Name_Pattern with the House.
6. WHEN the Hive 4 note hum occurs (Requirement 8), THE App SHALL play the Player_Note before the Player is asked to hum.
7. The minimum and maximum lengths of a valid note and name pattern, and the retry rule, are TBD from game design document.
8. IF the collected Hum or Knocks fall outside the valid lengths of criterion 7, THEN THE App SHALL stay on the current Prologue Screen, SHALL store nothing, SHALL show a State_Line that says the input was not accepted, and SHALL let the Player try again.
9. WHILE no valid Player_Note is stored, THE App SHALL disable the control that continues past the Hum your note Screen. WHILE no valid Player_Name_Pattern is stored, THE App SHALL disable the control that continues past the Knock your name Screen.

### Requirement 6: Act I, Stop the clocks

**User Story:** As a player, I want the first act to teach me to knock and answer, so that I can use the same moves in the later acts.

#### Acceptance Criteria

1. WHEN Act I starts, THE App SHALL show the Act I act card with the ActLabel "ACT I" and the title "STOP THE CLOCKS".
2. THE Game_Machine SHALL show the Act I Screens in this order: act card, kitchen clock, clock stopped at the Player's real local time, "Was it you?" choice, Gran's hall clock, note card from M (Requirement 2 criterion 4).
3. WHEN the clock-stopping moment on the "clock stopped at the Player's real local time" Screen occurs, THE App SHALL read the Real_Local_Time exactly once, SHALL pass it as a parameter to a pure function that builds the clock text, and SHALL store the Real_Local_Time and its time of occurrence in the Session record (Requirement 13).
4. WHILE the "clock stopped at the Player's real local time" Screen is shown, THE App SHALL show the clock text built from the stored Real_Local_Time and SHALL NOT read the local clock again.
5. WHEN Gran's notebook Screen is shown, THE App SHALL build the clock text in the Notebook_Lines from the Real_Local_Time stored in the Session record and SHALL NOT read the local clock again (Requirement 9 criterion 2).
6. WHEN the "Was it you?" Screen is shown, THE App SHALL offer the answers defined in the Story_Script, with none selected, and SHALL record the Player's selected answer and the time of selection in the Session record (Requirement 13). The number of answers is TBD from game design document.
7. WHEN the Gran's hall clock Screen is shown, THE App SHALL play Gran's knock pattern as a Gated_Sound and, WHEN the Gated_Sound ends, SHALL open a step in which the Listener collects the Player's Knocks and the Knock_Judge judges the Player's copy.
8. WHEN the Player's copy is accepted by the Knock_Judge, THE App SHALL show the note card from M.
9. IF the Player's copy is not accepted, THEN THE App SHALL follow the retry rule in the Progression_Data and SHALL keep the Game_Machine on the Gran's hall clock Screen unless the retry rule states otherwise. The retry rule, and whether a failed copy in Act I counts as a Strike, are TBD from game design document.
10. IF the Capture_Pipeline or the Tap_Source returns a Kit_Error during the Gran's hall clock Screen, THEN THE App SHALL follow Requirement 4 criterion 19 and SHALL count no failed copy.
11. WHILE the Input_Mode is Tap_Mode, THE App SHALL let the Player complete every Act I Screen with the Space key and Tab key only, with each press shorter than the Hum_Hold_Minimum judged as a Knock (Requirement 4 criteria 11 and 20).
12. The kitchen clock behaviour, the answer options, Gran's knock pattern, the format of the clock text and the text of the note card are TBD from game design document.

### Requirement 7: Act II, Tell the bees

**User Story:** As a player, I want to tell each hive in turn by waking, telling and keeping still, so that the ritual feels real.

#### Acceptance Criteria

1. WHEN Act II starts, THE App SHALL show the Act II act card with the ActLabel "ACT II" and the title "TELL THE BEES".
2. WHEN a Hive becomes current, THE App SHALL run three steps for that Hive in this order, starting each step only after the previous step succeeded: wake (the Player copies the House pattern with Knocks), tell (the Player makes a Hum), keep still (the Player makes no accepted input). THE Game_Machine SHALL show that Hive as current in the SkepRow and SHALL show a Tally of three marks under it, with one mark filled per Strike of that Hive.
3. WHEN the wake step runs, THE App SHALL play the Hive's pattern as a Gated_Sound, SHALL open the Listener only after the Gated_Sound has finished, and SHALL judge the Player's Knocks with the Knock_Judge against the Hive's pattern. The Hive patterns are TBD from game design document.
4. WHEN the tell step runs, THE App SHALL judge the Player's Hum with the Hum_Judge by the duration of the Hum segments and not by pitch. The required Hum duration is TBD from game design document.
5. WHEN the keep still step runs, THE App SHALL judge the Player's silence with the Silence_Judge. The step SHALL succeed when no accepted input occurs for the required silence time and SHALL fail when an accepted input occurs earlier. The required silence time is TBD from game design document.
6. WHEN all three steps of a Hive succeed, THE App SHALL mark that Hive told, SHALL show it as gold in the SkepRow, and SHALL make the next Hive current. The Hive order is TBD from game design document.
7. IF a step fails, THEN THE App SHALL add one Strike to the current Hive, SHALL fill one more Tally mark for that Hive, SHALL keep every Strike already counted, and SHALL apply the retry rule in the Progression_Data. The retry rule, the retry counts and the effect of the third Strike are TBD from game design document.
8. IF the Capture_Pipeline or the Tap_Source returns a Kit_Error during a step, THEN THE App SHALL add no Strike for that error, as stated in Requirement 4 criterion 19.
9. THE SkepRow SHALL show each of the four Hives in exactly one of these states: untold as an outline, told as gold, current with a glow, left as dashed.
10. WHILE a Hive is left, THE App SHALL not run the wake, tell or keep still step for that Hive and SHALL not accept any input as telling it.
11. The Hive patterns, the required Hum duration, the required silence time, the retry counts and the Hive order are TBD from game design document and live in the Progression_Data.

### Requirement 8: Act II events

**User Story:** As a player, I want the act to build dread through events that break the routine, so that the game feels like horror and not a rhythm test.

#### Acceptance Criteria

1. WHEN the Scare occurs, THE App SHALL play exactly three knocks from the House as a Gated_Sound, SHALL show one Caption with its direction for each knock, SHALL add no Strike, and SHALL apply the Scare_Choice (Requirement 3): the full-strength scare sound where scares are on, and the quiet alternative from the Story_Script where scares are off. The number of knocks is three in both cases.
2. WHEN the Hive 3 name knock Screen is shown, THE App SHALL play the Player_Name_Pattern as a Gated_Sound, using the Timestamp intervals stored in the Prologue (Requirement 5), SHALL show a Caption with its direction for each knock, and SHALL show the State_Line "The house is speaking." until the pattern ends. The Player is asked to knock only after the pattern ends.
3. WHEN the Hive 4 note hum Screen is shown, THE App SHALL play the Player_Note as a Gated_Sound before the Player is asked to hum, SHALL show a Caption for the sound, and SHALL show the State_Line "The house is speaking." until the note ends. The Hum_Judge then judges the Player's hum by duration and not by pitch accuracy (Requirement 11).
4. IF the Player_Name_Pattern or the Player_Note is absent from memory when criterion 2 or 3 applies, THEN THE App SHALL show the Hive's Screen without the House sound, SHALL keep the Game_Machine in the current Screen, and SHALL add no Strike. The fallback behaviour (a substitute pattern or note, or a return to the Prologue) is TBD from game design document.
5. WHEN the Hive leaving event occurs, THE App SHALL mark that Hive left, SHALL show it dashed in the SkepRow, SHALL keep that Hive's recorded Strikes in the Session record (Requirement 13), SHALL refuse every tell attempt on it (Requirement 7, criterion 10), and SHALL continue the act with the remaining Hives.
6. WHEN every Hive is either told or left, THE App SHALL show the back door Screen and, once the back door Screen is completed, SHALL show the Act III act card.
7. WHERE a Hive has left, THE Status SHALL include the count of left Hives in its text, in the form shown in Requirement 15, criterion 4 (for example "Hives: 1 told, 1 left, 2 untold").
8. The timing of the Scare, which Hive leaves, the conditions for the leaving, how the Scare or the leaving interacts with an open step, and the content and completion condition of the back door Screen are TBD from game design document.

### Requirement 9: Act III, Ring the bell

**User Story:** As a player, I want the final act to reflect what I did tonight and end on a real choice, so that my ending is mine.

#### Acceptance Criteria

1. WHEN Act III starts, THE App SHALL show the Act III act card with the ActLabel "ACT III" and the title "RING THE BELL".
2. WHEN Gran's notebook Screen is shown, THE App SHALL generate the Notebook_Lines from the Session record: the events that happened in this Session and their real times, including the Real_Local_Time of the clock stop.
3. THE notebook generator SHALL be a pure function that takes the Session record and the template lines from the Story_Script, reads no clock and no storage, and returns the lines in template order.
4. FOR ALL Session records, THE notebook generator SHALL return the same lines for the same input (determinism).
5. IF a Session record has no entry for an event that a template line refers to, THEN THE notebook generator SHALL leave that line out, SHALL return no placeholder text and SHALL NOT throw.
6. IF the Session record is empty, THEN THE notebook generator SHALL return an empty list of lines, and THE App SHALL still allow the Player to continue from Gran's notebook Screen to the dead bell Screen.
7. WHEN the dead bell Screen is shown, THE App SHALL show the dead bell as defined in the Story_Script. The dead bell's behaviour is TBD from game design document.
8. WHEN the last Hive Screen is shown, THE App SHALL present the Final_Choice and SHALL start the Say_Nothing_Countdown of 20,000 ms, measured from the Game_Machine's current-time parameter.
9. WHILE the Say_Nothing_Countdown runs, THE App SHALL show the remaining time in the State_Line or Status as text, updated at least once per 1,000 ms.
10. WHEN the Say_Nothing_Countdown ends with no accepted input, THE Final_Choice_Judge SHALL return the "say nothing" verdict.
11. WHEN the Player gives an accepted input during the Say_Nothing_Countdown, THE App SHALL stop the Say_Nothing_Countdown and SHALL NOT return the "say nothing" verdict for that attempt.
12. THE App SHALL hide both rhythms of the Final_Choice until two Unclear_Tries have occurred.
13. WHEN the second Unclear_Try occurs, THE App SHALL show both rhythms on the PatternStrip.
14. WHEN the Player's input matches one of the two rhythms within the matching tolerance, THE Final_Choice_Judge SHALL return the verdict for that rhythm, whether or not the rhythms are shown on the PatternStrip.
15. WHEN the Player gives an input that matches neither rhythm, THE Final_Choice_Judge SHALL return "unclear", THE App SHALL count one Unclear_Try, and THE App SHALL restart the Say_Nothing_Countdown at 20,000 ms.
16. WHEN the Candle burns out during Act III before a verdict, THE App SHALL follow the Candle rule of Requirement 12 criterion 5.
17. THE mapping from verdicts to Endings (Told, Swarm, Unrung), the two rhythms, and the matching tolerance are TBD from game design document.

### Requirement 10: Endings

**User Story:** As a player, I want each ending to feel final and to point me to what else I could find, so that I want to play again.

#### Acceptance Criteria

1. WHEN the Final_Choice_Judge returns a verdict, THE Game_Machine SHALL move to the Ending Screen for that verdict. The mapping from verdicts to Endings is TBD from game design document (Requirement 9 criterion 17).
2. WHEN an Ending Screen is shown, THE App SHALL show the Ending text from the Story_Script, the Endings_Found, and the four controls Return to the last hive, Begin again, About the customs and Leave. The Ending text is TBD from game design document.
3. WHEN an Ending Screen is shown, THE App SHALL add that Ending to the Endings_Found before showing it, and SHALL list each Ending at most once, so that reaching the same Ending twice in one page load leaves the list unchanged.
4. THE App SHALL show the Ending Screens with parchment-filled buttons.
5. WHEN the Player activates Return to the last hive, THE App SHALL return the Game_Machine to the last Hive Screen, restart the Say_Nothing_Countdown at 20,000 ms, set the Unclear_Try count to 0, hide both rhythms again (Requirement 9 criterion 12), and keep the Endings_Found and the rest of the Session record unchanged.
6. WHEN the Player activates Begin again, THE App SHALL reset the Session state, set the Candle to its full length from the Progression_Data, show the Title Screen, and keep the Endings_Found unchanged.
7. WHEN the Player activates About the customs, THE App SHALL show the About the customs text from the Story_Script, and SHALL offer a control that returns to the same Ending Screen with the Endings_Found unchanged. The text is TBD from game design document.
8. WHEN the Player activates Leave, THE App SHALL follow Requirement 16 criteria 8 and 12.
9. IF the Candle reaches zero before the Game_Machine reaches an Ending Screen, THEN THE Game_Machine SHALL move to the Ending defined in Requirement 12 criterion 5. That Ending is TBD from game design document.
10. WHILE an Ending Screen is shown, THE Candle SHALL not burn out into a second Ending, and THE Game_Machine SHALL keep the shown Ending until the Player activates a control. Whether the Candle and the HUD are shown on Ending Screens is TBD from game design document.
11. THE App SHALL give every control on an Ending Screen a keyboard route and an accessible name, so that a Player using only the space bar and Tab key can activate each of the four controls (Requirement 4 criterion 20).

### Requirement 11: Judges

**User Story:** As a developer, I want the judges to be pure and testable, so that every verdict can be checked without a microphone.

#### Acceptance Criteria

1. WHILE a Game_Machine step is open, THE Listener SHALL collect the gated Onset_Events and the other Kit events of that step into one list, in the order received, together with each event's Timestamp.
2. THE Listener SHALL ignore every event from the source that does not match the Input_Mode, and SHALL collect no events while no step is open. The Listener SHALL return an empty list for a step in which no event was collected.
3. THE Knock_Judge SHALL take the target Pattern, the Listener's Knock Timestamps and the current time, and SHALL return exactly one verdict, "accepted" or "not accepted", using the Kit `match()` function. The match threshold is TBD from game design document.
4. IF the Listener's Knock Timestamps list is empty, THEN THE Knock_Judge SHALL return "not accepted" and SHALL NOT throw.
5. THE Hum_Judge SHALL take the Listener's events and SHALL use the Kit `segment()` function to find hum segments. In Mic_Mode it SHALL use pitch events, and in Tap_Mode it SHALL use tap events. It SHALL return exactly one verdict, "accepted" or "not accepted", based on the duration of the segments in milliseconds and not on pitch accuracy. The hum duration bounds are TBD from game design document.
6. IF `segment()` finds no hum segment, THEN THE Hum_Judge SHALL return "not accepted" and SHALL NOT throw.
7. THE Silence_Judge SHALL take the Listener's events and the current time, and SHALL return one verdict: "success", "failure" or "pending". It SHALL return "failure" WHEN an accepted input occurred before the required silence time ended. It SHALL return "success" WHEN the required silence time has ended and no accepted input occurred. It SHALL return "pending" WHEN no accepted input has occurred and the required silence time has not ended. The silence time and the instant from which it is measured are TBD from game design document.
8. THE Final_Choice_Judge SHALL take the Listener's events and the current time, and SHALL return exactly one verdict: "first rhythm", "second rhythm", "unclear" or "say nothing".
9. IF an input at the last Hive matches neither rhythm, THEN THE Final_Choice_Judge SHALL return "unclear", and THE App SHALL count one Unclear_Try.
10. THE Judges SHALL take the current time, in milliseconds on the Audio_Clock, as a parameter, SHALL NOT read `Date.now`, `performance.now` or `AudioContext.currentTime`, and SHALL NOT change the events they are given.
11. FOR ALL inputs, THE Judges SHALL return an equal verdict each time they are called with equal events, target data and current time (determinism).
12. WHEN the Replay_Source replays a Recording through a Judge, THE Judge SHALL return the same verdict as the live run that produced the Recording.
13. The match threshold, the hum duration bounds, the silence time, the rhythm tolerances, and the result when an input matches both rhythms are TBD from game design document. The Judges SHALL read these values from the Progression_Data and SHALL contain no literal threshold.

### Requirement 12: Candle timer

**User Story:** As a player, I want the only timer to be a burning candle, so that the pressure is felt and not read.

#### Acceptance Criteria

1. THE CandleTimer SHALL show a framed candle on the left edge of every Gameplay_Screen. The wax height SHALL equal the full wax height multiplied by the Candle's remaining time divided by 1,320,000 ms, within ±1 Stage pixel. The wax height SHALL be redrawn at least once every 1,000 ms while the Candle burns.
2. THE App SHALL show no numeric countdown for the Candle on the CandleTimer. THE App SHALL use the Status text ("Candle: N minutes", for example "Candle: 15 minutes") only as a text equivalent for assistive technology and in the top right Status.
3. THE Candle length SHALL be 22 minutes (1,320,000 ms) and SHALL live in the Progression_Data.
4. WHILE the Game_Machine is on a Gameplay_Screen and not paused, THE Candle SHALL burn at real time. One millisecond of elapsed play time on the Audio_Clock SHALL reduce the Candle's remaining time by one millisecond. Whether the Candle keeps burning on an Ending Screen is TBD from game design document.
5. WHEN the Candle's remaining time reaches 0 ms before an Ending has been reached, THE Game_Machine SHALL move to the Ending defined for that case. The Ending for a burnt-out Candle is TBD from game design document.
6. WHILE the Game_Machine is on Pause, Settings or a system Screen, THE Candle SHALL stop burning. WHEN the Game_Machine returns to a Gameplay_Screen, THE Candle's remaining time SHALL equal its value at the moment burning stopped.
7. THE Candle's remaining time SHALL be a pure function of the elapsed play time that the Game_Machine receives as a parameter. THE Candle's remaining time SHALL be non-increasing in elapsed play time. THE Candle's remaining time SHALL stay within 0 ms to 1,320,000 ms, so that an elapsed play time below 0 ms gives 1,320,000 ms and one above 1,320,000 ms gives 0 ms.
8. WHEN the Candle's remaining time, rounded up to whole minutes, changes, THE Status SHALL show the new number N in the text "Candle: N minutes" within 1,000 ms. At 1,320,000 ms remaining N SHALL be 22, and at 1 ms remaining N SHALL be 1.
9. IF the elapsed play time that the Game_Machine receives is not a finite number, THEN THE Candle SHALL keep its previous remaining time and THE Game_Machine SHALL stay on the current Screen.

### Requirement 13: Session record

**User Story:** As a developer, I want one record of what happened tonight, so that the notebook and the endings use real events.

#### Acceptance Criteria

1. THE Game_Machine SHALL keep one Session record per Session that holds these entries: the Real_Local_Time of the clock stop, the Player's answer to "Was it you?", each Hive marked told, the Hive marked left, the Strike count for each Hive, and, for each of these entries, the time on the Audio_Clock in milliseconds at which it happened.
2. WHEN an event listed in criterion 1 occurs, THE Game_Machine SHALL write its entry to the Session record once, using the current time passed as a parameter, and SHALL NOT read any clock to obtain that time.
3. IF an event listed in criterion 1 has not occurred, THEN THE Session record SHALL hold no entry for it, and SHALL hold no placeholder or default value in its place.
4. WHEN a Strike is added to a Hive (Requirement 7 criterion 7), THE Game_Machine SHALL update that Hive's Strike count in the Session record, SHALL keep the count at or above 0, and SHALL leave the Strike counts of the other Hives unchanged.
5. THE Session record SHALL exist in memory only, and THE App SHALL write it to no storage (Requirement 18).
6. WHEN the Player activates Begin again, THE Game_Machine SHALL clear every entry of the Session record, so that the record is equal to the record of a new Session.
7. WHEN the Player activates Begin this act again (Requirement 16 criterion 5), THE Game_Machine SHALL restore the Session record to its state at the start of the current Act.
8. FOR ALL valid Session records, serialising to JSON and parsing the result SHALL return a record equal to the original (round trip), including records with missing entries (criterion 3) and records with a Strike count of 0.
9. IF the Game_Machine receives a JSON text that does not parse to a valid Session record, THEN THE Game_Machine SHALL reject it, SHALL keep the current Session record unchanged, and SHALL signal the rejection to the caller.
10. THE complete list of recorded events, the Hive identifiers and Real_Local_Time formats used in the serialised record, and the entries Requirement 10 and the Endings use, are TBD from game design document.

### Requirement 14: Visual design and layout

**User Story:** As a player, I want a dark, candlelit, engraved storybook look, so that the world feels like English folk horror.

#### Acceptance Criteria

1. THE Stage SHALL lay out at 1440 by 810 pixels, SHALL scale as a whole by one uniform factor so that it fits inside the window without cropping, SHALL keep the 16:9 ratio, SHALL be centred, and SHALL fill the remaining window area with #0A0806.
2. WHEN the window is resized, THE App SHALL recompute the Stage scale and SHALL keep the current Screen and all Game_Machine state unchanged.
3. THE App SHALL show each Screen over a Scene_Art background from `public/art/*.jpg` that has a 16:9 ratio and no text in the image, with all text as live UI text.
4. IF the Scene_Art for a Screen fails to load, THEN THE App SHALL show that Screen over a solid #1E1812 fill, SHALL keep every control and every Caption visible and operable, and SHALL show no error styling.
5. THE App SHALL use these colours only: cream #EDE3CC for text, muted #BFB091 for secondary text, gold #C98A3A, gold rules and borders #A8865A, ink #1E1812 on parchment #E3D5B5, letterbox #0A0806. Semi-transparent black or #1E1812 overlays on Scene_Art and on Panels are allowed, and no other hue is.
6. THE App SHALL use gold #C98A3A only for the flame, the Player's dots, told Hives, the current Hive's glow and progress fills.
7. THE App SHALL set titles, labels and Verbs in IM Fell English SC, body text, prompts and buttons in EB Garamond, and captions, state lines and the notebook in IM Fell English italic.
8. IF a font file is not available, THEN THE App SHALL show the affected text in a system serif font in the same weight and style, and SHALL keep the text readable and unclipped (see Requirement 18 criterion 5).
9. THE App SHALL show no faces, no skulls and no occult symbols in any Scene_Art or UI element.
10. THE App SHALL show the MicMeter as level bars only and SHALL show no waveform anywhere in the App.
11. THE list of Scene_Art pictures and which Screen uses which is TBD from game design document.

### Requirement 15: HUD and Footer components

**User Story:** As a player, I want clear on-screen feedback for every sound and input, so that I always know what the house did and what the game heard.

#### Acceptance Criteria

1. THE App SHALL provide these React components in `src/ui/`: Stage, ActLabel, SkepRow, Tally, Status, CandleTimer, HouseRing, PatternStrip, OrnateBar, CaptionBar, VerbRule, StateLine, Button, Panel, MicMeter.
2. WHILE a Gameplay_Screen is shown, THE HUD SHALL show: the ActLabel at the top left (for example "ACT II" over "TELL THE BEES"), the SkepRow with four skep hive icons at the top centre, the Tally of three marks under the current Hive, the Status and the Pause and Leave controls at the top right, and the CandleTimer on the left edge. Which Gameplay_Screens omit an HUD element (for example the Ending Screens) is TBD from game design document.
3. WHILE a Gameplay_Screen is shown, THE SkepRow SHALL show each of the four Hives in its Game_Machine state (untold, told, current or left), and THE Tally SHALL show 3 marks, with one mark filled for each Strike on the current Hive.
4. WHILE a Gameplay_Screen is shown, THE Status SHALL show text built from the Game_Machine state, such as "Hives: 1 told, 1 left, 2 untold" or "Candle: 15 minutes", and the counts SHALL sum to 4 Hives.
5. WHEN the Game_Machine state changes a Hive state, a Strike count or the Candle's remaining whole minutes, THE Status, SkepRow and Tally SHALL show the new values on the next render of that Game_Machine update.
6. WHEN a House sound plays, THE HouseRing SHALL show it as a hollow glowing ring at its pan position, and WHEN a Player input is detected, THE App SHALL show it as a filled gold dot.
7. THE PatternStrip SHALL be a parchment strip that compares patterns with "It" rings and "You" dots, placing each one at a horizontal position proportional to its real Timestamp offset within the pattern, and SHALL NOT space them evenly.
8. THE OrnateBar SHALL be a framed progress bar that shows silence time and hum time, filled in proportion to the elapsed time over the required time for the current step. The required times are TBD from game design document.
9. WHILE a Gated_Sound is playing, THE OrnateBar SHALL show as dashed and THE StateLine SHALL read "The house is speaking."
10. WHERE the Player may replay the House pattern, THE App SHALL show a "Hear it again" button.
11. WHEN a House sound plays or a Player input is detected on a Gameplay_Screen, THE CaptionBar SHALL show a bracketed italic Caption for it, including its direction.
12. WHILE Tap_Mode is the Input_Mode, THE CaptionBar SHALL show Captions for Player inputs without a direction, because Tap_Mode has no direction.
13. THE CaptionBar SHALL be always on, with a minimum font size of 20 pixels, and SHALL not be switchable off in Settings.
14. WHILE a Gameplay_Screen is shown, THE VerbRule SHALL show a gold rule with "KNOCK · HUM · KEEP STILL" in the middle and the current Verb underlined, and WHEN no Verb is current, THE VerbRule SHALL underline none of the three.
15. WHILE a Gameplay_Screen is shown, THE StateLine SHALL show the current state ("Listening", "Accepted" or "The house is speaking.") under the VerbRule, and SHALL show exactly one state at a time.
16. THE Button SHALL be a real `button` element with a dark fill and a gold double rule, or a parchment fill on Ending Screens.
17. THE App SHALL give every Button a hit area of at least 44 by 44 pixels and a visible focus indicator.
18. THE App SHALL give every control an accessible name and every Panel a landmark or heading for assistive technology.
19. THE exact wording of every Caption, State_Line value and Status variant not listed above is TBD from game design document and lives in the Story_Script.

### Requirement 16: Pause, Settings and Leave

**User Story:** As a player, I want to pause, change settings and leave at any time, and to be sure the microphone is off when I leave.

#### Acceptance Criteria

1. WHEN the Player activates Pause on a Gameplay_Screen, THE App SHALL show the Pause Screen with the controls Resume, Begin this act again, Settings and Leave.
2. WHEN the Player presses Esc on a Gameplay_Screen, THE App SHALL show the Pause Screen or start Leave, as assigned by the key binding. The binding of Esc to Pause versus Leave is TBD from game design document.
3. WHEN the Player activates Resume, THE App SHALL return to the Gameplay_Screen that was current at pause, with the Candle remaining time, the Strike count, the Hive states, the step state and the events collected in the current step equal to their values at pause.
4. WHILE the Game_Machine is on Pause or Settings, THE Candle SHALL stay at the remaining time it had when Pause was entered.
5. WHEN the Player activates Begin this act again, THE App SHALL reset the Game_Machine to the act card of the current Act, SHALL restore the Session record to its state at the start of that Act, and SHALL reset the Candle to the value it had at the start of that Act. The Candle value at the start of each Act is TBD from game design document.
6. THE Settings Screen SHALL offer these five controls: input mode (Mic_Mode or Tap_Mode), recalibrate, jump scares (on or off), master volume and reduced motion.
7. WHEN the Player leaves the Settings Screen, THE App SHALL return to the Pause Screen.
8. WHEN the Player activates Leave, THE App SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms, and SHALL then show the Left_Screen.
9. WHEN the Player presses Esc and the key binding assigns Esc to Leave, THE App SHALL stop the Capture_Pipeline, the Tap_Source and the Synth within 100 ms, and SHALL then show the Left_Screen.
10. IF stopping the Capture_Pipeline, the Tap_Source or the Synth returns a Kit_Error, THEN THE App SHALL still show the Left_Screen, SHALL still attempt to stop the remaining sources, and SHALL show the error code on the Left_Screen.
11. THE Left_Screen SHALL show the text "You've left the house. The microphone is off."
12. WHEN the Left_Screen is shown, THE App SHALL hold no open microphone stream, no running Tap_Source and no sounding Synth voice.
13. WHILE the Game_Machine is on Pause or Settings, THE App SHALL play no House sound and SHALL collect no input.
14. WHEN the master volume changes, THE App SHALL apply the new value to every sound that starts after the change and to every sound already sounding.
15. THE master volume control SHALL accept values from 0 to 100 percent. The default value and the step size are TBD from game design document.
16. THE Left_Screen SHALL offer a control that shows the Title Screen. WHEN the Player activates it, THE App SHALL clear the Session record and the in-memory Player_Note and Player_Name_Pattern.

### Requirement 17: Reduced motion and accessibility

**User Story:** As a player who is sensitive to motion, I want the game to respect my settings, so that I can play it safely.

#### Acceptance Criteria

1. WHERE Reduced_Motion is set by the system or by the Settings Screen, THE App SHALL replace every flicker, shake, pulse and glow animation with a static change, meaning a single change of state with no interpolation and no repetition.
2. WHERE Reduced_Motion is set, THE App SHALL show no visual change that repeats faster than 3 times per second.
3. THE App SHALL show every House sound, Gated_Sound and detected Player input as a Caption in the CaptionBar, so that no information is carried by sound alone.
4. THE App SHALL give text a contrast ratio of at least 4.5 to 1 against its background, including cream #EDE3CC and muted #BFB091 text on every Scene_Art background and on every Panel.
5. THE App SHALL draw the Candle's wax height as a visual item and SHALL show the same remaining time as text in the Status.
6. WHEN the Player changes the reduced motion setting on the Settings Screen, or the system Reduced_Motion setting changes during a Session, THE App SHALL apply the new value to every animation that starts after the change.
7. WHEN a Session starts, THE App SHALL take the initial reduced motion value from the system Reduced_Motion setting. The App SHALL keep the value for the current page load only and SHALL write it to no storage (Requirement 18).

### Requirement 18: Offline and storage

**User Story:** As a player, I want the game to make no network requests and write nothing to my device, so that I can trust it.

#### Acceptance Criteria

1. WHEN the page and its bundled assets (scripts, styles, fonts and Scene_Art) have finished loading, THE App SHALL make zero further network requests of any kind (fetch, XMLHttpRequest, WebSocket, beacon, or resource loads) for the rest of the Session, including while the device is offline.
2. THE App SHALL serve the fonts IM Fell English SC, IM Fell English and EB Garamond from its own bundled files via `@fontsource` packages and SHALL load no font from a network host.
3. THE App SHALL write nothing to `localStorage`, `sessionStorage`, `IndexedDB`, cookies or the Cache API. The App SHALL hold Endings_Found, Notebook_Lines, Scare_Choice, the Input_Mode and Session progress in memory only, so that a page reload starts with all of them empty. Whether Endings_Found persists across page loads is TBD from game design document.
4. THE App SHALL send no audio and no microphone data off the device, and SHALL keep no audio samples and no Recording after the Capture_Pipeline has processed them. All audio processing SHALL happen on the device.
5. IF a font file fails to load, THEN THE App SHALL render the affected text in the system serif fallback, SHALL make no retry request, and SHALL remain playable with no change to Screen order or Game_Machine state.
6. The `@fontsource` packages are new dependencies. THE implementation SHALL NOT add them to any `package.json` until the user approves them (workspace rule: do not add a dependency without asking). WHILE the user has not approved the `@fontsource` packages, THE App SHALL render all text in system serif fonts.

### Requirement 19: Verification

**User Story:** As a developer, I want the judges and the machine covered by tests, so that the game works the same on every run.

#### Acceptance Criteria

1. THE tests SHALL live in `tests/` at the repository root, SHALL run with Vitest, and SHALL import packages by name (for example `@earworm/core`) and never through relative paths into `packages/`.
2. THE tests SHALL take time only from a fake clock passed as a parameter, SHALL take input only from the Replay_Source, and SHALL take random values only from a seeded random source. No test SHALL call `Date.now`, `performance.now` or read `AudioContext.currentTime`. Two runs of the same test with the same seed SHALL give identical results.
3. THE property tests SHALL use fast-check with at least 100 runs in local runs and at least 200 runs in CI runs.
4. THE tests SHALL cover each Game_Machine path from the Title_Screen to each of the three Endings (Told, Swarm, Unrung) in Tap_Mode. THE tests SHALL cover each of the four Judges (Knock_Judge, Hum_Judge, Silence_Judge, Final_Choice_Judge) with at least one example test that returns an accepting verdict and at least one that returns a rejecting verdict. The threshold values those tests use are TBD from game design document.
5. THE property tests SHALL cover:
   1. the Session record round trip (Requirement 13 criterion 8);
   2. the notebook generator determinism and omission rule (Requirement 9 criteria 4 and 5);
   3. the Judges' determinism (Requirement 11 criteria 10 and 11);
   4. the Candle's remaining time being non-increasing in elapsed time (Requirement 12 criterion 7).
6. THE full list of property tests, fixtures and recorded fixtures is TBD from game design document.
7. WHEN a Judge or a detector is changed, THE tests SHALL run every recorded fixture in `fixtures/recorded` against the changed code.
8. IF any recorded fixture fails, THEN THE test run SHALL fail with a non-zero exit code and SHALL report the name of each failing fixture.
9. WHEN the Manual_Device_Check is performed, THE check SHALL be run once on a real device with a real microphone in Mic_Mode and SHALL record a pass or fail result for each of three cases: a Knock is accepted, a Hum is accepted, and Keep_Still is accepted. No automated test replaces it. (Manual_Device_Check: the manual test described in this criterion.)

## Open Items

Each item below needs a value or text from the game design document. This requirements document MUST be reconciled with the game design document once the Player supplies it.

1. Step 6 EARS requirements: not available. None were invented.
2. Numeric thresholds: Hum_Hold_Minimum, match threshold, hum duration bounds, required silence time, retry counts, Strike effects, matching tolerance of the Final_Choice_Judge, minimum and maximum note and name lengths.
3. Script text: every line in the Story_Script, including the Content note, intro lines, Captions, notes and Ending texts.
4. Knock patterns: Gran's knock, each Hive's pattern, the two Final_Choice rhythms.
5. Act II structure: Hive order, which Hive leaves and when, the Scare timing, the back door content.
6. Act III: the dead bell behaviour and the verdict-to-Ending mapping.
7. Candle rule: the Ending for a burnt-out Candle.
8. Noisy room prompt: the trigger and the text.
9. Esc binding: Pause versus Leave.
10. Endings_Found: whether it persists (it cannot persist across page loads while the App writes nothing to storage).
11. Scene_Art list and per-Screen assignment.
12. Gain limits and the list of scare sounds.
13. The property test list, fixtures and pacing targets.
14. Dependency approval: the three `@fontsource` packages.
15. Additional dependencies beyond React and the Kit (Requirement 1 criterion 9).
16. Settings return target (Requirement 2 criterion 13), Candle value at the start of each Act (Requirement 16 criterion 5), master volume default and step (Requirement 16 criterion 15), fallback when Player_Note or Player_Name_Pattern is absent (Requirement 8 criterion 4), whether the Candle and HUD show on Ending Screens (Requirement 10 criterion 10).
