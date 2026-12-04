# DON'T YOU GO: UI spec

Source of truth for every screen's look. Game logic, thresholds and story lines come from `docs/dont-you-go-gdd.md` (the design doc); this file says how each screen looks and where things sit. Where they disagree on wording, the design doc's §5.5 lines win.

## 1. Stage

- Fixed stage **1440 × 810** (16:9), scaled to fit the window with `transform: scale()`; letterbox in `#0A0806`.
- Every screen = one background image (art only, no text) + live UI on top. Never bake words into art.
- Art files live in `apps/dont-you-go/public/art/`: `title.jpg, name.jpg, hum.jpg, kitchen.jpg, garden.jpg, climax.jpg, told.jpg, hall.jpg, bedroom.jpg, backdoor.jpg, notebook.jpg, bell.jpg, swarm.jpg`. Use `object-fit: cover`.

## 2. Tokens

| Token     | Value                                                                      | Use                                                                                            |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `--bg`    | `#0A0806`                                                                  | Letterbox, empty screens                                                                       |
| `--cream` | `#EDE3CC`                                                                  | All main text                                                                                  |
| `--muted` | `#BFB091`                                                                  | Secondary text, labels, unselected verbs                                                       |
| `--gold`  | `#C98A3A`                                                                  | **Only**: flame, your knock dots, told skeps, strike slashes, progress fills. Never body text. |
| `--line`  | `#A8865A`                                                                  | Rules, button borders, frames                                                                  |
| `--ink`   | `#1E1812`                                                                  | Text on parchment and on light (dawn) art                                                      |
| `--parch` | `#E3D5B5`                                                                  | Rhythm strip, note card, notebook, ending buttons                                              |
| `--panel` | `rgba(12,9,6,0.9)`                                                         | Modal panels                                                                                   |
| `--scrim` | gradient to `rgba(10,8,6,0.92)` over the bottom 300 px of gameplay screens | Keeps captions readable                                                                        |

Fonts (Google Fonts): `IM Fell English SC` (titles, labels, buttons in small caps), `EB Garamond` (body, narration, buttons), `IM Fell English` italic (captions, state line, notebook, note card). Fallback `Georgia, serif`.

Type scale: title 96; act card title 72; ending title 100–110; narration/prompt 32–34; panel heading 30–34 (SC); body 20; captions 22 italic (never below 20); labels 15–19 SC with 0.08–0.2em tracking.

## 3. Components

| Component              | Spec                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Button (dark)**      | min-height 54, padding 10/38, bg `rgba(14,11,8,0.84)`, 1px `--line` border plus an inner 1px rule 3px inside (double-rule look), EB Garamond 22 `--cream`. Focus: 2px cream outline, 4px offset.                                                                                                                                                                                   |
| **Button (parchment)** | Same shape, bg `--parch`, text `--ink`, border `#6E5A3E`. Used on ending screens.                                                                                                                                                                                                                                                                                                  |
| **Small button**       | Same frame, SC 19, optional speaker icon. "Hear it again · N left".                                                                                                                                                                                                                                                                                                                |
| **Panel**              | `--panel`, 1px `--line` border with inner rule; padding 38/46; width 560–720; centred.                                                                                                                                                                                                                                                                                             |
| **Divider**            | Line – gold bee icon – line. Under titles.                                                                                                                                                                                                                                                                                                                                         |
| **CandleTimer**        | Left edge: framed panel x 18, y 36, 74 × 640 with double gold rule. Inside: wax column 26 wide whose height = 470 × minutesLeft / 22; gold flame on top (glow). Label below: "{n} min" in SC. `role="img"`, `aria-label="Candle: {n} minutes left"`.                                                                                                                               |
| **ActLabel**           | Top-left x 124, y 22: "ACT II" / rule / "TELL THE BEES" in SC 19.                                                                                                                                                                                                                                                                                                                  |
| **HiveRow**            | Top centre, y 16: one skep icon (48 × 48 line drawing) per hive, 28 px gap. States: untold = cream outline; told = gold fill; current = cream outline + gold glow; left = dashed muted at 50%; not yet (Act I) = cream 55%. Under the current hive only: **Tally** = 3 vertical marks, each used strike gets a gold diagonal slash. Each item has `aria-label="Hive 2: told"` etc. |
| **StatusLine**         | Top-right x right 40, y 70, two lines EB Garamond 19: "Hives: 1 told, 1 left, 2 untold" / "Candle: 15 minutes". `role="status"`.                                                                                                                                                                                                                                                   |
| **TopNav**             | Top-right y 14: "Pause" "Leave" in SC 17 muted, 44 px targets. Always present; Esc = Leave.                                                                                                                                                                                                                                                                                        |
| **Ring (house sound)** | Hollow ring 36 px, 2 px cream, faint outer ring 68 px, soft gold glow; placed at the sound's pan position (on the clock / hive in the art). House sounds are rings, never dots.                                                                                                                                                                                                    |
| **Prompt**             | Centred, 1000 wide at x 220, y ≈ 520–560, EB Garamond 32–34 cream with dark text-shadow. A smaller italic muted line may sit above it.                                                                                                                                                                                                                                             |
| **OrnateBar**          | 560 × 16, centred, y ≈ 600; 1px gold frame, diamond end caps; fill is parchment gradient. Gated (house speaking) = dashed muted fill. Label row under it: left "{label}" SC 15, right "{done} of {total} s". `role="progressbar"`.                                                                                                                                                 |
| **RhythmStrip**        | Parchment strip 420–484 × 82 at y ≈ 570. Two rows: "It" = ink hollow rings (its pattern), "You" = filled brown dots (your knocks); dotted ring = missing knock. Spacing = real timing (scaled), never even.                                                                                                                                                                        |
| **CaptionBar**         | Centred at y 670, IM Fell italic 22 cream on `rgba(10,8,6,0.72)` pill. Text in square brackets from GDD §5.6 captions table. Always on.                                                                                                                                                                                                                                            |
| **VerbRule**           | y 716, x 340–1100: gold line – "Knock · Hum · Keep still" (SC 18, current verb cream with gold underline, others muted) – gold line.                                                                                                                                                                                                                                               |
| **StateLine**          | y 746, centred IM Fell italic 21: "Listening" / "Accepted" / "The house is speaking." (muted when gated) / "Listening for silence". `role="status"`.                                                                                                                                                                                                                               |
| **HumRing**            | 320 px circle; track cream 18%; progress arc gold 12 px with glow; seconds in the centre. Prologue only.                                                                                                                                                                                                                                                                           |
| **MicMeter**           | Top-right: mic icon + 12 bars (lit = gold) + "MIC INPUT". Level only; never a waveform. Mic screens and prologue.                                                                                                                                                                                                                                                                  |
| **ActCard**            | Art dimmed 60%; centred "ACT II" (SC 22 muted), title SC 72, divider, one line EB Garamond 24.                                                                                                                                                                                                                                                                                     |

Layout rule for gameplay screens, top to bottom: ActLabel + HiveRow + StatusLine + TopNav (0–110) · art focal area · Prompt (~520–560) · bar or strip (~580–660) · CaptionBar (670) · VerbRule (716) · StateLine (746). CandleTimer on the left throughout.

## 4. Screens

Bg = background art. Copy in quotes is exact; "GDD L{n}" = line n in GDD §5.5.

### Before you play

1. **Title**: Bg title. Title "Don't You Go" (SC 96) at y 110, divider, "Tell the bees before first light" (IM Fell 26). At y 620: [Begin] [Settings]; "A short horror game about an old custom. About 15 minutes."; headphone icon + "Best with headphones". Leave top-right.
2. **Content note**: Bg hum dim 50%. Panel: "Before you play" + GDD §5.10 content note verbatim. [Play with jump scares] [Play without]; no default focus. "Neither is chosen for you".
3. **Mic explainer**: Bg name dim. Panel: "The house listens" + GDD §5.8 step 2 text. [Use microphone] [Play with taps] (equal weight).
4. **Tap path**: Bg name dim. Panel: "No microphone? That's fine." + GDD §5.8 step 3. Key list: Knock = tap Space or the screen; Hum = hold it down; Keep still = hands off. [Continue]. No error styling.
5. **Mic check**: Bg name dim, MicMeter. Panel "Mic check" with 3 steps (tick when done): §5.8 steps 4–5 text, [Play the chime again], "Knock once." → gold dot "Heard." [Continue] [Play with taps]. Wrap `@earworm/ui` MicCheck; restyle only.
6. **Noisy room**: Panel "Your room is noisy." "Taps may be easier here." level bar with dashed limit line. [Switch to taps] [Keep listening].

### Prologue

7. **Intro**: Bg hum dim. GDD L1–L3 muted, L4 large cream, divider.
8. **Hum your note**: Bg hum. "Hum your note" (SC 48), HumRing, prompt L7 success line, under it "Hum any note for two seconds. Or hold Space." Caption "[you hum]". Verb Hum.
9. **Knock your name**: Bg name. "The house has your name." 3–6 glowing gold dots spaced by the real rhythm; L8 hint; L10 italic. Caption "[you knock: {n}]". Verb Knock.

### Act I: Stop the clocks

10. **Act card**: Bg kitchen. GDD L11–L12.
11. **Kitchen clock**: Bg kitchen. Ring on the wall clock (left). Prompt "Keep still. Let the pendulum run down." OrnateBar "Practice · no strikes yet" 8 s. Caption "[a clock ticks, left]". Verb Keep still. HiveRow in "not yet" state.
12. **Clock stopped**: "Stopped at {HH:MM}." + "The real time where you are." Caption "[ticking stops]".
13. **Was it you?**: Bg bedroom. Panel GDD L16 with [It was me] [It wasn't me] + "Neither costs anything." Bar gated "Paused". Caption "[a sound in your room]".
14. **Hall clock**: Bg hall. Ring on the clock. L18 italic, "The clock waits." RhythmStrip (her knock vs yours, missing dot), [Hear it again]. Caption "[the hall clock chimes: long, short, short, long]". State "Close · free replay, not a strike".
15. **Note card**: Bg hall dim. Parchment card rotated −1.4°: GDD L21. L19 italic below. [Continue].

### Act II: Tell the bees

16. **Act card**: Bg garden. L22–L23, tap variant in italic.
17. **Wake**: Bg garden. Ring on the skep. "Wake it." RhythmStrip (its 3 knocks, your 2 so far), [Hear it again · 2 left]. Caption "[the hive knocks back: ● ● ●]". Verb Knock. State Listening.
18. **Tell**: "Tell it." OrnateBar "Hum" 2 s. Caption "[the hive goes quiet, listening]". Verb Hum.
19. **Keep still**: Ring on skep. "Keep still. They're answering." Bar gated "Paused while it hums". Caption "[the hive hums, low]". State "The house is speaking." (muted). Timer pauses while gated.
20. **Three knocks** (scare 1): Bg garden dim. Rings left, right, left. Caption "[three knocks, inside the house]". No prompt.
21. **Hive 3**: L29 italic + "That's your name. Don't answer it." Bar "Keep still" 6 s. Caption "[the hive knocks your name]". Tally shows 1 strike.
22. **Hive 4**: L32. Bar "Hum · no replays on this hive" 4 s. Extra ring for the closer creak. Caption "[the hive hums your note]".
23. **Hive leaves**: L33. Current skep dashed, 3 slashes. Caption "[the hum thins, then stops]".
24. **Back door**: Bg backdoor. L34. [Continue].

### Act III: Ring the bell

25. **Act card**: Bg notebook. L35–L36.
26. **Notebook**: Bg notebook dim. Full-width parchment spread (90, 40, 1260 × 650). Left: heading "Knocks I could not explain"; rows = time · line · dots (real rhythm) from GDD L37, only lines that happened. Circle the hum line in red ink (`#9B2B1E`). Right: final L37 line, "— M.", then L38–L40. [Continue] bottom-right.
27. **Dead bell**: Bg bell. Ring on the bell. "The bell is ringing your name." Bar gated "Keep still · this can't fail" 8 s. Caption "[the dead bell tolls your name]".
28. **Last hive**: Bg climax. "Who?" + L42 + L45. Countdown ring 210 px centred under the skep ("{n} seconds"). Only after 2 unclear tries: left "Your name" with gold dots in real rhythm, right "Her knock" ▬ ● ● ▬. Verb Knock.

### Endings (each includes the after-ending controls)

29. **Told**: Bg told (dawn). Ink text top: "Ending 1 of 3", "Told" (SC 110), divider, quote line, "The bees stay." Below (cream with shadow): "Endings found: …", [Return to the last hive] [Begin again] (parchment), About the customs · Leave links, "The house has forgotten you. Nothing you did tonight was kept."
30. **Swarm**: Bg swarm. Ink title top; lower block: "You told them she was dead. Bees believe what they're told.", log line, controls.
31. **Unrung**: Bg kitchen dim. Centre block: "Unrung", lines, log line, controls. Ring on the clock + caption "[the kitchen clock starts ticking]".
32. **About the customs**: Panel with GDD "About the customs" text. [Back].

### System

33. **Pause**: Panel "Paused", "The candle is held. The microphone isn't listening." [Resume] [Begin this act again] [Settings] [Leave].
34. **Settings**: Input (Microphone / Taps), [Recalibrate], Jump scares On/Off, Master volume slider, Reduced motion (System/On/Off), Captions "Always on, 20px or larger, with direction."
35. **Left**: Black. Panel "You've left the house." "The microphone is off. All sound has stopped." [Back to the title].

## 5. Accessibility rules

- Every control is a real `<button>`/`<input>`; 44 px minimum targets; visible focus.
- Every sound shows a caption and a ring/dot pulse; reduced motion turns pulses into an opacity step and freezes the flame.
- Text contrast AA or better; captions never below 20 px.
