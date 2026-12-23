// Heat: everything powered, and every crew member, warms its module. Each heat
// network's cooling loop carries heat to the radiators on it; a little heat
// also leaks through each connection between attached modules.
import {
  CREW,
  EQUIPMENT_TYPES,
  HEAT_LEAK_KW_PER_C,
  HEAT_RECOVERY_SECONDS,
  MODULE_TYPES,
  NOMINAL_TEMPERATURE,
  ORBITS,
} from "./content";
import { addLimits, FlowGraph, limitFlows, type ArcHandle } from "./flow";
import { fireHeatKw } from "./fire";
import { rememberedBy } from "./memo";
import { connectionLimitsOf, networksOf } from "./networks";
import { connectionsFor } from "./placement";
import { powerOf, type ConnectionFlow, type PowerReport } from "./power";
import type { ModuleId, PlacedModule, Station } from "./station";
import { SECONDS_PER_TICK } from "./time";

export interface ModuleHeat {
  /** °C. */
  temperature: number;
  /** kW made inside it: its power draw plus its crew. */
  made: number;
  /** kW the cooling loop is taking away. */
  removed: number;
  /** kW leaking out to attached modules (negative: leaking in). */
  leaked: number;
}

export interface HeatNetwork {
  moduleIds: ModuleId[];
  /** kW made on it. */
  load: number;
  /** kW its running radiators can reject. */
  capacity: number;
}

export interface HeatReport {
  modules: Record<ModuleId, ModuleHeat>;
  networks: HeatNetwork[];
  /** Every connection on a heat network, with the heat the loop carries through it. */
  connections: ConnectionFlow[];
}

const SOURCE = 0;
const SINK = 1;
/** Precision of the fair share search, as a fraction of what each module wants removed. */
const SHARE_PRECISION = 1e-4;
/** How many cuts the fair share search follows before falling back to a plain search (#216). */
const CUT_TRIES = 20;

const temperatureOf = (station: Station, id: ModuleId) => station.temperature[id] ?? NOMINAL_TEMPERATURE;

/** What a module's running radiators reject, scaled by the orbit type (#245): less in constant sunlight. */
function radiatorCapacity(module: PlacedModule, power: PowerReport, scale: number): number {
  const running = power.modules[module.id]?.running.hardpoints ?? [];
  return (
    scale *
    module.hardpoints.reduce(
      (sum, e, i) => sum + (e && running[i] ? ((EQUIPMENT_TYPES[e] as { rejects?: number }).rejects ?? 0) : 0),
      0,
    )
  );
}

/** What a network's shares were worked out from, and the shares. */
interface Shares {
  wants: number[];
  rejects: number[];
  shares: number[];
}
const sharesKept = rememberedBy<Station, { last?: Shares }>();
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/**
 * The heat flows for the coming tick. A loop with spare capacity takes all the
 * heat each module makes, plus a pull back towards the set point. A loop that
 * can't keep up takes the same share from every module, so the modules making
 * the most heat warm fastest and leak into their neighbours. Heat reaches the
 * radiators through connections with a capacity: modules behind a full connection share
 * what gets through, and the rest are cooled as before.
 *
 * Without `detail` the connections' flows are left out (an empty list): a
 * tick needs only what each module sheds.
 */
export function heatFlows(station: Station, power: PowerReport, detail = true, extra?: Readonly<Record<ModuleId, number>>): HeatReport {
  const modules: Record<ModuleId, ModuleHeat> = {};
  const byId = new Map(station.modules.map((m) => [m.id, m]));
  const racks = experimentHeat(station, power);

  for (const m of station.modules) {
    modules[m.id] = {
      temperature: temperatureOf(station, m.id),
      // A fire (#165) heats its module too.
      made: (power.modules[m.id]?.draw ?? 0) + (m.crew + (m.visitors ?? 0)) * CREW.heatKw + fireHeatKw(station, m.id) + (racks[m.id] ?? 0) + (extra?.[m.id] ?? 0),
      removed: 0,
      leaked: 0,
    };
  }

  const allConnections: ConnectionFlow[] = [];
  const networks = networksOf(station, "heat").map((network): HeatNetwork => {
    const members = network.moduleIds.map((id) => byId.get(id) as PlacedModule);
    const rejects = members.map((m) => radiatorCapacity(m, power, ORBITS[station.orbit].radiators));
    const capacity = rejects.reduce((sum, r) => sum + r, 0);
    const wants = members.map((m) => {
      const heat = modules[m.id] as ModuleHeat;
      const excess = Math.max(0, heat.temperature - NOMINAL_TEMPERATURE) * MODULE_TYPES[m.type].heatCapacity;
      return heat.made + excess / HEAT_RECOVERY_SECONDS;
    });
    const connections = connectionLimitsOf(station, network, "heat");
    const index = new Map(members.map((m, i) => [m.id, i + 2]));
    const nodeOf = (id: ModuleId) => index.get(id) as number;

    /** A loop graph taking `amounts[i]` from each module, with twoWays and radiators. */
    const build = (amounts: number[]) => {
      const graph = new FlowGraph(members.length + 2);
      const twoWays = addLimits(graph, connections, nodeOf);
      const takes = amounts.map((amount, i) => graph.addArc(SOURCE, i + 2, amount));
      rejects.forEach((r, i) => graph.addArc(i + 2, SINK, r));
      graph.augment(SOURCE, SINK);
      return { graph, twoWays, takes };
    };

    const removed = wants.map(() => 0);
    const total = wants.reduce((sum, w) => sum + Math.max(0, w), 0);
    if (connections.every((c) => c.capacity >= total)) {
      // No connection can bind (#184): each carries at most everything the
      // loop takes, so the radiators alone set one share for everyone.
      const share = Math.min(1, total > 0 ? capacity / total : 1);
      wants.forEach((w, i) => (removed[i] = w > 0 ? share * w : 0));
    } else {
      // The tick and the readings ask for the same shares (#265): the last search is kept, with what it was given.
      const kept = sharesKept(station, network.moduleIds.join(","), () => ({}));
      const search = () => {
        // One loop graph for every check, its takes set to the amounts tried (#184).
        const { graph, takes } = build(wants.map(() => 0));
        const tryAmounts = (amounts: number[], from?: Float64Array) => {
          graph.setFlows(from);
          amounts.forEach((a, i) => graph.setCapacity(takes[i] as ArcHandle, a));
          graph.augment(SOURCE, SINK);
          return takes.every((t) => graph.saturated(t));
        };

        // Progressive filling: raise everyone's share together; when someone can't
        // get more (a connection or radiator on their way is full), hold them there and
        // keep raising the rest.
        const fixed = wants.map((w) => w <= 0);
        let floor = 0;
        // The flows at `floor`'s share: a search for more starts from them, since a larger share only raises takes.
        let atFloor: Float64Array | undefined;
        while (fixed.some((f) => !f)) {
          const at = (share: number) => wants.map((w, i) => (fixed[i] ? (removed[i] as number) : share * w));
          const spare = capacity - removed.reduce((sum, r, i) => sum + (fixed[i] ? r : 0), 0);
          const open = wants.reduce((sum, w, i) => sum + (fixed[i] ? 0 : w), 0);
          /**
           * The largest share that fits, when `high` (just tried, and still in the graph) doesn't (#216). The most
           * that fits at `high` leaves a full cut, and the modules on the source side of it share what crosses it;
           * that cut sets the next share to try exactly. Repeated, this ends on the cut that binds, in a few tries
           * rather than a search to a precision that would leave a little room on a full cut.
           */
          const shareBehindCut = (high: number): { share: number; behind: Set<number>; flows: Float64Array | undefined } => {
            const fixedTotal = removed.reduce((sum, r, i) => sum + (fixed[i] ? r : 0), 0);
            for (let tries = 0; tries < CUT_TRIES; tries++) {
              const side = graph.reachable(SOURCE);
              let through = 0;
              let behind = 0;
              let beyond = 0;
              takes.forEach((t, i) => {
                through += graph.flow(t);
                if (fixed[i]) return;
                if (side.has(i + 2)) behind += wants[i] as number;
                else beyond += wants[i] as number;
              });
              if (behind <= 0) break;
              // Across the cut at share s: what crossed at `high`, less what the modules beyond it take less. All
              // the modules take fixedTotal + s * (behind + beyond); the two meet at:
              const next = Math.max(floor, (through - high * beyond - fixedTotal) / behind);
              if (!(next < high)) break;
              if (tryAmounts(at(next), atFloor)) return { share: next, behind: side, flows: graph.flows() };
              high = next;
            }
            // Rounding kept the cut from closing: search for the share instead, holding whoever is behind the cut.
            let low = floor;
            let atLow = atFloor;
            while (high - low > SHARE_PRECISION) {
              const mid = (low + high) / 2;
              if (tryAmounts(at(mid), atLow)) {
                low = mid;
                atLow = graph.flows();
              } else high = mid;
            }
            tryAmounts(at(high), atLow);
            const canGrow = graph.reaching(SINK);
            return { share: low, behind: new Set(members.map((_, i) => i + 2).filter((node) => !canGrow.has(node))), flows: atLow };
          };
          // Usually no connection binds and the radiators set the share for everyone.
          let share = Math.max(floor, Math.min(1, open > 0 ? spare / open : 1));
          // Who is held at the share found: those behind a full cut.
          let behindCut: Set<number> | undefined;
          const fits = tryAmounts(at(share), atFloor);
          // Solved from no flow and it fits: the graph holds just what solving these amounts afresh would give (#278).
          const fresh = fits && atFloor === undefined && solvingTwice === 0;
          if (!fits) {
            const found = shareBehindCut(share);
            share = found.share;
            behindCut = found.behind;
            atFloor = found.flows;
          }
          const amounts = at(share);
          amounts.forEach((a, i) => (removed[i] = a));
          if (share >= 1) break;
          if (!behindCut) {
            // Whoever can't push more on to a radiator is held at this share.
            if (!fresh) tryAmounts(amounts);
            atFloor = graph.flows();
            const canGrow = graph.reaching(SINK);
            behindCut = new Set(members.map((_, i) => i + 2).filter((node) => !canGrow.has(node)));
          }
          let held = 0;
          members.forEach((_, i) => {
            if (!fixed[i] && behindCut.has(i + 2)) {
              fixed[i] = true;
              held++;
            }
          });
          if (held === 0) break;
          floor = share;
        }
        return [...removed];
      };
      if (!kept.last || !same(kept.last.wants, wants) || !same(kept.last.rejects, rejects)) kept.last = { wants, rejects, shares: search() };
      kept.last.shares.forEach((r, i) => (removed[i] = r));
    }
    members.forEach((m, i) => {
      (modules[m.id] as ModuleHeat).removed = removed[i] as number;
    });

    const report = {
      moduleIds: network.moduleIds,
      load: members.reduce((sum, m) => sum + (modules[m.id] as ModuleHeat).made, 0),
      capacity,
    };
    // A tick needs only what each module sheds; the connections' flows are for the overlays and readouts.
    if (!detail) return report;

    // Report each connection's flow, and which connections keep heat from the radiators.
    const { graph, twoWays } = build(removed);
    const trial = graph.clone();
    let unmet = false;
    wants.forEach((w, i) => {
      if (w - (removed[i] as number) > SHARE_PRECISION * Math.max(1, w)) unmet = true;
    });
    wants.forEach((w, i) => trial.addArc(SOURCE, i + 2, Math.max(0, w - (removed[i] as number))));
    trial.augment(SOURCE, SINK);
    // Heat that still can't reach a radiator stops at a cut; connections on the cut are the limit.
    const reach = trial.reachable(SOURCE);
    for (const { onCut, ...c } of limitFlows(graph, connections, twoWays, nodeOf, reach)) {
      allConnections.push({ ...c, bottleneck: unmet && onCut });
    }
    return report;
  });

  for (const { a, b } of connectionsFor(station, "heat")) {
    const heatA = modules[a.moduleId] as ModuleHeat;
    const heatB = modules[b.moduleId] as ModuleHeat;
    const flow = HEAT_LEAK_KW_PER_C * (heatA.temperature - heatB.temperature);
    heatA.leaked += flow;
    heatB.leaked -= flow;
  }

  return { modules, networks, connections: allConnections };
}

/**
 * Extra heat from lab racks running a hot experiment (#200): a Breakthrough
 * programme's later steps. It counts while the rack is powered and the
 * experiment is still running in it.
 */
export function experimentHeat(station: Station, power: PowerReport): Record<ModuleId, number> {
  const out: Record<ModuleId, number> = {};
  for (const r of station.campaign?.contracts ?? []) {
    const kw = r.contract.experiment?.heatKw;
    const rack = r.experiment?.rack;
    if (!kw || !rack || r.experiment?.sending !== null) continue;
    if (power.modules[rack.moduleId]?.running.slots[rack.slot] !== true) continue;
    out[rack.moduleId] = (out[rack.moduleId] ?? 0) + kw;
  }
  return out;
}

/**
 * Whether a module's cooling keeps up with what it makes, and if not, the
 * full connection on its heat network that holds the heat back (#200), if one
 * does: the readout says where the heat can't get out.
 */
export function heatHeldBack(report: HeatReport, moduleId: ModuleId): { short: boolean; at: ConnectionFlow | null } {
  const heat = report.modules[moduleId];
  if (!heat) return { short: false, at: null };
  const short = heat.made - heat.removed > 0.05;
  if (!short) return { short, at: null };
  const network = report.networks.find((n) => n.moduleIds.includes(moduleId));
  const ids = new Set(network?.moduleIds ?? []);
  const cut = report.connections.filter((c) => c.bottleneck && ids.has(c.a) && ids.has(c.b));
  // The full connection nearest the module: one it sits on, if any. None: the radiators can't keep up.
  const at = cut.find((c) => c.a === moduleId || c.b === moduleId) ?? cut[0] ?? null;
  return { short, at };
}

/** Above 0, the fair share search solves a share that fits again before reading who is held, as before #278. */
let solvingTwice = 0;

/**
 * Runs `work` with the fair share search as it was before #278, solving a
 * share that fits a second time from no flow: for the test that the two
 * agree. Work it out on stations nothing has been remembered for (a copy).
 */
export function fairShareSolvingTwice<T>(work: () => T): T {
  solvingTwice++;
  try {
    return work();
  } finally {
    solvingTwice--;
  }
}

/** Current temperatures and heat flows for the station. */
export function heatOf(station: Station): HeatReport {
  return heatFlows(station, powerOf(station));
}

/** One tick of heating, cooling and leakage. */
export function stepHeat(station: Station, power: PowerReport): Pick<Station, "temperature"> {
  const report = heatFlows(station, power, false);
  const temperature: Record<ModuleId, number> = {};
  for (const m of station.modules) {
    const heat = report.modules[m.id] as ModuleHeat;
    const net = heat.made - heat.removed - heat.leaked;
    temperature[m.id] = heat.temperature + (net * SECONDS_PER_TICK) / MODULE_TYPES[m.type].heatCapacity;
  }
  return { temperature };
}
