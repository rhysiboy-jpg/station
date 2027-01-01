/** Frame times in milliseconds, in words: how many a second, and how uneven they were. */
export function summary(took: number[]): string {
  if (took.length === 0) return "no frames drawn";
  const sorted = [...took].sort((a, b) => a - b);
  const at = (share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!;
  const usual = at(0.5);
  const total = took.reduce((sum, ms) => sum + ms, 0);
  const late = took.filter((ms) => ms > usual * 1.5).length;
  return `${((took.length * 1000) / total).toFixed(1)} frames a second; usually ${usual.toFixed(1)} ms, slowest 5% over ${at(0.95).toFixed(1)} ms, longest ${at(1).toFixed(1)} ms; ${late} of ${took.length} late`;
}
