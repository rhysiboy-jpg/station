/**
 * Whether the power and cooling solvers read a solve they have again, rather than work it out afresh (#264, #278).
 * Always so in the game: tests turn it off (solving.testkit.ts), to show that the answers are the same.
 */
export const solving = { reuse: true };
