export type StateKind = "listening" | "listeningSilence";

/** "The house is speaking." in the muted style while gated (Requirement 13.6). */
export function StateLine({
  speaking,
  kind,
}: {
  speaking: boolean;
  kind: StateKind;
}) {
  const text = speaking
    ? "The house is speaking."
    : kind === "listeningSilence"
      ? "Listening for silence"
      : "Listening";
  return (
    <p
      role="status"
      className={speaking ? "dyg-stateline dyg-stateline--gated" : "dyg-stateline"}
    >
      {text}
    </p>
  );
}
