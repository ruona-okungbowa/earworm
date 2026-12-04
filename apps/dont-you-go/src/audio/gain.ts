// Pure gain math (Requirements 1.5, 1.6, 22.6). No clock, no audio nodes.

export type CueClass = "normal" | "scare";

export const GAIN_CAP = { normal: 0.35, scareOn: 0.5, scareOff: 0.07 } as const;

/** min(max(requested, 0), cap) * clamp(master, 0, 1). */
export function clampGain(requested: number, cls: CueClass, scaresOn: boolean, master: number): number {
  const cap = cls === "normal" ? GAIN_CAP.normal : scaresOn ? GAIN_CAP.scareOn : GAIN_CAP.scareOff;
  const m = Math.min(Math.max(Number.isFinite(master) ? master : 0, 0), 1);
  const r = Number.isFinite(requested) ? requested : 0;
  return Math.min(Math.max(r, 0), cap) * m;
}
