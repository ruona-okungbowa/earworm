import "../screens/screens.css";

/** UI spec OrnateBar: gated = dashed muted fill. */
export function OrnateBar({
  label,
  done,
  total,
  gated,
}: {
  label: string;
  done: number;
  total: number;
  gated: boolean;
}) {
  return (
    <div className={gated ? "dyg-ornate dyg-ornate--gated" : "dyg-ornate"}>
      <div
        className="dyg-ornate__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.floor(done)}
      >
        <div
          className="dyg-ornate__fill"
          style={{ width: `${(100 * Math.min(done, total)) / total}%` }}
        />
      </div>
      <div className="dyg-ornate__row">
        <span>{label}</span>
        <span>
          {Math.floor(done)} of {total} s
        </span>
      </div>
    </div>
  );
}
