import type { Bed } from "../audio/bed.js";
import type { Director } from "./director.js";
import type { Session } from "./session.js";
import type { Ticker } from "./ticker.js";

/** Leave: everything stops at once, in parallel (Req 20.1). Errors are swallowed so one failure cannot keep the mic on. */
export function stopAll(parts: {
  session: Session;
  ticker: Ticker;
  bed: () => Bed | undefined;
}): Promise<unknown> {
  const { session, ticker, bed } = parts;
  ticker.stop();
  // Some kit stop() methods return void, others a promise.
  const quiet = (p: Promise<unknown> | void | undefined) =>
    Promise.resolve(p).catch(() => {});
  return Promise.all([
    quiet(session.capture.stop()),
    quiet(session.tap.stop()),
    quiet(session.synth.stop()),
    quiet(bed()?.stop()),
  ]);
}

interface Suspendable {
  suspend?(): Promise<void>;
  resume?(): Promise<void>;
}

/** Hidden tab: pause the game and the audio clock; visible again: resume (Req 20.3, 20.4). Returns the remover. */
export function watchVisibility(
  director: Pick<Director, "dispatch">,
  session: Session,
  doc: Document = document,
): () => void {
  // The kit's engine exposes the context as a base type; suspend/resume need the AudioContext.
  const ctx = session.engine.context as Suspendable;
  const on = () => {
    if (doc.hidden) {
      director.dispatch({ type: "HIDDEN" });
      void ctx.suspend?.()?.catch(() => {});
    } else {
      void ctx.resume?.()?.catch(() => {});
      director.dispatch({ type: "VISIBLE" });
    }
  };
  doc.addEventListener("visibilitychange", on);
  return () => doc.removeEventListener("visibilitychange", on);
}
