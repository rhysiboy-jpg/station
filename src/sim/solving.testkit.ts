import { solving } from "./solving";

/**
 * Runs `work` with the solvers working every solve out afresh: power shed one item a try, as before #264, and a
 * share of cooling that fits solved a second time, as before #278. For the tests that this gives the same answers:
 * work it out on stations nothing has been remembered for (a copy), or it reads the fast ones.
 */
export function solvingAfresh<T>(work: () => T): T {
  solving.reuse = false;
  try {
    return work();
  } finally {
    solving.reuse = true;
  }
}
