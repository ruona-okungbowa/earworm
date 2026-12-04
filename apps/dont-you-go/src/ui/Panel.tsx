import type { ReactNode } from "react";

export function Panel(p: { heading: string; children: ReactNode }) {
  return (
    <section className="dyg-panel" aria-label={p.heading}>
      <h2>{p.heading}</h2>
      {p.children}
    </section>
  );
}
