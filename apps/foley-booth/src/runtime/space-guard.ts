export interface SpaceGuard {
  /** Install at count-in start. No-op if already installed. */
  on(): void;
  /** Remove on the first Space keyup after the pass ends or stops. No-op if not installed. */
  release(): void;
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

/**
 * Stops Space from clicking a focused button while it is a tap. It only calls
 * preventDefault, so the tap source still sees the event.
 */
export function createSpaceGuard(win: Window): SpaceGuard {
  let installed = false;
  let releasing = false;

  const block = (e: KeyboardEvent): void => {
    if (e.code !== "Space" || isEditable(e.target)) return;
    e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    block(e);
    // The keyup of the Space that ended the pass is still blocked, then the guard goes.
    if (releasing && e.code === "Space") remove();
  };
  const remove = (): void => {
    win.removeEventListener("keydown", block, true);
    win.removeEventListener("keyup", onKeyUp, true);
    installed = false;
    releasing = false;
  };

  return {
    on() {
      releasing = false;
      if (installed) return;
      installed = true;
      win.addEventListener("keydown", block, true);
      win.addEventListener("keyup", onKeyUp, true);
    },
    release() {
      if (installed) releasing = true;
    },
  };
}
