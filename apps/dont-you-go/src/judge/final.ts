import { match } from "@earworm/core";
import type { Pattern } from "@earworm/core";
import { THRESHOLDS } from "../progression.js";

export type FinalVerdict =
  | { kind: "told" }
  | { kind: "swarm" }
  | { kind: "unclear"; nameScore: number; granScore: number };

/** Pure: "told" if the reply matches the name, "swarm" if it matches Gran's knock; else unclear. */
export function judgeFinal(reply: Pattern, name: Pattern, gran: Pattern): FinalVerdict {
  const nameScore = match(name, reply).score;
  const granScore = match(gran, reply).score;
  const best = Math.max(nameScore, granScore);
  const other = Math.min(nameScore, granScore);
  if (best >= THRESHOLDS.finalMin && best - other >= THRESHOLDS.finalMargin) {
    return { kind: nameScore > granScore ? "told" : "swarm" };
  }
  return { kind: "unclear", nameScore, granScore };
}
