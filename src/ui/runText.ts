// The self-sufficient run in words (#242), for the launch planner.

/** What booking supplies would do to the run: counted orbits lost, or a run not started yet that would be. */
export function runWarningFor(orbits: number | undefined, needed: number): string {
  if (orbits === undefined) return `This launch carries supplies: once the self-sufficient run has begun, supplies from Earth start it again from zero.`;
  const n = Math.floor(orbits);
  return `This launch carries supplies: when it lifts off, the self-sufficient run goes back to zero (${n} of ${needed} orbits so far). Crew, modules and equipment alone don't.`;
}
