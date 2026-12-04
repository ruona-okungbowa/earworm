import type { ReactNode } from "react";

export function Prompt(p: { aside?: string | undefined; children: ReactNode }) {
  return (
    <div className="dyg-prompt">
      {p.aside && <span className="dyg-prompt__aside">{p.aside}</span>}
      {p.children}
    </div>
  );
}
