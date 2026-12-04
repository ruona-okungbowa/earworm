export type Verb = "Knock" | "Hum" | "Keep still";
const VERBS: readonly Verb[] = ["Knock", "Hum", "Keep still"];

export function VerbRule({ current }: { current: Verb }) {
  return (
    <div className="dyg-verbrule">
      {VERBS.map((v, i) => (
        <span key={v}>
          {i > 0 && " · "}
          <span aria-current={v === current}>{v}</span>
        </span>
      ))}
    </div>
  );
}
