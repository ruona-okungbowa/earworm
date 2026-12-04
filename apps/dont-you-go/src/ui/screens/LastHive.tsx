import { useEffect, useRef, useState } from "react";
import type { Ms, Pattern } from "@earworm/core";
import { L } from "../../story/script.js";
import { Prompt } from "../Prompt.js";
import { RhythmStrip } from "../RhythmStrip.js";
import "./screens.css";

/** Seconds left on the silence option. Counts only while the house is quiet, like the judge (Req 16.7). */
function Countdown({
  total,
  paused,
  now,
}: {
  total: number;
  paused: boolean;
  now: () => Ms;
}) {
  const [done, setDone] = useState(0);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const nowRef = useRef(now);
  nowRef.current = now;
  useEffect(() => {
    let last = nowRef.current();
    const id = setInterval(() => {
      const t = nowRef.current();
      if (!pausedRef.current) setDone((d) => d + (t - last) / 1000);
      last = t;
    }, 100);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(Math.ceil(total - done), 0);
  const r = 98;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="dyg-countdown"
      role="timer"
      aria-label={`${left} seconds of silence left`}
    >
      <svg width={210} height={210} aria-hidden="true">
        <circle cx={105} cy={105} r={r} className="dyg-countdown__track" />
        <circle
          cx={105}
          cy={105}
          r={r}
          className="dyg-countdown__arc"
          strokeDasharray={c}
          strokeDashoffset={c * Math.min(done / total, 1)}
          transform="rotate(-90 105 105)"
        />
      </svg>
      <span>
        {left} {left === 1 ? "second" : "seconds"}
      </span>
    </div>
  );
}

/**
 * Screen 28: "Tell the last hive who died." L42 to L45.
 * "Who?" replaces the knock prompt after an unclear try; both rhythms show after two (L44).
 * The countdown mounts with the silence option and restarts with each new final task (keyed by tries).
 */
export function LastHive({
  tap,
  unclearTries,
  countdownShown,
  seconds,
  speaking,
  name,
  gran,
  now,
}: {
  tap: boolean;
  unclearTries: number;
  countdownShown: boolean;
  seconds: number;
  speaking: boolean;
  name: Pattern;
  gran: Pattern;
  now: () => Ms;
}) {
  return (
    <>
      <Prompt aside={L.L42}>
        {unclearTries > 0 ? L.L44 : tap ? L.L43_tap : L.L43}
        {countdownShown && (
          <span className="dyg-prompt__aside dyg-prompt__or">{L.L45}</span>
        )}
      </Prompt>
      {unclearTries >= 2 && (
        <div className="dyg-rhythms">
          <figure>
            <figcaption>Your name</figcaption>
            <RhythmStrip pattern={name} label="Your name" inline />
          </figure>
          <figure>
            <figcaption>Her knock</figcaption>
            <RhythmStrip pattern={gran} label="Her knock" inline />
          </figure>
        </div>
      )}
      {countdownShown && (
        <Countdown
          key={unclearTries}
          total={seconds}
          paused={speaking}
          now={now}
        />
      )}
    </>
  );
}
