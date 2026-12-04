import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Bed } from "../audio/bed.js";
import { createBed } from "../audio/bed.js";
import { createDirector } from "../runtime/director.js";
import { createSession } from "../runtime/session.js";
import { stopAll, watchVisibility } from "../runtime/stop.js";
import { createTicker } from "../runtime/ticker.js";
import { App } from "./App.js";
import "./tokens.css";
import "./shell.css";
import "./hud/hud.css";

/** One play-through. Synth and TapSource are final once stopped, so each run builds its own. */
function build(rootEl: HTMLElement) {
  // The AudioContext is lazy, so nothing starts before the first click.
  const session = createSession(undefined, rootEl);
  const ticker = createTicker(session.engine);
  let bed: Bed | undefined;
  const director = createDirector({
    session,
    ticker,
    bed: () => (bed ??= createBed(session.engine.context)),
    onStopAll: () => void stopAll({ session, ticker, bed: () => bed }),
  });
  const unwatch = watchVisibility(director, session);
  return { session, director, unwatch };
}

function Game({ rootEl }: { rootEl: HTMLElement }) {
  const [run, setRun] = useState(() => build(rootEl));
  return (
    <App
      director={run.director}
      session={run.session}
      onBackToTitle={() => {
        run.unwatch();
        run.director.dispose();
        // Release the old context; Leave already stopped everything using it.
        void (run.session.engine.context as AudioContext).close?.();
        setRun(build(rootEl));
      }}
    />
  );
}

const rootEl = document.getElementById("root");
if (rootEl) createRoot(rootEl).render(<Game rootEl={rootEl} />);
