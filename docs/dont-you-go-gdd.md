# DON'T YOU GO — a psychological horror game for Earworm

Kiroween 2026, Skeleton Crew. This replaces the game app. The other app is Foley Booth. Everything here is new: no story, structure, title or mechanics carry over from earlier work.

Labels: **[FACT]** is backed by the cited source. **[INFERENCE]** is our reasoning from the sources. **[UNVERIFIED]** means the claim is widely repeated but weakly sourced.

---

## 0. What the repo actually provides (read before anything else)

I read `ruona-okungbowa/earworm` on `main`. Your brief is wrong about five things, and three of them change the design.

| Brief says                               | Repo says                                                                                                                                                                                                                          | Consequence                                                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/kit`                           | The kit is `packages/core`, `packages/browser` and `packages/ui`                                                                                                                                                                   | "No changes under packages/kit" means no changes to any of those three.                                                                                                                                                                                                                               |
| `hear()` collects a reply                | **There is no `hear()` export.**                                                                                                                                                                                                   | The game writes its own `listen()` in app code: open a window, collect gated onsets, close after 2 s of quiet. That isn't a kit change. Stop claiming `hear()` in the README, or add it today (see the end of this section).                                                                          |
| Capture provides level and spectral flux | **No spectral flux.** The onset detector fires when the frame level rises more than `threshold` dB (default 10) above both the noise floor and the attack-window minimum. `createSpectrumDetector` and `createBandDetector` exist. | Describe onset as "level-rise onset". Sharp knocks work. Soft brushes and slow swells don't, which suits the design.                                                                                                                                                                                  |
| The synth gates the mic                  | True. `synth.schedule()` opens a gate window from `[start, end]` plus a 150 ms tail, and `ScheduleOptions.ungated` skips it.                                                                                                       | **The mic is deaf while any gated sound plays.** A long drone or hive hum played through the synth would blind the game, so every sound that overlaps a listening window must be short, with gaps between. The ambient bed plays `ungated` and has no transients and no pitch above 80 Hz (see §5.6). |
| Tap mode gives the same events           | `createTapSource` emits `onset` on Space or pointer down and `release` on up. It handles **Space only**, and `segment({kind:"tap"})` turns press and release pairs into Marks with durations.                                      | Tap equivalents: knock = tap, hum = **hold**, silence = **hands off**. Tap mode can't produce a pitch, so no mechanic may depend on _which_ note you sing.                                                                                                                                            |

Other facts that matter:

- Pitch is YIN over 2048 samples, 80–2000 Hz, confidence threshold 0.8, with a "harmonics report the fundamental" test. That's the octave rejection.
- `segment()` takes `pitch` (with `gatedSpans`), `sound` (`sound-start`/`sound-end`) or `tap` input. Its defaults are steadiness 50 cents, maxGap 25 ms and minDuration 30 ms.
- `match(target, reply)` ignores start time and overall tempo, and returns `score`, `missed`, `extra`, `largestError` and `tempoRatio`. Because it ignores the offset, **output latency doesn't affect knock-pattern judging**. That's the main reliability win of this design.
- `quantise()` is absolute-time, so latency does affect it. It's in SHOULD, not MUST.
- `createCalibrationStore()` is **in-memory only**, which backs the "nothing stored" promise.
- `MicCheck` (`@earworm/ui`) takes `capture`, `tap`, `calibrator`, `store` and `onSourceChange`. Its copy is the kit's own. Keep it, because showing the kit is the point of Skeleton Crew.
- Synth sounds connect straight to `ctx.destination`, so they bypass any app master bus. Volume limits have to be applied per call through `gain` and inside custom voices (§10).
- There's no `skeleton-v1` tag yet. The public repo has no `.kiro/hooks` folder and no `/new-app` template (it presumably lives in your local Kiro).

**Kit-change verdict: none needed.** Everything below runs in app code on today's API. If you want `hear()` to exist because both apps would use it, it's a 45-minute change in `@earworm/browser` with one test, and it must land before you tag `skeleton-v1` today. My recommendation is to **not** do it. Tag `skeleton-v1` today as it stands, put `listen()` in the game, and correct the README claim.

---

## STEP 1 — Psychological horror research

| #   | Work (verified)                                     | Dread techniques in a short runtime                                                                                                                                                                                                                                                                                                                                                | What makes the objective feel real                                                                                                                                             |
| --- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **P.T.** (Kojima Productions, 2014)                 | [FACT] An L-shaped hallway that loops, and puzzles that "function more like ambiguous triggers" ([Press Start](https://press-start.gla.ac.uk/index.php/press-start/article/download/121/78/)). [INFERENCE] A familiar space repeated until small changes feel enormous, with unreliable rules for progress.                                                                        | [FACT] "Unlock the door at the end of the hall" (same source): one door, one goal.                                                                                             |
| 2   | **Silent Hill 2** (2001)                            | [FACT] Yamaoka treated choosing silence as "another way of producing sound", and silence "does not necessarily feel like safety" ([Life is a Game](https://lifeisagamemagazine.com/why-the-original-silent-hill-2-still-defines-psychological-horror/)). [FACT] The radio's static warns of nearby monsters ([IGN](https://www.ign.com/wikis/silent-hill-2/Radio)).                | [INFERENCE] A personal reason (a letter from the dead) makes "go into town" matter. The twist recasts why you came.                                                            |
| 3   | **Iron Lung** (David Szymanski, 2022)               | [FACT] A submarine without viewing ports, navigated only by map and camera ([Wikipedia](<https://en.wikipedia.org/wiki/Iron_Lung_(video_game)>)). [INFERENCE] Withholding sight puts the horror in the player's head.                                                                                                                                                              | [FACT] Photograph the anomalies to earn your freedom ([Eurogamer](https://www.eurogamer.net/iron-lung-is-a-masterclass-in-the-power-of-suggestion)). A checklist under threat. |
| 4   | **Mouthwashing** (Wrong Organ, 2024)                | [FACT] A non-linear story that swaps perspectives before and after the crash ([PC Gamer](https://www.pcgamer.com/games/horror/mouthwashing-review/)). [INFERENCE] The dread comes from the player slowly working out what they've already done.                                                                                                                                    | [INFERENCE] Mundane shipboard tasks become complicit acts, so the objective _is_ the horror.                                                                                   |
| 5   | **The Exit 8** (Kotake Create, 2023)                | [FACT] One rule: walk on, and turn back if anything is different. Most anomalies are subtle ([The Almighty Backlog](https://thealmightybacklog.wordpress.com/2026/10/31/the-exit-8/)). [FACT] It has sold over three million copies ([Gematsu](https://www.gematsu.com/2026/09/the-exit-8-sales-top-three-million)).                                                               | [INFERENCE] A binary decision every loop, with instant, legible failure.                                                                                                       |
| 6   | **Fears to Fathom: Home Alone** (Rayll)             | [FACT] An ordinary evening, believable situations and restraint: "real horror doesn't need monsters" ([Demagaga](https://www.demagaga.com/2026/07/02/fears-to-fathom-home-alone-review-real-horror-doesnt-need-monsters/)).                                                                                                                                                        | [INFERENCE] The chores are real (lock up, answer the phone), so every chore is a beat.                                                                                         |
| 7   | **Inscryption** (Daniel Mullins, 2021)              | [FACT] It "teaches, betrays, and rewrites its own rules" across its acts ([GameH5](https://topgameh5.com/blog/inscryption-when-the-card-game-breaks-the-fourth-wall-and-weaponizes-player-trust)).                                                                                                                                                                                 | [INFERENCE] You're playing to escape the cabin, and the stakes are literal.                                                                                                    |
| 8   | **Buckshot Roulette** (Mike Klubnika, 2023)         | [FACT] "Tension with such a simple set of rules", with the music changing as elimination nears ([GamesHedge](https://www.gameshedge.com/review-buckshot-roulette/)).                                                                                                                                                                                                               | [INFERENCE] Every choice is visible and irreversible.                                                                                                                          |
| 9   | **Doki Doki Literature Club!** (Team Salvato, 2017) | [FACT] Metafictional, heavy on fourth-wall breaks, and restarts "with increasingly divergent realities" ([Wikipedia](https://en.wikipedia.org/wiki/Doki_Doki_Literature_Club!)).                                                                                                                                                                                                   | [INFERENCE] Hijacking a mundane objective (write poems) is what makes the break land.                                                                                          |
| 10  | **Anatomy** (Kitty Horrorshow, 2016)                | [FACT] An hour of walking a house and playing cassettes "in the kitchen". Game Informer called it maybe the scariest game the writer had played ([Game Informer](https://gameinformer.com/2018/07/24/inside-the-world-of-lo-fi-horror)). [FACT] The tapes explain how a house is like a body ([Gamers With Glasses](https://www.gamerswithglasses.com/features/whats-in-a-house)). | [INFERENCE] "Find the next tape" is a tiny objective that carries a whole thesis.                                                                                              |
| 11  | **Petscop** (Tony Domenico, web series 2017–19)     | [FACT] Presented as a Let's Play of a "long-lost" game, with hidden viewpoints revealed later ([Wikipedia](https://en.wikipedia.org/wiki/Petscop)).                                                                                                                                                                                                                                | [INFERENCE] Documentary framing makes ordinary evidence (footage, timestamps) frightening.                                                                                     |

### Ten principles for a 15–20 minute browser horror game

1. **One rule, then betray it once.** Exit 8 and Inscryption both teach a rule before bending it. More than one betrayal in 15 minutes reads as noise.
2. **The objective is a chore with a reason.** Photograph, lock up, tell. Mundane verbs make the uncanny legible.
3. **Silence is an event, not a gap.** Schedule silences as deliberately as sounds (Silent Hill 2).
4. **Use the player's real world, honestly.** Their room, their time, their own inputs. Petscop and DDLC show that documentary evidence is scarier than monsters.
5. **Withhold sight.** Iron Lung shows that a dark screen and a caption beat any rendered creature, which also suits a solo budget.
6. **Escalate by meaning, not volume.** Each beat should recontextualise the last (Mouthwashing).
7. **Loop a small space.** One house, one garden. Repetition makes changes visible (P.T.).
8. **Failure must be legible and cheap.** Exit 8 resets instantly. Never restart a 15-minute run on one cough.
9. **The twist must re-read the start, not just surprise.** The first line should mean something different by the end.
10. **Two scares maximum, and dread everywhere else.** Scares are punctuation, so the game must still work with them off.

---

## STEP 2 — Audio and mic-input games

| #   | Game (verified)                                     | Sound as threat and tool                                                                                                                                                                                                                                                                                  | Loved                                                                                                                              | Frustrated                                                                                                                                                                                                                                                                                                                                                              | Accessibility                                                                                                                                                                                           |
| --- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Phasmophobia** (Kinetic Games)                    | [FACT] Voice recognition: in voice-activation mode "the Ghost will always hear you" ([IGN](https://www.ign.com/wikis/phasmophobia/Every_Voice_Command_and_Question_You_Can_Ask_Ghosts)).                                                                                                                  | [INFERENCE] Talking to the ghost and being heard back.                                                                             | [FACT] Recognition failing because of extra mics and audio apps ([isitdownrightnow](https://isitdownrightnow.app/services/phasmophobia/errors/voice-recognition-not-working/)).                                                                                                                                                                                         | [FACT] Push-to-talk, voice activation and toggle modes ([Dot Esports](https://dotesports.com/general/news/how-to-use-voice-recognition-mode-in-phasmophobia)).                                          |
| 2   | **DON'T SCREAM** (Joure Visser and Martin Mrkvička) | [FACT] Calibrate the mic, then survive 18 minutes without screaming ([Prima](https://primagames.com/gaming/dont-scream-early-impressions-review-a-neat-premise-with-creepy-framework)).                                                                                                                   | [FACT] A simple, streamable premise (same source).                                                                                 | [FACT] "The default setting doesn't even let you cough without dying" ([Steam reviews](https://steamcommunity.com/app/2497900/negativereviews/?l=english&browsefilter=toprated&snr=1_5_100010_)). [FACT] Restarting on a sneeze is "tedious as hell" ([Reddit](https://www.reddit.com/r/gamingnews/comments/178hao2/dont_scream_is_a_90s_camcorder_horror_game_that/)). | [FACT] The mic level is adjustable, which reviewers note is also a way to cheat (Steam).                                                                                                                |
| 3   | **Stifled** (Gattai Games, 2018)                    | [FACT] Echolocation: your real voice reveals the world, and "the enemies HEAR your fear through your microphone" ([Steam](https://store.steampowered.com/app/514830/)).                                                                                                                                   | [FACT] Revealing the world with the mic is "awe inspiring" ([Save or Quit](https://saveorquit.com/2018/07/24/review-stifled/)).    | [FACT] The same reviewer calls echolocation "a gimmick" over time.                                                                                                                                                                                                                                                                                                      | [FACT] A 2D mode is available, not only VR (same review).                                                                                                                                               |
| 4   | **Dark Echo** (RAC7, 2015)                          | [FACT] Visualised sound waves reveal the space, and clapping or throwing stones makes sound at a risk ([Macworld](https://www.macworld.com/article/225019/you-should-play-dark-echo.html)), ([Steam reviews](https://steamcommunity.com/app/368650/reviews/?browsefilter=toprated)).                      | [FACT] The soundtrack and stereo (both sources).                                                                                   | [FACT] Harsh black-and-white visual changes are "uncomfortable" (Steam).                                                                                                                                                                                                                                                                                                | [INFERENCE] Visualising sound means you can play with low hearing.                                                                                                                                      |
| 5   | **Papa Sangre** (Somethin' Else, 2010)              | [FACT] Audio-only, with binaural footsteps and a threat you can't see ([TouchArcade](https://toucharcade.com/2011/01/26/papa-sangre-review-a-clever-binaural-audio-game-without-graphics/)).                                                                                                              | [FACT] Imagination fills the dark (same source).                                                                                   | [FACT] Headphones are required, the right way round ([Independent](https://www.the-independent.com/tech/a-week-with-papa-sangre-ii-an-iphone-game-that-you-play-by-ear-8913928.html)).                                                                                                                                                                                  | [FACT] Part of a wave of "video-less" games for blind players ([BBC](https://www.bbc.com/news/technology-28757186)).                                                                                    |
| 6   | **A Blind Legend** (DOWiNO, 2016)                   | [FACT] An action adventure with no video and binaural 3D sound ([Steam](https://store.steampowered.com/app/437530/A_Blind_Legend/)).                                                                                                                                                                      | [FACT] Recommended for blind players with headphones ([Blind Gaming](https://blindgaming.no/en/accessible-games/a-blind-legend/)). | [INFERENCE] It's hard for sighted players without headphones.                                                                                                                                                                                                                                                                                                           | [FACT] Twelve documented accessibility features, including play without sight and directional cues ([Family Gaming Database](https://www.familygamingdatabase.com/en-gb/accessibility/A+Blind+Legend)). |
| 7   | **In Silence** (Ravenhood Games)                    | [FACT] By default, any sound from your mic lets the monster hear you ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/InSilence)).                                                                                                                                                           | [INFERENCE] Shared terror among co-op friends.                                                                                     | [INFERENCE] Open mics in noisy homes.                                                                                                                                                                                                                                                                                                                                   | [UNVERIFIED] Mic hearing can be disabled ("in its default settings").                                                                                                                                   |
| 8   | **A Quiet Place: The Road Ahead** (Stormind, 2024)  | [FACT] With a mic enabled, monsters hear you cough and scream in real life ([Kotaku](https://kotaku.com/quiet-place-new-game-long-road-mic-hear-you-scream-ps5-1851669208)).                                                                                                                              | [INFERENCE] The premise maps directly onto the film.                                                                               | [INFERENCE] The same cough problem as DON'T SCREAM.                                                                                                                                                                                                                                                                                                                     | [INFERENCE] The mic is optional.                                                                                                                                                                        |
| 9   | **Lethal Company** (Zeekerss, 2023)                 | [FACT] The Eyeless Dog hears voice chat and attacks, and the bestiary documents which monsters hear ([The Nerd Stash](https://thenerdstash.com/can-monsters-hear-you-in-lethal-company-answered/)), ([Steam forum](https://steamcommunity.com/app/1966720/discussions/0/3958162152967431956/?l=english)). | [INFERENCE] Shouting a warning at friends gets them killed, which is the game's best story.                                        | [FACT] Players unsure whether talking matters (forum).                                                                                                                                                                                                                                                                                                                  | [INFERENCE] Rules written in an in-game bestiary.                                                                                                                                                       |
| 10  | **MIMESIS** (ReLU Games, 2025)                      | [FACT] Monsters copy your friends' voices and behaviour ([Steam](https://store.steampowered.com/app/2827200/MIMESIS/)).                                                                                                                                                                                   | [INFERENCE] Distrust of familiar voices.                                                                                           | [UNVERIFIED] —                                                                                                                                                                                                                                                                                                                                                          | [UNVERIFIED] —                                                                                                                                                                                          |
| —   | **Hello Puppets! VR**                               | [FACT] A VR horror comedy built around hand and head interactions ([Steam](https://store.steampowered.com/app/1426280/Hello_Puppets_VR/)). **I couldn't verify any mic input**, so it's excluded as a mic reference.                                                                                      |                                                                                                                                    |                                                                                                                                                                                                                                                                                                                                                                         |                                                                                                                                                                                                         |

### Ten rules for fair, readable, reliable mic horror

1. **Never end a run on one sound.** DON'T SCREAM's cough deaths are the top complaint. One stray sound costs a retry, never progress.
2. **When unsure, ask the player.** "Was that you?" turns false positives into fiction and costs nothing.
3. **Calibrate inside the fiction.** "Keep still while the house listens" is both the noise-floor measurement and a scene.
4. **Judge rhythm, not absolute time.** `match()` ignores offset and tempo, so latency doesn't matter.
5. **Judge duration, not pitch accuracy.** Nobody should fail for being tone-deaf, and tap mode can't make a pitch.
6. **Tap mode is a first-class path.** It's offered before the permission prompt, and a denied mic routes there without an error tone.
7. **Never listen through your own sound.** Gate everything the game plays over a listening window, and design the gaps.
8. **Show what the mic hears.** A live level and a pulse for every detected sound. Players forgive what they can see.
9. **Keep loud inputs out of the game.** No screaming mechanic. It's unfair in shared spaces and an offices-and-judges problem.
10. **Make the rules written and few.** Three verbs (knock, hum, keep still) on screen at every prompt, like Lethal Company's bestiary.

---

## STEP 3 — Folklore and haunted-object traditions

| #   | Tradition                           | Origin                                                                                              | Sound link                                                                                                                                                                                                                                                                                                                              | Label and source                                                                                                                                                                                                                            |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Telling the bees**                | England, Ireland, Wales, Germany, the Netherlands, France, Switzerland, Bohemia and parts of the US | The head of the household would "gently knock on the hive", sometimes with the house key, then tell the bees "in a low voice" who had died. The goodwife would "softly hum some doleful tune" while draping the hives. Untold bees might leave, stop making honey or die. Nottinghamshire words: "The master's dead, but don't you go." | [FACT] [Wikipedia](https://en.wikipedia.org/wiki/Telling_the_bees). The Royal Beekeeper told the royal bees in 2022 (same source), so this is a **living** custom.                                                                          |
| 2   | **Passing bell and "nine tailors"** | English villages                                                                                    | Tolls ("tellers") announced a death and told listeners the deceased's sex. A Somerset variant was 3×3 for a man and 2×3 for a woman.                                                                                                                                                                                                    | [FACT] [UChicago Change Ringers](https://uchicagochangeringers.wordpress.com/2015/04/07/nine-tailors-make-a-mystery/), [Treble's Going](https://www.treblesgoing.org.uk/ninetailors.html)                                                   |
| 3   | **Dead bell**                       | Scotland and northern England, to the 19th century                                                  | A hand bell rung to seek prayers and "ward off evil spirits believed to gather around the body". Later, a ringer walked the streets announcing the dead person's name.                                                                                                                                                                  | [FACT] [Wikipedia](https://en.wikipedia.org/wiki/Dead_bell)                                                                                                                                                                                 |
| 4   | **Stopping the clocks**             | Britain, Ireland, Germany and the US, 19th and early 20th centuries                                 | The household clock was stopped at the hour of death.                                                                                                                                                                                                                                                                                   | [FACT] Documented, exact origin unknown: [Strange by Habit](https://www.strangebyhabit.com/articles/stop-clocks-after-death), [T. P. Grimbard](https://tpgrimbard.com/stopping-the-clocks-death-customs/)                                   |
| 5   | **Knockers**                        | Cornwall and Devon (the Welsh counterpart is the coblyn)                                            | Knocking in the mine warned of collapses or led miners to tin.                                                                                                                                                                                                                                                                          | [FACT] [Wikipedia](<https://en.wikipedia.org/wiki/Knocker_(folklore)>), [MineArchive](https://minearchive.co.uk/culture/folklore/knockers/). [UNVERIFIED] The popular claim that whistling offended them isn't on the Wikipedia page.       |
| 6   | **Cŵn Annwn**                       | Wales                                                                                               | Spectral hounds whose growling is **loudest far away and softer as they come near**. Their coming is a death portent.                                                                                                                                                                                                                   | [FACT] It's recorded on [Wikipedia](https://en.wikipedia.org/wiki/C%C5%B5n_Annwn), but that statement has no citation there. Treat it as weakly sourced.                                                                                    |
| 7   | **Three knocks as a death omen**    | Reported in Irish, Mexican, Slavic and Romanian lore                                                | Three knocks with nobody there.                                                                                                                                                                                                                                                                                                         | [UNVERIFIED] Secondary sources only: [The Omen Book](https://theomenbook.com/omens/three-knocks/), [Corbenvale](https://www.corbenvale.com/en/knocking-at-night/)                                                                           |
| 8   | **Whistling at night**              | Japan, the Philippines and others                                                                   | Whistling summons spirits or snakes.                                                                                                                                                                                                                                                                                                    | [UNVERIFIED] [The Omen Book](https://theomenbook.com/omens/whistling-at-night/). These are **living beliefs in specific cultures**, so we won't use them.                                                                                   |
| 9   | **Echo**                            | Roman (Ovid, _Metamorphoses_ III)                                                                   | A nymph who can only repeat others' last words.                                                                                                                                                                                                                                                                                         | [FACT] [Wikipedia](https://en.wikipedia.org/wiki/Echo_and_Narcissus)                                                                                                                                                                        |
| 10  | **Changelings**                     | Ireland, Scotland and wider Europe                                                                  | A changeling might reveal itself by "playing an instrument" when alone.                                                                                                                                                                                                                                                                 | [FACT] [Wikipedia](https://en.wikipedia.org/wiki/Changeling), [Ashliman, Pitt](https://sites.pitt.edu/~dash/britchange.html). [INFERENCE] Historically tied to the abuse of sick and disabled children, so we **avoid** it as a game basis. |

**Best foundations.** [INFERENCE] **Telling the bees** is the strongest by a distance. All three of the kit's inputs are already in the documented custom: a knock, a hum and a low, quiet telling. It's British, which fits you, and the objective (_tell them before they leave_) is built in. Stopping the clocks (silence) and the dead bell (a name announced by a bell) fit alongside it in the same house on the same night. Cŵn Annwn's loudness inversion is the best standalone mechanic, but its source is thin.

**Respect rules.** Present telling the bees as tender, not sinister. The horror is grief, not the bees. Drop the gendered tellers. Don't mock or exoticise any custom. Credit origins on a short "About the customs" end card.

---

## STEP 4 — Six concepts

**A. DON'T YOU GO.** _Someone in this house has died, and the bees must be told before first light. Every knock you make is being heard on the other side._ You stop the clocks, wake and tell four hives, then tell the last one who died. Sound: knock patterns (`match`), held hums (`pitch` and `segment`) and silence (`sound`, `level`). Escalation: a hive knocks your own name, and you mustn't answer. Twist: a notebook logs **your real knocks at the real times**. You aren't performing the custom; you're the omen. Endings: Told, Swarm, Unrung. Demo moment: the notebook fills with tonight's times, then the bell tolls your name.

**B. SOFTER WHEN NEAR.** _On a Welsh hillside, the hounds are only dangerous when you can barely hear them._ Cross to the chapel by knocking footsteps only while the baying is loud (far away). Sound: level-gated movement and silence. Escalation: quieter, closer, longer silences. Twist: the softest sound is your own breath on the mic. Endings: chapel or taken. Demo moment: the baying fades to a whisper and the screen tells you to stop.

**C. KNOCKERS.** _Trapped by a fall in a Cornish mine, you follow the knocks, but not all of them are knockers._ Call and response with `match` to choose tunnels. Twist: the rescuers above are knocking your pattern from your last shift. Endings: shaft or seam. Demo moment: two knocks answer from opposite sides.

**D. STOPPED HOURS.** _A clock-mender's shop where every clock stopped at a death, and one is counting down to now._ Restart each clock with steady taps (`quantise`). Twist: the last clock shows the real time. Demo moment: a clock catching up to your wall clock.

**E. SECOND VOICE.** _The echo in the valley starts answering before you call._ Hum to guide a lost walker by pitch. Twist: you're the echo. Demo moment: the echo hums your note first.

**F. NINE TELLERS.** _You're the night sexton who counts the tolls, and tonight the bell counts the living._ Knock the count into the ledger. Twist: the count is your own age. Demo moment: the bell keeps tolling.

### Scores

Weights: dread ×2, kit ×2, objective ×1.5, originality ×1.5, fairness ×1.5, fit ×1, buildability ×2. Maximum 115.

| Concept             | Dread | Kit | Objective | Original | Fair | Fit | Build | **Total** |
| ------------------- | ----- | --- | --------- | -------- | ---- | --- | ----- | --------- |
| A. Don't You Go     | 8     | 9   | 9         | 8        | 7    | 9   | 7     | **93**    |
| F. Nine Tellers     | 8     | 6   | 8         | 7        | 8    | 8   | 8     | **86.5**  |
| B. Softer When Near | 9     | 6   | 8         | 8        | 6    | 7   | 8     | **86**    |
| C. Knockers         | 7     | 7   | 9         | 6        | 8    | 7   | 8     | **85.5**  |
| D. Stopped Hours    | 7     | 7   | 7         | 7        | 6    | 8   | 7     | **80**    |
| E. Second Voice     | 7     | 8   | 6         | 6        | 6    | 7   | 6     | **76**    |

Why: F and C use one verb, so their kit scores are low. B and D rely on long silences or absolute timing, so their fairness is low. E needs pitch, which tap mode can't do.

### Red team

**A as a sceptical judge.** "'You were the ghost' is _The Others_. Three verbs in 15 minutes is a tutorial. Humming in an office is embarrassing. And your gate makes the mic deaf half the time."
**Strengthened once:** the twist isn't a reveal line but **evidence**. The notebook lists the player's actual inputs, with real times, counts and the note they hummed, so the mechanic itself is recontextualised. Each verb gets one inversion (§4) instead of more verbs. Hums are judged on duration around _your own_ note, and a tap hold is equivalent. Every listening window is designed around gate gaps.

**F as a sceptical judge.** "Counting is admin, not horror. Gendered tellers are a problem. One input type barely shows the kit."
**Strengthened once:** drop the gender coding, toll age strokes only, and add a silence verb. It still has one core verb and a thinner kit showcase.

**Pick: A, DON'T YOU GO.** It has the best objective in the field (it's in the title and the folklore), it uses every detector plus `match` and `segment`, and its twist depends on real detection, so it can't be faked.

---

## STEP 5 — Game design document

### 5.1 Premise and objective

**Title:** DON'T YOU GO. The words come from the recorded Nottinghamshire telling, "The master's dead, but don't you go" ([Wikipedia](https://en.wikipedia.org/wiki/Telling_the_bees)). "Tell the Bees" is already taken by several itch.io games.

**Logline:** Someone in this house has died, and the bees must be told before first light. Every knock you make is being heard on the other side.

**Pitch:** On the night of a death, an old house has three customs to keep: stop the clocks, tell the bees and ring the bell. You keep them with your own sounds. You knock on your desk to wake each hive, hum to tell it, and keep still while it answers, because untold bees leave, and when bees leave a house, someone follows. The house learns your hum and your knock. Halfway through, a hive knocks your name back at you. At the end you find Gran's notebook, and every unexplained knock she logged tonight is one of yours, at the time you made it. Now you have to tell the last hive who really died.

**Objective:** tell every hive before the candle burns out.
**Win:** the "Told" ending: you knock **your own name** to the last hive.
**Loss:** "Swarm": you name Gran, or all four hives leave. "Unrung": you stay silent, or the candle burns out.
**Why the player cares:** the house holds your knock and your note. The final choice is a confession made with your own body.

### 5.2 Structure

| Part                   | Minutes | Beats                                                                                                                    | Escalation                                               |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Prologue: The Keeping  | 2       | Content note, mic check, hum your note, knock your name                                                                  | Calm. Learn the verbs.                                   |
| Act I: Stop the Clocks | 3       | Kitchen clock (left, silence 8 s), bedroom clock (right, silence 10 s), Gran's hall clock (copy her knock, then silence) | First "Was that you?". Gran's rhythm introduced.         |
| Act II: Tell the Bees  | 6–7     | Four hives: wake (copy), tell (hum or hold), keep still (silence). Hive 3 knocks your name. Hive 4 hums before you do.   | Three knocks in the house (scare 1). The hives know you. |
| Act III: The Dead Bell | 3       | The notebook (your real data), the bell tolls your name (scare 2), the last hive: a choice                               | Revelation, then the confession                          |
| Ending                 | 1       | One of three                                                                                                             | —                                                        |

**Total is about 15–16 minutes. Recommendation: hybrid.** One authored run, plus cheap replay value.

- **Seeded variation.** The seed comes from the session start time. It picks Gran's knock from three variants (always a different hit count from your name), the hive wake patterns from a pool of eight (grouped by length, so the ramp in §5.2a never changes), and the clock pan positions. Hive 3 is always the one that knows your name, because it's the midpoint. The notebook's _contents_ are always real.
- **Three endings** from the one final judge.
- After any ending, **"Return to the last hive"** replays only Act III's final beat (about 1 minute), so judges can see the other endings without replaying 15 minutes. Your name and note survive only for this session, in memory.
- Reasons: judges give you about 5 minutes. The authored arc gives the story, and the last-hive replay gives "different outcomes" for under a minute of extra build.

### 5.2a Progression

**Principle:** you learn one new rule per beat and keep every old one. **Detection tolerances never tighten.** The `match`, hum and silence thresholds in §5.9 stay the same from start to finish, because a mic game that gets stricter is just a game that gets less reliable. Difficulty comes from four things instead:

- **Length:** patterns get longer, holds and silences run longer.
- **Memory:** fewer chances to hear the target again.
- **Composure:** the house makes sounds you must not answer.
- **Combination:** single verbs become chains of three, then one choice that uses everything you've learnt.

**Beat-by-beat ramp** (the values are the defaults, and the seed only varies which pattern is used, never its length):

| #     | Beat          | New rule taught                                  | Knock target        | Hum / hold | Silence                           | Distractor (gated, captioned) | Hear it again      | Strikes live?   |
| ----- | ------------- | ------------------------------------------------ | ------------------- | ---------- | --------------------------------- | ----------------------------- | ------------------ | --------------- |
| P1    | Your note     | Hum = hold                                       | —                   | 2 s        | —                                 | —                             | —                  | No              |
| P2    | Your name     | Knock = tap. Your rhythm is yours.               | 3–6, free           | —          | —                                 | —                             | —                  | No              |
| I.1   | Kitchen clock | Keep still = hands off                           | —                   | —          | 8 s                               | None                          | —                  | No (tutorial)   |
| I.2   | Bedroom clock | The house makes sounds. They aren't yours.       | —                   | —          | 10 s                              | 1 creak at 5 s                | —                  | Yes             |
| I.3   | Hall clock    | Copy a rhythm. Gran's knock means safety.        | Gran's (4–5)        | —          | 6 s                               | None                          | Unlimited          | Yes             |
| II.1  | Hive 1        | The full loop: wake, tell, keep still            | 3, even             | 2 s        | 6 s                               | None                          | 2×                 | Yes             |
| II.2  | Hive 2        | The loop at length. Hives speak in Gran's knock. | Gran's (4–5)        | 3 s        | 8 s                               | 1 buzz pulse at 4 s           | 2×                 | Yes             |
| —     | Scare 1       | Something inside the house knocks                | —                   | —          | —                                 | Three knocks                  | —                  | —               |
| II.3  | Hive 3        | **Don't answer.** Silence becomes a choice.      | 5                   | 3 s        | 6 s while it knocks **your name** | Your own name                 | 1×                 | Yes             |
| II.4  | Hive 4        | **No reminder.** It hums your note first.        | 5, heard once       | 4 s        | 10 s                              | 2 creaks, panned closer       | 0×                 | Yes             |
| III.1 | Notebook      | Your actions were the haunting                   | —                   | —          | —                                 | —                             | —                  | No              |
| III.2 | Dead bell     | Keep still through your own name                 | —                   | —          | 8 s                               | The bell, your rhythm         | —                  | No (can't fail) |
| III.3 | Last hive     | One knock decides who died                       | Yours, hers or none | —          | 20 s = silence choice             | —                             | Dots after 2 tries | No              |

- **The intensity curve** has three rises and three rests. It rises at I.3 (Gran's clock), Scare 1, and III.2 (the bell). It rests after each clock stops (3 s of nothing), between hives 2 and 3 (the garden walk), and on the notebook page. Act II never has two rises back to back.
- **Hive 3 is the midpoint reversal.** Every silence up to here has been obedience. Here it's resistance. That's the same verb with a new meaning, so the player gets a new idea without having to learn a new control.
- **Hive 4 tests what you've learnt.** It gives no reminders, the longest silence and distractors coming closer, but its thresholds are exactly those of hive 1.
- **"Hear it again" is a button you choose to press, and it's separate from the fairness replays.** An ambiguous reply (§5.9) always replays the target, even on hive 4. Removing the button raises the memory load. It never removes the safety net.
- **Silence timers pause while the game is making a sound.** The mic is deaf during gated sounds, so a creak, buzz or your-name knock stops the countdown. It restarts after the gate's 250 ms tail ends. The bar shows this as "the house is speaking". Gated sounds never count as part of a silence, and never break one.

**The stakes economy:**

| Resource     | Start      | Lost by                                                         | Gained by                                            | Shown as                                                                 |
| ------------ | ---------- | --------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Candle       | 22 min     | Real time, plus 45 s per strike                                 | 30 s back for each hive told first time (no strikes) | Candle height                                                            |
| Hive strikes | 3 per hive | A copy below 0.40, or breaking a silence (not an ambiguous one) | —                                                    | Three notches under the hive outline                                     |
| Hives        | 4 untold   | 3 strikes and the hive leaves for good                          | Told                                                 | Four outlines along the top: hollow = untold, filled = told, gone = left |

The candle has about 6 minutes of slack for a first-time player at the 15–16 minute pace. Three or four strikes are survivable. A run where everything goes wrong drifts towards Unrung, and that's a story outcome, not a game-over screen.

**What carries forward.** Each consequence below is one script variant or one parameter, so none of them needs new systems:

| Earlier event                   | Later effect                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| You chose [It wasn't me]        | The notebook line "I heard it too…". The ending gets one extra line: "Something else in that house was keeping time."    |
| You answered your name (hive 3) | Hive 4's creaks start closer. The bell in III.2 plays centre, not distant. Notebook: "It answered when I said its name." |
| A hive left                     | The final hive's hum is thinner (one voice less per hive gone). Told ending: "The bees stay. Not all of them."           |
| 0 hives left (all told)         | Told ending adds: "Every hive was told. She never had to."                                                               |
| All 4 hives left                | Act III is skipped. A short notebook page, then **Swarm**.                                                               |
| Candle under 2 min at III.3     | The 20 s silence countdown starts at once, so hesitating now counts as Unrung                                            |
| Candle out at any point         | The current beat ends. Short notebook page, then **Unrung**.                                                             |

**Failure and recovery:**

- **No restarts mid-act.** Failing never sends you back, it only costs you candle or a hive. A run is always completable.
- **Checkpoints** are held in memory at the start of each act, and the pause menu offers "Begin this act again". They're never written to storage.
- **Tutorial grace:** strikes are off until I.2, so a player can't lose anything while still learning the mic.

**Progress the player can read at a glance:** the candle (time), the four hive outlines (objective), the strike notches (risk on this hive), and the act title card. All four are text- or shape-based for screen readers and reduced motion. For example, the status line reads "Hives: 2 told, 1 left, 1 untold · Candle: 9 minutes".

**Progress across runs** (this session only, no storage):

- The ending screen lists the endings found ("Endings found: Told, Unrung · 1 still hidden").
- "Return to the last hive" keeps tonight's notebook, hive states and candle, so each other ending is about 1 minute away.
- A full new run re-rolls the seed: Gran's knock, wake patterns, which hive "knows", and the clock pans. The ramp stays the same, so a second run feels familiar but not memorised.

### 5.3 Core mechanics mapped to the kit

All mic events go through `gate.wrap(capture)`, and all tap events through `gate.wrap(tap)`. `listen()` is app code: it opens after the cue's gate window ends, collects accepted onsets with a 120 ms debounce, and closes 2,000 ms after the last hit, at 10 s idle, or at target + 2 hits.

| Mechanic                            | Player action (sound / tap)                               | Kit functions                                                                                                                                                      | Success / failure / ambiguity in the fiction                                                                                                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Learn your note** (prologue)      | Hum any note for 2 s / hold Space 2 s                     | `createPitchDetector`, `segment({kind:"pitch", gatedSpans})`, median `midi`; tap: `segment({kind:"tap"})`                                                          | ✓ "That's your note. Remember it." ✗ (no voiced Mark) "A little longer. Any note will do." In tap mode, or after 2 tries, a default note is used (A2 or A3 by octave), and **the notebook later says "something pressing at the hives", not a note name**.                                                              |
| **Knock your name**                 | 3–6 knocks / taps, any rhythm                             | `createOnsetDetector`, `listen()`, store `Pattern`                                                                                                                 | ✓ shown as dots, "The house has your name." ✗ fewer than 3: "A name needs at least three knocks."                                                                                                                                                                                                                       |
| **Stop a clock** (silence)          | Make no sound for 8–10 s / touch nothing                  | `createSoundDetector` (`sound-start` breaks), `createOnsetDetector`, `calibrator.measureNoiseFloor`, `setNoiseFloor`                                               | ✓ the ticking stops: "Stopped at 21:14" (**the real local time**). ✗ the pendulum swings again and the count resets. **Ambiguous** (one event shorter than 250 ms, first time in this task): "Something made a sound. Was it you?" [It was me] restarts. [It wasn't me] continues and logs the moment for the notebook. |
| **Answer Gran's clock**             | Copy her 4–5 knock rhythm / taps                          | `listen()`, `match()`                                                                                                                                              | ✓ `score` ≥ 0.60 and `missed + extra` ≤ 1: one chime. **Ambiguous** at 0.40–0.59: "The clock waits." Free replay, twice. ✗ below 0.40: a strike, and the candle loses 45 s.                                                                                                                                             |
| **Wake a hive**                     | Copy the hive's pattern                                   | `listen()`, `match()`                                                                                                                                              | Same thresholds. Three strikes and the hive leaves: "[the hum thins, then stops]".                                                                                                                                                                                                                                      |
| **Tell a hive**                     | Hum steadily for N s (2–4) / hold Space N s               | `pitch` + `segment` (steadiness 80, maxGap 60, minDuration 300) / `segment({kind:"tap"})`. Voiced time ≥ 0.8 × N. Octave-folded distance to your note ≤ 300 cents. | ✓ "[the hive's hum rises to meet yours]". ✗ too short: "Longer. They're listening." Never a strike, because humming isn't a skill test.                                                                                                                                                                                 |
| **Keep still while it answers**     | Silence / hands off                                       | `sound-start` and `onset` in the gaps between gated buzz pulses                                                                                                    | ✓ "The first hive is told." ✗ a strike and "They don't like to be interrupted." Ambiguity is handled as for clocks.                                                                                                                                                                                                     |
| **Don't answer your name** (hive 3) | Hive knocks your stored name, and you stay silent for 6 s | `synth.schedule("keyknock", …)` replaying **your** `Pattern`, then a silence judge                                                                                 | ✓ "Good. Never answer your name in the dark." ✗ (you knocked along) "You answered. Now it knows where you are." A strike, and its knocks pan closer for the rest of the act.                                                                                                                                            |
| **Hums before you** (hive 4)        | The hive hums your note _first_, then you tell it         | Synth `tone` at your stored midi, gated, then your hum (as above)                                                                                                  | Pure dread. No new skill.                                                                                                                                                                                                                                                                                               |
| **The final telling**               | Knock a name / tap it, or stay silent for 20 s            | `match(you, reply)` against `match(gran, reply)`. Choose the higher if ≥ 0.55 with a margin ≥ 0.10. Silence uses the silence judge.                                | Endings §5.5. **Ambiguous:** "Who?" After 2 unclear tries, both rhythms are shown as dots. Silence only counts after an on-screen prompt and a visible 20 s countdown, so it's never an accident.                                                                                                                       |
| SHOULD: **The slow hive**           | Knock on its pulse at 60 bpm                              | `quantise()` ±150 ms, using `Calibration.latencyMs` if measured                                                                                                    | Replaces hive 1's wake if built.                                                                                                                                                                                                                                                                                        |
| SHOULD: **Your room hums**          | None                                                      | `createBandDetector` low band above the floor during calibration                                                                                                   | Only if it's true: "Something in your room hums low. The bees will hear it too."                                                                                                                                                                                                                                        |

**Quirks used as horror, fairly:**

- "It wasn't me" turns a false positive into presence, and it's never punished.
- Clocks stop at the player's real time.
- The notebook shows real event times, counts and the note name (from the `PitchEvent.midi` median).
- The gate means the hive goes quiet while you hum. It's written as "[the hive goes quiet, listening]".

### 5.4 Sound language

| Sound                                   | Meaning taught                | Turned against you                                                           |
| --------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| One knock                               | "I'm here." Wake.             | Act II: three knocks come from inside the house with nobody there.           |
| **Your name** (your rhythm)             | Identity: the house knows you | Hive 3 knocks it to lure an answer. Act III: the bell tolls it.              |
| Gran's knock (long, short, short, long) | "It's me." Safety.            | The final lie: knocking it to the hive kills her.                            |
| A held hum                              | Telling: grief, said gently   | Hive 4 hums your note before you do. The notebook names the note you hummed. |
| Silence                                 | Respect and listening         | Silence at the end means leaving the death untold (Unrung).                  |
| A clock tick                            | Time running                  | One clock you stopped starts again in the Unrung ending.                     |

### 5.5 Narrative

**Backstory, never stated outright.** You came to stay with your gran ("M.") in the autumn to help with the hives. You died in the house; how is never said, and nothing is shown. Tonight you're keeping the customs for the death, believing it's hers. Every sound you make reaches her side of the house as an unexplained knock, hum or tick. She's been writing them down. In the morning she'll tell the bees herself.

**Every on-screen line:**

Title: **DON'T YOU GO** · "A short horror game about an old custom. About 15 minutes. Best with headphones." · [Begin] [Settings]

Content note (§10).

Mic explainer (§8).

**Prologue**

1. "Someone in this house has died."
2. "There are old customs for a death. Stop the clocks. Tell the bees. Ring the bell."
3. "If the bees aren't told, they leave. And when bees leave a house, someone follows them."
4. "Tell every hive before the candle burns out."
5. "First, the house should know you."
6. Mic: "Hum. Any note, for two seconds." / Tap: "Hold the space bar for two seconds. That's your hum."
7. "That's your note. Remember it." / "A little longer. Any note will do."
8. Mic: "Now knock your name on the desk. Any rhythm, three to six knocks." / Tap: "Now tap your name. Any rhythm, three to six taps."
9. "The house has your name." · "A name needs at least three knocks."
10. "It will forget you when you leave. That's the kindest thing about it."

**Act I: Stop the Clocks** 11. "I. Stop the clocks" 12. "Stop every clock, so time stops counting for the dead." 13. Mic: "Keep still. Let the pendulum run down." / Tap: "Don't touch anything. Let the pendulum run down." 14. "Stopped at {HH:MM}." 15. "It heard you. It's swinging again." 16. "Something made a sound. Was it you?" [It was me] [It wasn't me] 17. After [It wasn't me]: "Then something else is in the room with you. Keep still." 18. Hall clock: "This is her clock. It chimes her knock." 19. A note tucked behind the clock: "She always knocked like that, so you'd know it was her." 20. "Answer her." · "The clock waits." · "That isn't her knock." 21. Note card: "Whoever keeps the bees after me: knock with the house key, tell them low, and don't make a sound while they answer. They don't like to be interrupted. — M."

**Act II: Tell the Bees** 22. "II. Tell the bees" 23. "Four hives at the end of the garden. Knock to wake each one. Hum to tell it. Keep still while it answers." (Tap: "Tap to wake. Hold to tell. Don't touch anything while it answers.") 24. "Wake it." · "Tell it." · "Keep still. They're answering." 25. "Longer. They're listening." · "They don't like to be interrupted." 26. "The first hive is told." 27. After hive 1: "You stopped every clock. Something in the house is still keeping time." 28. Hive 2: "They're answering in her knock." · "The second hive is told." 29. Hive 3: "This one knows something." · "That's your name. Don't answer it." 30. "Good. Never answer your name in the dark." · "You answered. Now it knows where you are." 31. "The third hive is told." 32. Hive 4: "It's humming before you've told it." · "That's your note." · "The fourth hive is told." 33. A hive leaves: "The hive has gone quiet. It won't be told now." 34. "One hive left, by the back door. Someone has already draped it in black."

**Act III: The Dead Bell** 35. "III. Ring the bell" 36. "Her notebook is open on the kitchen table." 37. Notebook lines, generated from the session's events. Each appears only if it happened, in time order: - "{t} — Knocking in the hall. {n} knocks. Not mine." (your name) - "{t} — The kitchen clock stopped by itself." (clock 1) - "{t} — Somebody humming at the hives. Low, like a {note}." (mic) / "{t} — Something pressing at the hives. Holding on." (tap) - "{t} — Three knocks at the back door. Nobody there." (scare 1, which was the house) - "{t} — I heard it too. I don't think it was you." (only if you chose [It wasn't me]) - "{t} — It answered when I said its name." (only if you failed hive 3) - "{now} — I know who it is. I'll tell them myself at first light." 38. "Those are your knocks." 39. "Those are your times." 40. "She's been writing you down all night." 41. "[the dead bell tolls your name]" · "The bell is ringing your name." 42. "Tell the last hive who died." 43. Mic: "Knock a name." / Tap: "Tap a name." 44. "Who?" · after 2 unclear tries: "Your name: ● ● ●● · Her knock: ▬ ● ● ▬" 45. After the first unclear try: "Or say nothing until first light." (with a 20 s candle countdown)

**Endings**

- **Told (your name):** "[the hive hums your note back to you]" · "They know." · "In the morning she walks to the hives with the house key." · "She knocks your name. She tells them low." · "'The keeper's dead, but don't you go. I'll be a good keeper to you.'" · "The bees stay." · "Ending 1 of 3: Told."
- **Swarm (her knock, or all hives gone):** "[the hum rises, then the hive empties, left to right]" · "You told them she was dead." · "Bees believe what they're told." · "{t} — The bees have gone. I'll go after them." · "Ending 2 of 3: Swarm."
- **Unrung (silence, or the candle burns out):** "[the kitchen clock starts ticking]" · "Nobody told them." · "The clocks start again. The house keeps counting." · "{session start time} — Knocking in the hall again." · "Ending 3 of 3: Unrung."
- After every ending: "The house has forgotten you. Nothing you did tonight was kept." [Return to the last hive] [About the customs] [Leave]
- About the customs: "Telling the bees is a custom recorded across Britain, Ireland and Europe, still kept today. Stopping the clocks and the dead bell are British and Irish mourning customs. This game borrows them with respect."

**How the ending re-reads the start:**

- "Someone in this house has died" was always you.
- "Whoever keeps the bees after me" was never addressed to you.
- "The house should know you" was a ghost being learnt.
- "It will forget you when you leave" is both the privacy promise and the grief.

### 5.6 Sound design

**Mix and bus rules:**

- The **bed** plays ungated through the app's own graph: `DynamicsCompressor` (threshold −18 dB, ratio 8) and master gain ≤ 0.5. It contains **no transients** and **no pitched content above 80 Hz**, so it can't trip the onset or pitch detectors.
- Calibration runs **with the bed playing**, so speaker bleed is folded into the noise floor.
- Every **cue** goes through `synth.schedule` and is gated. Cues that overlap a listening window are ≤ 400 ms long, with gaps ≥ 600 ms.

| Act      | Bed (ungated)                                                                 | Cues (gated)                                                                                                                                                                                     | Silence                                                   |
| -------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Prologue | Room tone: pink noise, low-pass 400 Hz, −42 dBFS                              | Your note confirmation (`tone`), one soft `knock`                                                                                                                                                | 2 s full silence before line 1                            |
| I        | Plus a 55 Hz sine at −40 dBFS                                                 | `tick-L`, `tick-C`, `tick-R` (custom `click` voices with a `StereoPannerNode` inside the builder), `bell` for Gran's chime, a floorboard creak (filtered noise, 300 ms)                          | Each stopped clock leaves 3 s of nothing                  |
| II       | Wind: band-passed noise with slow LFO, −38 dBFS, swelling and panned per hive | `hive` voice: 220 Hz sawtooth pairs detuned ±7 cents, AM at 18 Hz, band-pass, in 300 ms "breaths". `keyknock` (knock plus a metallic 2.4 kHz ping). Three-knock scare: `knock` ×3, hard L, R, L. | The hive falls silent while you hum, as the gate requires |
| III      | Bed drops out entirely for the notebook                                       | `bell` toll in your name rhythm, slowed ×1.5                                                                                                                                                     | 4 s of total silence before the bell                      |

- **Panning:** VoiceParams has no pan, so register panned variants (`-L`/`-C`/`-R`) as custom voices. That needs no kit change. HRTF `PannerNode` is a COULD for headphones.
- **Timbres:** all synthesised. COULD: you record your own knuckle-on-wood and a real house key on wood.
- **Mix targets:** cues peak at −12 dBFS (gain ≤ 0.35). Scares peak at −6 dBFS only with scares on. The bed sits at −38 to −42 dBFS.

**Captions** (always on, with direction):

| Sound                 | Caption                                               |
| --------------------- | ----------------------------------------------------- |
| Clock tick            | [a clock ticks, left / centre / right]                |
| Clock stops           | [ticking stops]                                       |
| Gran's chime          | [the hall clock chimes: long, short, short, long]     |
| Creak                 | [a floorboard, somewhere behind]                      |
| Your knock (detected) | [you knock: {n}]                                      |
| Your hum (detected)   | [you hum]                                             |
| Tap or hold           | [you tap: {n}] · [you hold]                           |
| Hive wake             | [the hive knocks back: {pattern as dots}]             |
| Hive listening        | [the hive goes quiet, listening]                      |
| Hive answer           | [the hive hums, low]                                  |
| Hive hums your note   | [the hive hums your note]                             |
| Hive knocks your name | [the hive knocks your name]                           |
| Three knocks          | [three knocks, inside the house]                      |
| Hive leaves           | [the hum thins, then stops]                           |
| Dead bell             | [the dead bell tolls your name]                       |
| Swarm                 | [the hum rises, then the hive empties, left to right] |
| Ambiguous event       | [a sound in your room]                                |

### 5.7 Visual design

- **Palette:** near-black `#0B0B0C`, candle text `#E8E2D0` (about 15:1 contrast), secondary `#9A958A` (about 6.5:1). The only accent is the candle's amber `#C98A3A`, used for flame and dots, never for text.
- **The screen:** a single candle (left edge) whose height is the timer and whose flame follows `useInputLevel`. Line art outlines (clock, hive) appear only when they're the current object. A caption bar sits at the bottom, and the verb prompt sits under it: KNOCK · HUM · KEEP STILL.
- **Pulses:** house sounds show as a **hollow ring** at their pan position. Your sounds show as a **filled dot** at bottom centre. Shape, not colour, tells them apart.
- **UI states:** Listening (thin pulsing line under the prompt) · Judging (dots shown against target dots) · Accepted · Try again · Ambiguous (two buttons) · Gated ("the house is speaking": the line dims, so players can see why they aren't heard) · Paused · Left.
- **Reduced motion** (`prefers-reduced-motion` or the setting): rings become a single opacity step, there's no flame flicker, the candle is a static bar, and captions carry everything. No flashing at any setting.

### 5.8 Onboarding and the mic check

1. Content note and scare choice (§10).
2. **Before the browser prompt:** "This game listens for knocks, hums and silence. Your browser will ask to use your microphone. Sound is analysed on this device as it happens. Nothing is recorded, stored or sent. If you'd rather not, or you're somewhere quiet, play with the space bar or by tapping the screen. Every part of the game works either way." [Use microphone] [Play with taps]
3. `canUseMic()` false, or `capture.start()` rejects with `permission-denied` or `no-device`: "No microphone? That's fine. You'll knock, hum and keep still with the space bar or a tap: tap to knock, hold to hum, hands off to keep still." [Continue]. No error styling.
4. The `MicCheck` panel shows the live level. "Keep still for two seconds. The house is learning how quiet your room can be." (`measureNoiseFloor`, with the bed playing.)
5. **Calibration sound:** Gran's chime at reference level. "Set your volume so this is clear but not loud." Then "Knock once." A detected onset gives a filled-dot pulse: "Heard."
6. If the floor is > −35 dBFS: "Your room is noisy. Taps may be easier here." [Switch to taps] [Keep listening]
7. Settings always offers a mic/tap toggle (`setMode`) and Recalibrate.

### 5.9 Fairness and reliability

| Parameter                       | Value                                                                                                                                                               | Why                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Onset threshold                 | 10 dB above floor. 14 dB if the floor is > −40 dBFS.                                                                                                                | Default, raised for noisy rooms                     |
| Onset refractory / app debounce | 100 ms / 120 ms                                                                                                                                                     | Stops double counts from desk resonance             |
| Gate tail                       | 250 ms (`createGate({tailMs:250})`)                                                                                                                                 | Laptop speakers ring longer than the 150 ms default |
| `listen()` close                | 2,000 ms after the last hit, or 10 s idle                                                                                                                           | Generous for nervous players                        |
| Knock accept / ambiguous / fail | ≥ 0.60 with count ±1 / 0.40–0.59 or count ±2 / < 0.40                                                                                                               | `match` ignores tempo and offset                    |
| Free retries                    | 2 ambiguous retries per task, never strikes                                                                                                                         | Rule 1                                              |
| Hum                             | Confidence ≥ 0.8, voiced ≥ 0.8 × N, ≤ 300 cents octave-folded from your note                                                                                        | Duration, not singing ability                       |
| Silence break                   | `sound-start` (start 12 dB, hangover 100 ms) or an `onset`, after the gate                                                                                          | Stationary fans sit under the floor                 |
| Ambiguity                       | The first break under 250 ms in each task asks "Was it you?"                                                                                                        | Rule 2                                              |
| Final choice                    | Winner ≥ 0.55 with a margin ≥ 0.10. Gran's pattern always has a different hit count from yours.                                                                     | Robust discrimination                               |
| Strikes                         | 3 per hive, then it leaves. A strike costs 45 s of candle, and a hive told with no strikes gives back 30 s. The candle starts at 22 min. Strikes are off until I.2. | Pressure without restarts (§5.2a)                   |
| Noisy room                      | Floor > −35 dBFS prompts taps. Recalibrate is always available.                                                                                                     | —                                                   |
| Gated periods                   | The "house is speaking" UI state                                                                                                                                    | Players can see why input is ignored                |

### 5.10 Safety and accessibility

**Content note:** "This game is about death and mourning. It contains an implied death, grief, a dark house at night and unexplained knocking. There is no gore and no violence. With jump scares on, there are two sudden loud sounds. With them off, there are none, and the story is unchanged. You can leave at any time with Esc or the Leave button." [Play with jump scares] [Play without]. There's no default; the player chooses.

**Jump-scare toggle:**

- Scare 1, three knocks: on is −6 dBFS with a sudden attack and a 120 ms dim (not a flash). Off is −24 dBFS with a 40 ms attack and the same caption.
- Scare 2, the first bell toll: on is −6 dBFS sudden. Off fades in over 1.5 s at −20 dBFS.
- The toggle can be changed mid-game in Settings.

**Other rules:**

- **Captions** are always on, 20 px minimum, with direction, plus pulses for every sound.
- **Contrast** is AA or better throughout.
- **Volume:** every `synth.schedule` call goes through an app `play()` that clamps `gain` ≤ 0.35 × master, or 0.5 × master for scares. The bed goes through the app compressor. A master slider is in Settings.
- **Escape:** Esc or a top-right [Leave] at all times calls `capture.stop()`, `tap.stop()` and `synth.stop()` immediately, then shows "You've left the house. The microphone is off." Hidden tabs pause the game.
- **Keyboard:** fully playable by keyboard, with no time-critical reading.

---

## STEP 6 — Scope and plan

### MoSCoW

**MUST (estimated 12.0 h; progression adds 0.25 h, so no pre-freeze slack is left. The 3 h buffer is after the video):**

| #   | Item                                                                                                                                                                                                                                                             | h    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | Tag `skeleton-v1` · `/new-app dont-you-go` · Kiro spec (requirements, design, tasks)                                                                                                                                                                             | 1.0  |
| 2   | Input layer (capture, tap, gate, detectors), `listen()` and pure judges for knock, hum, silence and final choice, plus property tests                                                                                                                            | 3.0  |
| 3   | Seeded run plan, state machine for all acts and 3 endings, script data (§5.5 verbatim), progression table (§5.2a as one `progression.ts` data file: targets, durations, distractors, replays, candle and strike rules, carry-forward flags), hive and status HUD | 2.25 |
| 4   | Custom voices (`tick-L/C/R`, `hive`, `keyknock`), bed graph, `play()` with gain caps                                                                                                                                                                             | 1.0  |
| 5   | UI: candle, captions, pulses, notebook generator, endings, Leave, reduced motion                                                                                                                                                                                 | 1.75 |
| 6   | Onboarding: content note, scare choice, explainer, MicCheck, denied path, noisy-room prompt                                                                                                                                                                      | 1.0  |
| 7   | Record 3 fixtures and write fixture tests                                                                                                                                                                                                                        | 0.5  |
| 8   | Deploy, cold playtest, top-3 fixes                                                                                                                                                                                                                               | 1.5  |

**SHOULD:** the slow hive (`quantise`) · the band-detector "your room hums" line · "Return to the last hive" (0.25 h; move it to MUST if time allows, because judges benefit) · the bedroom clock (cut it first if behind).
**COULD:** HRTF panning · self-recorded knock and key samples · note name in the prologue.
**WON'T:** speech, recording, network calls, persistence (no `localStorage`), screaming mechanics, gendered tellers, multiplayer, analytics.

### Trade-off: what this displaces

[INFERENCE] I can't see your plan file, so this is by category. There are 12 build hours before the 30 Nov freeze (Sat 5, Sun 5, Mon 2), and **this game takes all of them**. The 3 h of buffer falls on Thu 3 (2 h) and Fri 4 (1 h, deadline 10 pm UK), and it's for fixes and submission only.

| Displaced               | Recommendation                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------- |
| Foley Booth SHOULD list | **Cut it.** Freeze Foley Booth at its MUST scope today.                                |
| Optional MCP work       | **Drop it.** Kiro credit comes from specs, steering and hooks, which you already have. |
| Extra Kiro hooks        | Keep the two you planned. Add none.                                                    |
| README depth            | Write it in Thursday's buffer, from this document.                                     |

**Decision rule:** if Foley Booth's MUST features don't work end to end **today**, play the small cut of the game instead: prologue, 2 clocks (kitchen, hall), 3 hives and the finale, about 9 h. **The small cut drops hive 2, not hive 4**, so the ramp keeps its midpoint reversal (hive 3) and its test of what you've learnt (hive 4). Scare 1 moves to after hive 1. That frees Sunday's last 3 h for Foley Booth. As the producer, one blunt note: replacing a built game six days out is the biggest risk in your whole entry. You've decided, so this plan is built to survive it.

### Kiro work

- **Spec:** `.kiro/specs/dont-you-go/` via `/new-app dont-you-go`, then Kiro's flow from requirements to design to tasks.
- **Sample EARS requirements:**
  1. WHEN the player chooses tap mode, THE game SHALL accept a tap for every knock, a hold for every hum and no input for every silence.
  2. WHEN `capture.start()` rejects with `permission-denied` or `no-device`, THE game SHALL switch to tap mode and show the tap explainer without error styling.
  3. THE game SHALL show a caption and a pulse for every scheduled sound and every detected input.
  4. WHILE a gated sound plays, THE game SHALL show the "house is speaking" state and SHALL NOT judge input.
  5. WHEN a silence task sees its first break shorter than 250 ms, THE game SHALL ask "Was it you?" and SHALL NOT count a strike.
  6. WHEN a knock reply scores ≥ 0.60 with `missed + extra` ≤ 1, THE game SHALL accept it.
  7. IF a reply scores between 0.40 and 0.59, THEN THE game SHALL replay the target without a strike, at most twice per task.
  8. WHEN the final reply's best score is ≥ 0.55 with a margin ≥ 0.10, THE game SHALL select the matching ending.
  9. THE seeded plan SHALL choose a Gran pattern whose hit count differs from the player's name.
  10. WHEN the player presses Esc or Leave, THE game SHALL stop capture, tap and synth within 100 ms.
  11. THE game SHALL make no network requests and SHALL NOT write to any storage API.
  12. WHERE jump scares are off, THE game SHALL cap every peak at −20 dBFS.
  13. THE game SHALL use the same `match`, hum and silence thresholds in every beat. Difficulty SHALL change only through target length, duration, distractors and replays.
  14. WHEN all four hives have left, THE game SHALL skip to the Swarm ending. WHEN the candle reaches zero, THE game SHALL end the current beat and select Unrung.
- **New steering**, `.kiro/steering/dont-you-go.md` (`inclusion: fileMatch`, `apps/dont-you-go/**`):
  - Never fake detection: every judged outcome comes from a kit event.
  - Every input has a tap equivalent.
  - Every sound has a caption and a pulse.
  - Story text lives only in `src/story/script.ts`.
  - Cues over listening windows are gated, ≤ 400 ms long, with gaps ≥ 600 ms. The bed is ungated, with no transients and nothing pitched above 80 Hz.
  - All playback goes through `play()` with gain caps.
  - No `fetch`, no storage.
- **Fixtures:**
  - Reuse the kit's `knock-3-even`, `hum-steady`, `hum-steady-low`, `hum-steady-high`, `fan`, `quiet-room` and `door`.
  - Record three new ones into `fixtures/dont-you-go/`: `name-5.wav` (a 5-knock rhythm), `gran-4.wav`, and `cough-in-silence.wav`.
- **Property tests** (fast-check, 100 local runs and 200 in CI):
  - P1 **Name vs Gran:** for any player name of 3–6 hits with 150–1,200 ms intervals, the chosen Gran pattern differs in count. Replaying the name at tempo ×0.7–1.4 with ±40 ms jitter always classifies as "self".
  - P2 **Silence stability:** for any floor in [−70, −35] dBFS and stationary level events within the floor ±4 dB, the silence judge never breaks. Any gated-through `sound-start` breaks it.
  - P3 **Hum octave invariance:** `judgeHum(midi + 12k)` equals `judgeHum(midi)`.
  - P4 **Tap equivalence:** a tap hold of duration d is judged the same as a pitch Mark of d.
  - P5 **Seed determinism:** the same seed always gives the same plan.
  - P6 **Ramp invariance:** for any seed, beat target lengths and silence durations equal the §5.2a table, and none decreases from II.1 to II.4. Judge thresholds are identical across beats.
  - P7 **Always completable:** for any sequence of strikes and passes, the state machine reaches exactly one of the three endings, and never an earlier beat.
- **Fixture tests:**
  - `knock-3-even` → `listen()` gives 3 hits, and `match` against hive pattern A gives ≥ 0.6.
  - `fan` and `quiet-room` → a 10 s silence passes.
  - `door` → at most one break, which goes down the "Was it you?" path.
  - `hum-steady-low` and `-high` → both accepted against a mid reference.
  - `name-5` against `gran-4` → classified correctly.
  - Feed event recordings through `createReplaySource` so the judge tests run without audio.

### Build plan

| Session                     | Goal                                    | Tasks                                                                                                                                                                                                                                                                                                                        | Done when                                                                                    | Cut if behind                                                                                                                                                                    |
| --------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sat 28 Nov (today), 5 h** | One hive playable with mic **and** taps | Tag `skeleton-v1` first (no kit change). `/new-app`. Spec (keep the design doc short). Input layer, `listen()`, the 4 judges and P1–P5. Record 3 fixtures. Hive 1 with placeholder UI.                                                                                                                                       | `npm test` green, and hive 1 passes by knock, hum and silence and by tap, hold and hands off | Spec design depth. SHOULD items.                                                                                                                                                 |
| **Sun 29 Nov, 5 h**         | The whole game, end to end, deployed    | Script data and state machine (prologue to endings). Voices and bed. Captions, pulses, candle, notebook, Leave. Onboarding and denied path. Deploy as a static site. **Evening: cold playtest** with 3 people: iPhone Safari, Android Chrome, and a laptop in tap mode in a quiet room (one on speakers, one on headphones). | All 3 endings reachable in both modes on the live URL                                        | Hive 2 and the bedroom clock (the small cut; the bedroom clock's creak moves into the kitchen clock). Carry-forward lines for ending variants go before the "It wasn't me" line. |
| **Mon 30 Nov, 2 h, FREEZE** | Playtest fixes                          | Fix the top 3 issues. Reduced motion. Gain caps checked at full volume. App README section. Tag `game-v1`.                                                                                                                                                                                                                   | The build you'll film                                                                        | Everything except the top 3 fixes                                                                                                                                                |
| Tue 1 and Wed 2 Dec         | Video                                   | §7                                                                                                                                                                                                                                                                                                                           | —                                                                                            | —                                                                                                                                                                                |
| Thu 3 Dec, 2 h              | Buffer                                  | Fixes found while filming. Repo README.                                                                                                                                                                                                                                                                                      | —                                                                                            | —                                                                                                                                                                                |
| Fri 4 Dec, 1 h              | Submit                                  | Devpost form, YouTube link, testing URL. Deadline 2:00 pm PT = **10:00 pm UK** ([ReconScribe](https://reconscribe.com/kiroween-2026-hackathon/)).                                                                                                                                                                            | Submitted by 8 pm UK                                                                         | —                                                                                                                                                                                |

**Playtest note:** you asked for a cold playtest by about 28 Nov, but that's today and there's nothing to test yet. Sunday evening is the earliest honest date. Watch three things: whether they state the objective within 10 seconds, how many false triggers they get, and which ending they reach.

### The 3 likeliest slips

1. **iOS Safari mic or AudioWorklet trouble.** Fallback: if `capture.start()` rejects, or there are no level events for 3 s, auto-offer taps. Label the game "Best in desktop Chrome". Test on Sunday, not Monday.
2. **Speaker bleed causing false triggers on laptops.** Fallback: gate tail 250 ms, an onset threshold of +14 dB when the floor is noisy, "Was it you?", and a headphones line on the title screen. As a last resort, play the hive answers _between_ listening windows only.
3. **The script and state machine run long.** Fallback: the script is final in §5.5, so paste it rather than write it. Take the small cut (2 clocks, 3 hives). Keep all 3 endings, because they reuse one judge.

---

## STEP 7 — Video beats (about 38 s of gameplay)

Film at 1080p with a picture-in-picture of your real hand on a real desk.

| Time    | Capture                                                                                                                                                                                                 | On screen                                                                                      | VO                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 0–5 s   | Black, then the text                                                                                                                                                                                    | "Someone in this house has died. Tell every hive before the candle burns out." Candle appears. | "Someone in this house has died, and the bees have to be told before first light." |
| 5–11 s  | Your knuckles knock 3 times, and the hive knocks back                                                                                                                                                   | Filled-dot pulses, a hollow ring at the hive, "[you knock: 3] [the hive knocks back: ● ● ●]"   | "You wake them with your own knocks…"                                              |
| 11–16 s | You hum. The hive goes quiet, then rises to your note                                                                                                                                                   | "[you hum] [the hive hums your note]", the flame following your level                          | "…and tell them with your own voice. It all runs on your device."                  |
| 16–19 s | Cutaway: a second laptop, a finger on the space bar                                                                                                                                                     | "[you hold]", the same hive reacting                                                           | "No mic? Every sound has a tap."                                                   |
| 19–26 s | Hive 3 knocks your name, and your hand hovers and doesn't knock                                                                                                                                         | "That's your name. Don't answer it." A 6 s silence bar.                                        | "Then one of them knocks your name."                                               |
| 26–36 s | **The money shot.** The notebook writes itself line by line with tonight's real times, ending "Somebody humming at the hives. Low, like a G." Then 4 s of silence, and the bell tolls your name rhythm. | "Those are your knocks. Those are your times." "[the dead bell tolls your name]"               | "And then you find out who's been listening."                                      |
| 36–38 s | Title card                                                                                                                                                                                              | DON'T YOU GO · built on Earworm                                                                | —                                                                                  |

The objective and stakes are clear by second 5. The build peaks on the notebook, the one moment that's impossible without real detection.

---

## Why this feels like a real game

It has a goal you can state in five words ("tell the bees before dawn"), a clock you can see burning, failure that costs you something without restarting you, and an ending you choose with your own hands. It progresses like a game, not a slideshow. Each beat adds one rule. Targets get longer and reminders get fewer, while the detection stays exactly as forgiving. The midpoint turns silence from obedience into resistance. What you did on hive 3 is still following you on the bell. The verbs come from a real, documented custom, so they make sense before you're told them: you knock to wake, you speak low, you keep still while they answer. Each verb is taught once and betrayed once. The scare that lingers isn't a monster. It's a notebook listing what _you_ did, when you did it, in a room that's really yours. It can only exist because the kit really heard you. Take away the microphone and the tap path still tells the same story, because what frightens you is what your sounds meant, not how loud they were.
