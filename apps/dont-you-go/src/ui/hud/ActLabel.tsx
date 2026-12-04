const ACTS = {
  1: ["ACT I", "STOP THE CLOCKS"],
  2: ["ACT II", "TELL THE BEES"],
  3: ["ACT III", "RING THE BELL"],
} as const;

export function ActLabel({ act }: { act: 1 | 2 | 3 }) {
  const [num, title] = ACTS[act];
  return (
    <div className="dyg-actlabel">
      <span>{num}</span>
      <hr />
      <span>{title}</span>
    </div>
  );
}
