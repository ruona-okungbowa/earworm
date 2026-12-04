// Text is copied word for word from GDD §5.5, §5.6, §5.8 and §5.10. Keys with `_tap` give the tap-mode variant.

export const L = {
  L1: "Someone in this house has died.",
  L2: "There are old customs for a death. Stop the clocks. Tell the bees. Ring the bell.",
  L3: "If the bees aren't told, they leave. And when bees leave a house, someone follows them.",
  L4: "Tell every hive before the candle burns out.",
  L5: "First, the house should know you.",
  L6: "Hum. Any note, for two seconds.",
  L6_tap: "Hold the space bar for two seconds. That's your hum.",
  L7: "That's your note. Remember it.",
  L7_retry: "A little longer. Any note will do.",
  L8: "Now knock your name on the desk. Any rhythm, three to six knocks.",
  L8_tap: "Now tap your name. Any rhythm, three to six taps.",
  L9: "The house has your name.",
  L9_retry: "A name needs at least three knocks.",
  L22: "II. Tell the bees",
  L23: "Four hives at the end of the garden. Knock to wake each one. Hum to tell it. Keep still while it answers.",
  L23_tap: "Tap to wake. Hold to tell. Don't touch anything while it answers.",
  L24_wake: "Wake it.",
  L24_tell: "Tell it.",
  L24_still: "Keep still. They're answering.",
  L25_longer: "Longer. They're listening.",
  L25_interrupt: "They don't like to be interrupted.",
  L10: "It will forget you when you leave. That's the kindest thing about it.",
  L11: "I. Stop the clocks",
  L12: "Stop every clock, so time stops counting for the dead.",
  L13: "Keep still. Let the pendulum run down.",
  L13_tap: "Don't touch anything. Let the pendulum run down.",
  L14: "Stopped at {HH:MM}.",
  L15: "It heard you. It's swinging again.",
  L16: "Something made a sound. Was it you?",
  L16_me: "It was me",
  L16_notMe: "It wasn't me",
  L17: "Then something else is in the room with you. Keep still.",
  L18: "This is her clock. It chimes her knock.",
  L19: "She always knocked like that, so you'd know it was her.",
  L20_answer: "Answer her.",
  L20_wait: "The clock waits.",
  L20_wrong: "That isn't her knock.",
  L21: "Whoever keeps the bees after me: knock with the house key, tell them low, and don't make a sound while they answer. They don't like to be interrupted. — M.",
  L26: "The first hive is told.",
  L27: "You stopped every clock. Something in the house is still keeping time.",
  L28_answering: "They're answering in her knock.",
  L28_told: "The second hive is told.",
  L29_knows: "This one knows something.",
  L29: "That's your name. Don't answer it.",
  L30_good: "Good. Never answer your name in the dark.",
  L30_answered: "You answered. Now it knows where you are.",
  L31: "The third hive is told.",
  L32_before: "It's humming before you've told it.",
  L32: "That's your note.",
  L32_told: "The fourth hive is told.",
  L33: "The hive has gone quiet. It won't be told now.",
  L34: "One hive left, by the back door. Someone has already draped it in black.",
  L35: "III. Ring the bell",
  L36: "Her notebook is open on the kitchen table.",
  L38: "Those are your knocks.",
  L39: "Those are your times.",
  L40: "She's been writing you down all night.",
  L41_caption: "[the dead bell tolls your name]",
  L41: "The bell is ringing your name.",
  L42: "Tell the last hive who died.",
  L43: "Knock a name.",
  L43_tap: "Tap a name.",
  L44: "Who?",
  L44_hint: "Your name: ● ● ●● · Her knock: ▬ ● ● ▬",
  L45: "Or say nothing until first light.",
} as const;

/** GDD §5.5 line 37. Each appears only if it happened, in time order. Tokens: {t} {n} {note} {now}. */
export const NOTEBOOK = {
  name: "{t} — Knocking in the hall. {n} knocks. Not mine.",
  clock1: "{t} — The kitchen clock stopped by itself.",
  hum: "{t} — Somebody humming at the hives. Low, like a {note}.",
  hold: "{t} — Something pressing at the hives. Holding on.",
  scare1: "{t} — Three knocks at the back door. Nobody there.",
  notMe: "{t} — I heard it too. I don't think it was you.",
  hive3Failed: "{t} — It answered when I said its name.",
  final: "{now} — I know who it is. I'll tell them myself at first light.",
} as const;

export const FORGETTING =
  "The house has forgotten you. Nothing you did tonight was kept.";

export const ABOUT_CUSTOMS =
  "Telling the bees is a custom recorded across Britain, Ireland and Europe, still kept today. Stopping the clocks and the dead bell are British and Irish mourning customs. This game borrows them with respect.";

export type LineId = keyof typeof L;

export const CONTENT_NOTE =
  "This game is about death and mourning. It contains an implied death, grief, a dark house at night and unexplained knocking. There is no gore and no violence. With jump scares on, there are two sudden loud sounds. With them off, there are none, and the story is unchanged. You can leave at any time with Esc or the Leave button.";

export const MIC_EXPLAINER =
  "This game listens for knocks, hums and silence. Your browser will ask to use your microphone. Sound is analysed on this device as it happens. Nothing is recorded, stored or sent. If you'd rather not, or you're somewhere quiet, play with the space bar or by tapping the screen. Every part of the game works either way.";

export const TAP_EXPLAINER =
  "No microphone? That's fine. You'll knock, hum and keep still with the space bar or a tap: tap to knock, hold to hum, hands off to keep still.";

/** GDD §5.5 endings. `{t}` is the time; Swarm uses the time of the swarm, Unrung the session start time. */
export const ENDINGS = {
  told: {
    caption: "[the hive hums your note back to you]",
    lines: [
      "They know.",
      "In the morning she walks to the hives with the house key.",
      "She knocks your name. She tells them low.",
      "'The keeper's dead, but don't you go. I'll be a good keeper to you.'",
      "The bees stay.",
    ],
    label: "Ending 1 of 3: Told.",
  },
  swarm: {
    caption: "[the hum rises, then the hive empties, left to right]",
    lines: ["You told them she was dead.", "Bees believe what they're told."],
    log: "{t} — The bees have gone. I'll go after them.",
    label: "Ending 2 of 3: Swarm.",
  },
  unrung: {
    caption: "[the kitchen clock starts ticking]",
    lines: [
      "Nobody told them.",
      "The clocks start again. The house keeps counting.",
    ],
    log: "{t} — Knocking in the hall again.",
    label: "Ending 3 of 3: Unrung.",
  },
} as const;

/** GDD §5.6 captions. `{n}` is the knock or tap count, `{pattern}` the hive's dots. */
export const CAPTIONS = {
  clockTickLeft: "[a clock ticks, left]",
  clockTickCentre: "[a clock ticks, centre]",
  clockTickRight: "[a clock ticks, right]",
  clockStops: "[ticking stops]",
  chime: "[the hall clock chimes: long, short, short, long]",
  creak: "[a floorboard, somewhere behind]",
  yourKnock: "[you knock: {n}]",
  yourHum: "[you hum]",
  yourTap: "[you tap: {n}]",
  yourHold: "[you hold]",
  hiveWake: "[the hive knocks back: {pattern}]",
  hiveListening: "[the hive goes quiet, listening]",
  hiveAnswer: "[the hive hums, low]",
  hiveHumsNote: "[the hive hums your note]",
  hiveKnocksName: "[the hive knocks your name]",
  threeKnocks: "[three knocks, inside the house]",
  hiveLeaves: "[the hum thins, then stops]",
  deadBell: "[the dead bell tolls your name]",
  swarm: "[the hum rises, then the hive empties, left to right]",
  ambiguous: "[a sound in your room]",
} as const;

export type CaptionId = keyof typeof CAPTIONS;

// Title and tap-path copy from docs/ui-spec.md screens 1 and 4.
export const TITLE = {
  name: "Don't You Go",
  tagline: "Tell the bees before first light",
  blurb: "A short horror game about an old custom. About 15 minutes.",
  headphones: "Best with headphones",
} as const;

export const TAP_KEYS = [
  ["Knock", "tap Space or the screen"],
  ["Hum", "hold it down"],
  ["Keep still", "hands off"],
] as const;

// Mic check copy: GDD §5.8 steps 4 and 5, plus the 3 s no-level offer (Req 3.7).
export const MIC_CHECK = {
  heading: "Mic check",
  quiet:
    "Keep still for two seconds. The house is learning how quiet your room can be.",
  volume: "Set your volume so this is clear but not loud.",
  chimeAgain: "Play the chime again",
  knock: "Knock once.",
  heard: "Heard.",
  noLevel:
    "The house can't hear anything yet. If your microphone isn't working, you can play with taps instead.",
  taps: "Play with taps",
  continue: "Continue",
} as const;
