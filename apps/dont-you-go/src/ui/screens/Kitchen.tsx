import { useEffect, useRef, useState } from "react";
import type { Ms } from "@earworm/core";
import { L } from "../../story/script.js";
import { Button } from "../Button.js";
import { OrnateBar } from "../hud/OrnateBar.js";
import { Panel } from "../Panel.js";
import { Prompt } from "../Prompt.js";
import "./screens.css";

/**
 * Kitchen clock (screen 11). The bar counts only while nothing pauses it (panel open or house speaking).
 * A new `phase` object means the machine restarted the 8 s after a break (L15); a new "not me" log entry shows L17.
 */
export function Kitchen({
  phase,
  seconds,
  tap,
  paused,
  notMeCount,
  now,
}: {
  phase: object;
  seconds: number;
  tap: boolean;
  paused: boolean;
  notMeCount: number;
  now: () => Ms;
}) {
  const [done, setDone] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const prevPhase = useRef(phase);
  const prevNotMe = useRef(notMeCount);

  useEffect(() => {
    if (prevPhase.current !== phase) {
      prevPhase.current = phase;
      setDone(0);
      setNote(L.L15);
    }
  }, [phase]);

  useEffect(() => {
    if (notMeCount > prevNotMe.current) setNote(L.L17);
    prevNotMe.current = notMeCount;
  }, [notMeCount]);

  // The caller passes a fresh closure each render; keep the latest one without restarting the interval.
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

  return (
    <>
      <Prompt aside={note ?? undefined}>{tap ? L.L13_tap : L.L13}</Prompt>
      <OrnateBar
        label={paused ? "Paused" : "Practice · no strikes yet"}
        done={done}
        total={seconds}
        gated={paused}
      />
    </>
  );
}

/** Clock stopped (screen 12): the player's real local time. */
export function ClockStopped({
  time,
  onContinue,
}: {
  time: string;
  onContinue: () => void;
}) {
  return (
    <>
      <div className="dyg-stopped">
        {L.L14.replace("{HH:MM}", time)}
        <small>The real time where you are.</small>
      </div>
      <div
        className="dyg-actions"
        style={{ position: "absolute", top: 600, left: 0, right: 0 }}
      >
        <Button onClick={onContinue}>Continue</Button>
      </div>
    </>
  );
}

/** "Was it you?" (screen 13). Neither answer costs anything. */
export function WasItYou({
  onAnswer,
}: {
  onAnswer: (itWasMe: boolean) => void;
}) {
  return (
    <Panel heading="Was it you?">
      <p>{L.L16}</p>
      <div className="dyg-actions">
        <Button onClick={() => onAnswer(true)}>{L.L16_me}</Button>
        <Button onClick={() => onAnswer(false)}>{L.L16_notMe}</Button>
      </div>
      <small style={{ display: "block", marginTop: 14, color: "var(--muted)" }}>
        Neither costs anything.
      </small>
    </Panel>
  );
}
