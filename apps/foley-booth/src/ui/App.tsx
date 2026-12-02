import { useEffect, useRef, useState } from "react";
import {
  createBooth,
  createPlayback,
  createSetupKit,
  installStopHandlers,
  type Booth as BoothRuntime,
} from "../runtime/index.js";
import { Booth } from "./Booth.js";
import { Setup } from "./Setup.js";

export function App() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [booth, setBooth] = useState<BoothRuntime | null>(null);
  const pending = useRef<BoothRuntime | null>(null);

  useEffect(() => {
    if (!booth) return;
    return installStopHandlers(
      window,
      document,
      booth.stopAll,
      () => booth.getSnapshot().phase,
    );
  }, [booth]);

  if (!booth) {
    return (
      <main>
        <h1>Foley Booth</h1>
        <Setup
          onFirstPress={() => {
            // Created in the press handler so the AudioContext may start (autoplay rule).
            const kit = createSetupKit();
            void (kit.engine.context as AudioContext).resume?.();
            pending.current = createBooth({
              kit: {
                engine: kit.engine,
                gate: kit.gate,
                capture: kit.capture,
                // The Stage is the pointerTarget; it is mounted by the time a pass starts.
                createPlayback: () =>
                  createPlayback(kit, svgRef.current ?? document),
              },
            });
            return kit;
          }}
          onDone={(mode, message) => {
            const b = pending.current;
            if (!b) return;
            b.start(mode, message);
            setBooth(b);
          }}
        />
      </main>
    );
  }
  return <Booth booth={booth} svgRef={svgRef} />;
}
