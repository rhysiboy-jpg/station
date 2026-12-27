// What the tests of how crew get about share: stations changed by hand, and watching everyone as time passes.
import { applyCommand, isSpacecraft, type Command, type PlacedModule, type Station } from "../sim";
import { createCrewMotion, type CrewBody, type CrewMotion } from "./crewMotion";

export const run = (station: Station, ...commands: Command[]): Station =>
  commands.reduce((s, c) => {
    const r = applyCommand(s, c);
    if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
    return r.station;
  }, station);
export const change = (s: Station, id: number, m: Partial<PlacedModule>): Station => ({ ...s, modules: s.modules.map((x) => (x.id === id ? { ...x, ...m } : x)) });
export const idOf = (s: Station, type: PlacedModule["type"]) => s.modules.find((m) => m.type === type)!.id;
export const following = (s: Station): CrewMotion => {
  const motion = createCrewMotion();
  motion.follow(s, false);
  return motion;
};
/** Lets time go by, looking at everyone every twentieth of a second. */
export const watch = (motion: CrewMotion, seconds: number, speed = 1, look: (bodies: CrewBody[], at: number) => void = () => {}): void => {
  for (let i = 1; i <= Math.round(seconds * 20); i++) {
    motion.pass(0.05, speed, false);
    look(motion.bodies(false), i / 20);
  }
};
export const headcounts = (s: Station) => Object.fromEntries(s.modules.filter((m) => m.crew > 0 && !isSpacecraft(m.type)).map((m) => [m.id, m.crew]));
