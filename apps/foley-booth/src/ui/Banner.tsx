import type { LayerStore } from "../logic/index.js";
import { nameOf } from "../logic/index.js";
import type { Outcome } from "../runtime/index.js";

export type FollowUpLabel = "Play again" | "Redo take" | "Export again";

const n = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export interface BannerInfo {
  text: string;
  tone: "playback" | "muted" | "export";
  followUp: FollowUpLabel | null;
}

/** Req 14.10: the outcome line and its one-press follow-up. Export text comes from the booth message. */
export function bannerInfo(
  outcome: Outcome | null,
  store: LayerStore,
  message: string | null,
): BannerInfo | null {
  switch (outcome?.kind) {
    case "replayDone":
      return {
        text: `Playback complete · ${n(store.length, "layer")} · ${n(store.reduce((t, l) => t + l.hits.length, 0), "hit")} · timing as performed`,
        tone: "playback",
        followUp: "Play again",
      };
    case "passDone":
      return {
        text: `Take saved · ${nameOf(store, outcome.layerId)} · ${n(outcome.hits, "hit")}`,
        tone: "playback",
        followUp: "Play again",
      };
    case "passCancelled":
      return {
        text: `Pass cancelled · ${nameOf(store, outcome.layerId)} ${
          outcome.previousHits
            ? `keeps its previous take (${n(outcome.previousHits, "hit")})`
            : "has no previous take"
        }`,
        tone: "muted",
        followUp: "Redo take",
      };
    case "exported":
    case "exportStopped":
      return message
        ? {
            text: message,
            tone: outcome.kind === "exported" ? "export" : "muted",
            followUp: "Export again",
          }
        : null;
    default:
      return message ? { text: message, tone: "muted", followUp: null } : null;
  }
}

const TONE = {
  playback: "var(--fb-primary)",
  muted: "var(--fb-muted)",
  export: "#8db07a",
} as const;

export function Banner(p: { info: BannerInfo; onFollowUp(): void }) {
  return (
    <div className="console__banner">
      <span
        aria-hidden="true"
        className="console__banner-dot"
        style={{ background: TONE[p.info.tone] }}
      />
      <span role="status">{p.info.text}</span>
      <span style={{ flex: 1 }} />
      {p.info.followUp && (
        <button type="button" onClick={p.onFollowUp}>
          {p.info.followUp}
        </button>
      )}
    </div>
  );
}
