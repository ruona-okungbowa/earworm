import { match } from "@earworm/core";
import type { MatchResult, Pattern } from "@earworm/core";

export type KnockVerdict = "accept" | "ambiguous" | "fail";

import { THRESHOLDS } from "../progression.js";

const ACCEPT = THRESHOLDS.knockAccept;
const AMBIGUOUS = THRESHOLDS.knockAmbiguous;
const MAX_COUNT_ERROR = THRESHOLDS.maxCountError;
const AMBIGUOUS_REPLAYS = THRESHOLDS.ambiguousReplays;

/** Pure: scores a reply against the target. A third ambiguous result becomes a fail. */
export function judgeKnock(
  target: Pattern,
  reply: Pattern,
  replaysUsed: number,
): { verdict: KnockVerdict; result: MatchResult } {
  const result = match(target, reply);
  const { score, missed, extra } = result;
  let verdict: KnockVerdict;
  if (score >= ACCEPT && missed + extra <= MAX_COUNT_ERROR) verdict = "accept";
  else if (score < AMBIGUOUS) verdict = "fail";
  else verdict = replaysUsed >= AMBIGUOUS_REPLAYS ? "fail" : "ambiguous";
  return { verdict, result };
}
