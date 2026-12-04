import { useEffect, useState, type ReactNode } from "react";

export const STAGE_W = 1440;
export const STAGE_H = 810;

const fit = (): number =>
  Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);

/** Fixed 1440 x 810 stage, scaled to the window. Art is background only; all words are live HTML on top. */
export function Stage(p: {
  art?: string | undefined;
  dim?: boolean;
  children: ReactNode;
}) {
  const [scale, setScale] = useState(fit);
  useEffect(() => {
    const on = () => setScale(fit());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return (
    <div
      className="dyg-stage"
      style={{
        transform: `translate(-50%, -50%) scale(${scale})`,
      }}
    >
      {/* A missing file leaves the dark --bg placeholder. */}
      {p.art && (
        <img
          className="dyg-stage__art"
          src={`/art/${p.art}.jpg`}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
      {p.dim && <div className="dyg-stage__dim" />}
      <div className="dyg-stage__ui">{p.children}</div>
    </div>
  );
}
