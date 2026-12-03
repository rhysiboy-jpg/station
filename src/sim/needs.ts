// What an offer needs of the station (#124): its holds, goals and experiment
// as a short list, each ticked or crossed against the station as it is now.
// Holds bring their own need through the hold kinds table, so a new kind of
// hold brings its need with it.
import { holdNeed, holdReading, warmestOf } from "./challenge";
import type { Contract } from "./content";
import { powerReport, type PowerReport } from "./power";
import type { Station } from "./station";

/** One thing an offer asks of the station, and whether the station meets it now. */
export interface Need {
  text: string;
  met: boolean;
}

/** An offer's needs, in order: its experiment's, then its holds', then its goals'. */
export function offerNeeds(station: Station, contract: Contract, power: PowerReport = powerReport(station, false)): Need[] {
  const needs: Need[] = [];
  const experiment = contract.experiment;
  if (experiment) {
    const labs = station.modules.filter((m) => m.type === "lab" && !m.attachment);
    const lab = warmestOf(station, "lab");
    needs.push(
      { text: "a lab", met: labs.length > 0 },
      { text: "a lab rack in it", met: labs.some((m) => m.slots.includes("lab-rack")) },
      { text: `the lab at ${experiment.minC}–${experiment.maxC} °C`, met: lab >= experiment.minC && lab <= experiment.maxC },
    );
  }
  for (const hold of contract.holds) needs.push({ text: holdNeed(hold), met: holdReading(station, hold, power).met });
  for (const goal of contract.goals) {
    const antennas = holdReading(station, { kind: "fitted", equipment: "antenna", atLeast: 1 }, power);
    needs.push({ text: `an antenna to send ${goal.atLeast} GB`, met: antennas.met });
  }
  return needs;
}

/** Each of these offers' needs, the station's power read once for all of them. */
export function offersNeeds(station: Station, contracts: Contract[]): Need[][] {
  const power = powerReport(station, false);
  return contracts.map((k) => offerNeeds(station, k, power));
}
