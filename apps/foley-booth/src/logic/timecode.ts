/** `mm:ss.mmm`. Negative (count-in) and non-finite values show as zero; minutes may exceed 59. */
export function formatTimecode(ms: number): string {
  const t = Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  const p = (n: number, w: number) => String(n).padStart(w, "0");
  return `${p(Math.floor(t / 60000), 2)}:${p(Math.floor(t / 1000) % 60, 2)}.${p(t % 1000, 3)}`;
}
