// What an offer needs of the station (#124): its holds, goals and experiment
// as a short list, each ticked or crossed against the station as it is now.
// Holds bring their own need through the hold kinds table, so a new kind of
// hold brings its need with it.
import { holdNeed, holdReading, warmestOf } from "./challenge";
import { heatFlows } from "./heat";
import { LAUNCH_VEHICLES, MODULE_COSTS, MODULE_TYPES, type Contract, type ModuleTypeId } from "./content";
import { freeDockingPorts } from "./docking";
import { powerReport, type PowerReport } from "./power";
import { bedsOf, peopleOf, type Station } from "./station";

/** One thing an offer asks of the station, and whether the station meets it now. */
export interface Need {
  text: string;
  met: boolean;
  /**
   * An unmet need a known purchase would meet (#147): what it is, what it
   * costs launched, and how many contracts like this one pay it back.
   */
  payback?: { purchase: string; price: number; contracts: number };
}

/** What a module costs, launched on a module carrier. */
const launchedPrice = (type: ModuleTypeId) => MODULE_COSTS[type].price + LAUNCH_VEHICLES["module-carrier"].price;

/** An unmet need's payback: the purchase that meets it, and how many of these contracts would pay for it. */
function payback(contract: Contract, type: ModuleTypeId): NonNullable<Need["payback"]> {
  const price = launchedPrice(type);
  return { purchase: `a ${MODULE_TYPES[type].name.toLowerCase()}`, price, contracts: Math.ceil(price / Math.max(0.5, contract.reward.money)) };
}

/**
 * Whether a module's cooling could take this much more heat away, with
 * everything on the station running (#200): judged at the heaviest load, not
 * at a quiet moment such as eclipse, when shed equipment makes less heat.
 */
function carries(station: Station, power: PowerReport, moduleId: number, kw: number): boolean {
  const extra: Record<number, number> = { [moduleId]: kw };
  for (const m of station.modules) {
    const p = power.modules[m.id];
    if (p) extra[m.id] = (extra[m.id] ?? 0) + Math.max(0, p.demand - p.draw);
  }
  const heat = heatFlows(station, power, false, extra).modules[moduleId];
  return !!heat && heat.made - heat.removed <= 0.05;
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
    // A hot experiment (#200): some lab must be able to carry its rack's extra heat to the radiators.
    if (experiment.heatKw) needs.push({ text: `cooling for ${experiment.heatKw} kW more at the lab: its rack runs hot`, met: labs.some((m) => carries(station, power, m.id, experiment.heatKw ?? 0)) });
  }
  const host = contract.host;
  if (host?.kind === "visitors") {
    // Visitors need a port for their capsule and a bed each, beside the crew's (#147).
    const ports = freeDockingPorts(station) >= 1;
    const spare = bedsOf(station.modules) - peopleOf(station.modules);
    needs.push(
      { text: "a free docking port for their capsule", met: ports, ...(ports ? {} : { payback: payback(contract, "docking-node") }) },
      { text: `${host.visitors} spare ${host.visitors === 1 ? "bed" : "beds"} for the visitors`, met: spare >= host.visitors, ...(spare >= host.visitors ? {} : { payback: payback(contract, "habitat") }) },
    );
  }
  for (const hold of contract.holds) {
    // A visitors contract's bed hold is the spare beds above.
    if (host?.kind === "visitors" && hold.kind === "housed") continue;
    const met = holdReading(station, hold, power).met;
    // A payload needs a free port, which a docking node would add.
    const port = host?.kind === "payload" && hold.kind === "payloadPowered" && !met;
    needs.push({ text: holdNeed(hold), met, ...(port ? { payback: payback(contract, "docking-node") } : {}) });
  }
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
