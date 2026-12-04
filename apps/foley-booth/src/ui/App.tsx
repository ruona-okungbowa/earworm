import { useEffect, useRef, useState } from "react";
import {
  createBooth,
  createPlayback,
  createSetupKit,
  createVoicePreviewer,
  installStopHandlers,
  type Booth as BoothRuntime,
} from "../runtime/index.js";
import { ConsoleView } from "./ConsoleView.js";
import { isNarrow } from "./narrow.js";
import { StartDialog, type StartPicture } from "./StartDialog.js";

interface Session {
  booth: BoothRuntime;
  previewer: ReturnType<typeof createVoicePreviewer>;
  picture: StartPicture;
}

export function App() {
  const svgRef = useRef<SVGSVGElement>(null);
  const tapZoneRef = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState<Session | null>(null);
  const pending = useRef<Omit<Session, "picture"> | null>(null);
  const booth = session?.booth;

  useEffect(() => {
    if (!booth) return;
    return installStopHandlers(
      window,
      document,
      booth.stopAll,
      () => booth.getSnapshot().phase,
    );
  }, [booth]);

  useEffect(() => session?.previewer.stop, [session]);

  if (!session) {
    return (
      <main className="console">
        {/* The booth does not exist until the first press, so the console behind the dialog is a static, inert shell in the same region order. */}
        <div className="console__bar">
          <h1>Foley Booth</h1>
        </div>
        <div className="console__top" aria-hidden="true">
          <section aria-label="Viewer" />
          <aside aria-label="Layer inspector" />
        </div>
        <div className="console__timeline" aria-hidden="true" />
        <div className="console__ghost-status" aria-hidden="true" />
        <StartDialog
          onFirstPress={() => {
            // Created in the press handler so the AudioContext may start (autoplay rule).
            const kit = createSetupKit();
            void (kit.engine.context as AudioContext).resume?.();
            pending.current = {
              booth: createBooth({
                kit: {
                  engine: kit.engine,
                  gate: kit.gate,
                  capture: kit.capture,
                  // The Stage is the pointerTarget; it is mounted by the time a pass starts.
                  // Below 600px the phone layout swaps in, so the target is the wrapper around the picture and "Tap here to hit" (never Stop).
                  createPlayback: () =>
                    createPlayback(
                      kit,
                      (isNarrow() ? tapZoneRef.current : svgRef.current) ??
                        document,
                    ),
                },
              }),
              previewer: createVoicePreviewer(kit),
            };
            return kit;
          }}
          onDone={(mode, picture, message) => {
            const s = pending.current;
            if (!s) return;
            s.booth.start(mode, message);
            setSession({ ...s, picture });
          }}
        />
      </main>
    );
  }
  return (
    <ConsoleView
      booth={session.booth}
      svgRef={svgRef}
      tapZoneRef={tapZoneRef}
      previewer={session.previewer}
      chooseVideoOnMount={session.picture === "video"}
    />
  );
}
