---
inclusion: fileMatch
fileMatchPattern: "apps/dont-you-go/**"
---

# DON'T YOU GO rules

## Fairness and input

- Never fake detection: every judged outcome comes from a kit event.
- Every input has a tap equivalent: knock = tap, hum = hold, silence = hands off. No mechanic depends on which note is sung.
- All mic events go through `gate.wrap(capture)`, all taps through `gate.wrap(tap)`. Gate tail 250 ms.
- Thresholds are the same in every beat (GDD §5.9): knock accept ≥ 0.60 with count ±1, ambiguous 0.40–0.59, fail < 0.40; hum voiced ≥ 0.8 × N, ≤ 300 cents octave-folded; final choice ≥ 0.55 with margin ≥ 0.10.
- Ambiguous replies replay the target for free, at most twice. The first silence break under 250 ms asks "Was it you?" and never costs a strike. Strikes are off until the second clock.
- Silence timers pause while the house is speaking (gated) and show that state.

## Story and sound

- Story text lives only in `src/story/script.ts`, copied word for word from GDD §5.5.
- Beat data lives only in `src/progression.ts` (GDD §5.2a).
- Every scheduled sound and every detected input shows a caption (GDD §5.6 table) and a pulse.
- Cues over listening windows are gated, ≤ 400 ms long, with gaps ≥ 600 ms. The bed is ungated, with no transients and nothing pitched above 80 Hz.
- All playback goes through `play()`, which clamps gain ≤ 0.35 × master (0.5 for scares). With scares off, every peak ≤ −20 dBFS.

## UI

- Follow #[[file:docs/ui-spec.md]] exactly: tokens, fonts, component specs, screen layouts.
- Art in `public/art/` is background only. Every word, button, meter and icon is live HTML/SVG on top.
- Gold `#C98A3A` only for flame, your dots, told skeps, strike slashes and progress fills.
- Real buttons, 44 px targets, visible focus, captions ≥ 20 px, reduced-motion support.
- Esc or Leave stops capture, tap and synth within 100 ms and shows the Left screen. Hidden tabs pause.
- No `fetch`, no `localStorage`/`sessionStorage`/IndexedDB, no analytics.
