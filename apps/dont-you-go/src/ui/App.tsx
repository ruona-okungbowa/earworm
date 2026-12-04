import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { Director } from "../runtime/director.js";
import type { Session } from "../runtime/session.js";
import { startSessionClock } from "../runtime/session-clock.js";
import { BEATS } from "../progression.js";
import { L } from "../story/script.js";
import { Button } from "./Button.js";
import { Panel } from "./Panel.js";
import { AboutScreen, EndingScreen } from "./screens/Endings.js";
import { ActCard } from "./screens/ActCard.js";
import { ContentNote } from "./screens/ContentNote.js";
import { BackDoor, HiveLeaves, HiveStep, HiveTold } from "./screens/Hives.js";
import { ClockStopped, Kitchen, WasItYou } from "./screens/Kitchen.js";
import { HumNote, Intro, KnockName, NameStored } from "./screens/Prologue.js";
import { LastHive } from "./screens/LastHive.js";
import { pickGran } from "../plan.js";
import { Notebook } from "./screens/Notebook.js";
import { canUseMic } from "@earworm/browser";
import { MicCheckScreen } from "./screens/MicCheckScreen.js";
import { MicExplainer } from "./screens/MicExplainer.js";
import { TapExplainer } from "./screens/TapExplainer.js";
import { Title } from "./screens/Title.js";
import { TopNav } from "./screens/TopNav.js";
import { Stage } from "./Stage.js";
import { ActLabel } from "./hud/ActLabel.js";
import { CandleTimer } from "./hud/CandleTimer.js";
import { HiveRow } from "./hud/HiveRow.js";
import { MicMeter } from "./hud/MicMeter.js";
import { CaptionBar } from "./hud/CaptionBar.js";
import { Pulses } from "./hud/Pulses.js";
import { StateLine } from "./hud/StateLine.js";
import type { StateKind } from "./hud/StateLine.js";
import { StatusLine } from "./hud/StatusLine.js";
import { VerbRule } from "./hud/VerbRule.js";
import type { Verb } from "./hud/VerbRule.js";

const hiveSteps = BEATS.filter((b) => b.kind === "hive");
const kitchenSeconds = BEATS.find((b) => b.kind === "clock")?.seconds ?? 8;
const lastBeat = BEATS.find((b) => b.kind === "last");
const lastSilenceSeconds =
  lastBeat?.kind === "last" ? lastBeat.silenceSeconds : 20;
const actTitle = (line: string) => line.replace(/^[IV]+\.\s*/, "");

/** Phase router. shortcut: bare screens for the slice; tasks 4.2 to 4.5 add the HUD and the real screens. */
export function App({
  director,
  session,
  onBackToTitle,
}: {
  director: Director;
  session: Session;
  onBackToTitle: () => void;
}) {
  const { state, caption, speaking, pulses } = useSyncExternalStore(
    director.subscribe,
    director.getSnapshot,
  );
  const send = director.dispatch;
  const phase = state.phase;

  // Esc = Leave, on every screen.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") send({ type: "LEAVE" });
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [send]);

  const chooseTaps = () => {
    // Inside the click so the browser lets the AudioContext start.
    void (session.engine.context as AudioContext).resume?.();
    void session.tap.start();
    const clock = startSessionClock(session.engine);
    send({
      type: "MODE_CHOSEN",
      mode: "tap",
      seed: clock.seed,
      atMs: session.engine.now(),
    });
  };

  // Only on the click: this is the one place capture.start() is called (Req 3.1).
  const startMic = async () => {
    if (!canUseMic()) return chooseTaps();
    try {
      await (session.engine.context as AudioContext).resume?.();
      await session.capture.start({ detectors: session.detectors });
    } catch {
      // permission-denied, no-device, resume failure: quiet fallback, no error styling (Req 3.2).
      return chooseTaps();
    }
    send({
      type: "MODE_CHOSEN",
      mode: "mic",
      seed: startSessionClock(session.engine).seed,
      atMs: session.engine.now(),
    });
  };

  // From the mic check: release the mic and carry on with taps.
  const leaveMic = () => {
    void session.capture.stop();
    send({ type: "MIC_DENIED" });
  };

  let verb: Verb = "Knock";
  let stateKind: StateKind = "listening";
  let art = "title";
  let dim = false;
  let body: ReactNode = null;
  switch (phase.kind) {
    case "title":
      body = <Title onBegin={() => send({ type: "BEGIN" })} />;
      break;
    case "contentNote":
      art = "hum";
      dim = true;
      body = (
        <ContentNote
          onChoose={(scares) => send({ type: "SCARE_CHOSEN", scares })}
        />
      );
      break;
    case "micExplainer":
      art = "name";
      dim = true;
      body = (
        <MicExplainer onUseMic={() => void startMic()} onUseTaps={chooseTaps} />
      );
      break;
    case "tapPath":
      art = "name";
      dim = true;
      body = <TapExplainer onContinue={() => send({ type: "CONTINUE" })} />;
      break;
    case "micCheck":
      art = "name";
      dim = true;
      body = (
        <MicCheckScreen
          session={session}
          onContinue={() => send({ type: "CONTINUE" })}
          onTaps={() => {
            void session.tap.start();
            leaveMic();
          }}
          onSourceChange={leaveMic}
        />
      );
      break;
    case "intro":
      art = "hum";
      dim = true;
      body = <Intro onContinue={() => send({ type: "CONTINUE" })} />;
      break;
    case "humNote":
      art = "hum";
      body = <HumNote attempts={phase.attempts} tap={state.mode !== "mic"} />;
      break;
    case "knockName":
      art = "name";
      body = (
        <KnockName
          attempts={phase.attempts}
          tap={state.mode !== "mic"}
          input={director.input}
        />
      );
      break;
    case "nameStored":
      art = "name";
      body = (
        <NameStored
          name={state.name ?? []}
          onContinue={() => send({ type: "CONTINUE" })}
        />
      );
      break;
    case "actCard":
      art =
        phase.act === 1 ? "kitchen" : phase.act === 2 ? "garden" : "notebook";
      dim = true;
      body = (
        <ActCard
          act={phase.act}
          heading={actTitle(
            phase.act === 1 ? L.L11 : phase.act === 2 ? L.L22 : L.L35,
          )}
          line={
            phase.act === 1
              ? L.L12
              : phase.act === 3
                ? L.L36
                : state.mode === "mic"
                  ? L.L23
                  : L.L23_tap
          }
          onContinue={() => send({ type: "CONTINUE" })}
        />
      );
      break;
    case "hive": {
      art = "garden";
      const spec = hiveSteps[state.hiveIx]?.steps[phase.step];
      const step = spec?.kind;
      verb =
        step === "tell" ? "Hum" : step === "still" ? "Keep still" : "Knock";
      stateKind = step === "still" ? "listeningSilence" : "listening";
      body = (
        <HiveStep
          hiveIx={state.hiveIx}
          step={spec}
          prev={hiveSteps[state.hiveIx]?.steps[phase.step - 1]}
          log={state.log}
          hearAgainUsed={state.task.hearAgainUsed}
          speaking={speaking}
          onHearAgain={() => send({ type: "HEAR_AGAIN" })}
        />
      );
      break;
    }
    case "hiveTold":
      art = "garden";
      body = (
        <HiveTold
          hiveIx={state.hiveIx}
          onContinue={() => send({ type: "CONTINUE" })}
        />
      );
      break;
    case "kitchen":
      art = state.askingWasItYou ? "bedroom" : "kitchen";
      stateKind = "listeningSilence";
      verb = "Keep still";
      body = (
        <>
          <Kitchen
            phase={phase}
            seconds={kitchenSeconds}
            tap={state.mode !== "mic"}
            paused={state.askingWasItYou || speaking}
            notMeCount={state.log.filter((e) => e.type === "not-me").length}
            now={() => session.engine.now()}
          />
          {state.askingWasItYou && (
            <WasItYou
              onAnswer={(itWasMe) =>
                send({
                  type: "WAS_IT_YOU",
                  itWasMe,
                  atMs: session.engine.now(),
                })
              }
            />
          )}
        </>
      );
      break;
    case "clockStopped":
      art = "kitchen";
      body = (
        <ClockStopped
          time={director.formatClock(phase.atMs)}
          onContinue={() => send({ type: "CONTINUE" })}
        />
      );
      break;
    case "backDoor":
      art = "backdoor";
      body = <BackDoor onContinue={() => send({ type: "CONTINUE" })} />;
      break;
    case "hiveLeaves":
      art = "garden";
      body = <HiveLeaves onContinue={() => send({ type: "CONTINUE" })} />;
      break;
    case "notebook":
      art = "notebook";
      dim = true;
      body = (
        <Notebook
          log={state.log}
          mode={state.mode === "mic" ? "mic" : "tap"}
          fmt={director.formatClock}
          now={() => session.engine.now()}
          onContinue={() => send({ type: "CONTINUE" })}
        />
      );
      break;
    case "lastHive":
      art = "climax";
      stateKind = state.countdownShown ? "listeningSilence" : "listening";
      body = (
        <LastHive
          tap={state.mode !== "mic"}
          unclearTries={state.task.unclearTries}
          countdownShown={state.countdownShown}
          seconds={lastSilenceSeconds}
          speaking={speaking}
          name={state.name ?? []}
          gran={
            state.plan && state.name ? pickGran(state.plan, state.name) : []
          }
          now={() => session.engine.now()}
        />
      );
      break;
    case "ending":
      art =
        phase.ending === "told"
          ? "told"
          : phase.ending === "swarm"
            ? "swarm"
            : "kitchen";
      dim = phase.ending === "unrung";
      body = (
        <EndingScreen
          ending={phase.ending}
          found={state.endingsFound}
          time={director.formatClock(
            phase.ending === "unrung" ? 0 : session.engine.now(),
          )}
          caption={caption}
          onReturn={() => send({ type: "RETURN_LAST_HIVE" })}
          onBeginAgain={() =>
            send({
              type: "BEGIN_AGAIN",
              seed: startSessionClock(session.engine).seed,
            })
          }
          onAbout={() => send({ type: "ABOUT" })}
        />
      );
      break;
    case "about":
      art = "notebook";
      dim = true;
      body = <AboutScreen onBack={() => send({ type: "BACK" })} />;
      break;
    case "left":
      art = "";
      body = (
        <Panel heading="You've left the house.">
          <p>The microphone is off. All sound has stopped.</p>
          <div className="dyg-actions">
            <Button onClick={onBackToTitle}>Back to the title</Button>
          </div>
        </Panel>
      );
      break;
  }

  return (
    <Stage art={art || undefined} dim={dim}>
      {body}
      {phase.kind !== "left" && <Pulses pulses={pulses} />}
      {(phase.kind === "hive" ||
        phase.kind === "kitchen" ||
        phase.kind === "clockStopped" ||
        phase.kind === "hiveTold" ||
        phase.kind === "hiveLeaves" ||
        phase.kind === "backDoor" ||
        phase.kind === "lastHive") && (
        <>
          <CandleTimer candleMs={state.candleMs} input={director.input} />
          <ActLabel
            act={
              phase.kind === "kitchen" || phase.kind === "clockStopped"
                ? 1
                : phase.kind === "lastHive"
                  ? 3
                  : 2
            }
          />
          <HiveRow
            hives={state.hives}
            current={
              phase.kind === "kitchen" || phase.kind === "clockStopped"
                ? null
                : state.hiveIx
            }
            strikes={state.strikes}
          />
          <StatusLine hives={state.hives} candleMs={state.candleMs} />
          <CaptionBar caption={caption} />
          <VerbRule current={verb} />
          <StateLine speaking={speaking} kind={stateKind} />
        </>
      )}
      {state.mode === "mic" &&
        (phase.kind === "humNote" || phase.kind === "knockName") && (
          <MicMeter input={director.input} />
        )}
      {phase.kind !== "left" && (
        <TopNav onLeave={() => send({ type: "LEAVE" })} />
      )}
    </Stage>
  );
}
