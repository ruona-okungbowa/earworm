---
inclusion: fileMatch
fileMatchPattern: apps/foley-booth/**
---

# Foley Booth

## Rules

- Timing follows the performer and is never quantised, snapped or nudged.
- Latency is applied once, by the capture pipeline.
- Every input has a tap equivalent, and every sound has a Caption and a Pulse.
- Scene and voice data stay in the app (src/story/).
- The Audio_Clock is the single source of truth. The built-in scene is drawn from it. An imported video is resynced to it; hits are never moved to match the picture.
- Changing a layer's voice, adding or deleting a layer, and every export format keep each hit's clip time exactly.
- No network requests and no storage API. The microphone is analysed, never recorded.
- An imported video is read from a local file and never uploaded. Exported files are created on the device and handed to the browser as a download.
- Up to 8 layers; every sound is synthesised through synth.registerVoice and synth.schedule. No sample libraries.
- No change under packages/ and no new dependency.
