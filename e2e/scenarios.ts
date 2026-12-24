// Named game states for the browser tests (#109): built in the sim, then
// loaded into the page with `load`. A test says which it wants by name.
import {
  advance,
  applyCommand,
  contractById,
  createCampaign,
  DOCKING_TICKS,
  LAUNCH_TRANSIT_ORBITS,
  LAUNCH_WINDOW_ORBITS,
  SCRUBS,
  scrubRoll,
  TICKS_PER_ORBIT,
  type Command,
  type Station,
} from "../src/sim";

/** Applies commands, failing the test if the game refuses one. */
export function play(station: Station, ...commands: Command[]): Station {
  return commands.reduce((s, c) => {
    const result = applyCommand(s, c);
    if (!result.ok) throw new Error(result.message);
    return result.station;
  }, station);
}

/** Built once, then shared: it takes a few orbits of ticks. */
let crewDocked: Station | undefined;

/** A campaign whose 2 new crew have just docked their spacecraft beside the old escape vehicle, the decision waiting. */
export function newCrewDocked(): Station {
  if (crewDocked) return crewDocked;
  const base = createCampaign(7);
  const rich = { ...base, campaign: { ...(base.campaign as NonNullable<Station["campaign"]>), money: 1000 } };
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const here = advance(play(rich, { type: "order-launch", vehicle: "crew-carrier", window, manifest: { equipment: {}, food: 0, water: 0, crew: 2 } }), window + LAUNCH_TRANSIT_ORBITS * TICKS_PER_ORBIT);
  const arrival = here.campaign?.arrivals[0]?.id ?? 0;
  crewDocked = advance(play(here, { type: "dock", arrivalId: arrival, position: { x: 1, y: 0 }, rotation: 180 }), DOCKING_TICKS);
  return crewDocked;
}

// Contract progress, outcome notices, and pausing for decisions (#70).

/** A campaign with Sleep study accepted and running, `ticksIn` ticks after acceptance. */
export function sleepStudyRunning(ticksIn: number, crewless = false): Station {
  const base = createCampaign(7);
  const offer = base.campaign?.board.find((o) => o.contract.id === "sleep-study")?.offerId ?? 0;
  const running = advance(play(base, { type: "accept-contract", offerId: offer }), ticksIn);
  return crewless ? { ...running, modules: running.modules.map((m) => ({ ...m, crew: 0 })) } : running;
}

/** A contract keeping the habitat below 22 °C, running, with the habitat at 25 °C: its hold broken (#120). */
export function warmHabitatContract(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const contract = { ...contractById("sleep-study"), holds: [{ kind: "moduleCooler" as const, module: "habitat" as const, celsius: 22 }] };
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 71, contract }] } };
  const running = play(offered, { type: "accept-contract", offerId: 71 });
  const habitat = running.modules.find((m) => m.type === "habitat")?.id ?? 0;
  return { ...running, temperature: { ...running.temperature, [habitat]: 25 } };
}

/** Sleep study running, moments before a complication halfway: 3 orbits more, for $2M more. */
export function complicationSoon(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const contract = {
    ...contractById("sleep-study"),
    complication: { kind: "extension" as const, at: 0.5, text: "Keep the crew aboard 3 orbits longer, for more pay.", orbits: 3, reward: { money: 2, publicInterest: 0 } },
  };
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 70, contract }] } };
  return advance(play(offered, { type: "accept-contract", offerId: 70 }), 3 * TICKS_PER_ORBIT - 200);
}

/** Two contracts running, each moments before a complication halfway through its length (3 orbits in). */
export function twoComplicationsSoon(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const complication = (at: number) => ({ kind: "extension" as const, at, text: "Run it a little longer, for more pay.", orbits: 2, reward: { money: 1, publicInterest: 0 } });
  const first = { ...contractById("sleep-study"), complication: complication(0.5) };
  const second = { ...contractById("thermal-soak"), complication: complication(3 / 8) };
  const offered = { ...base, campaign: { ...c, board: [{ offerId: 71, contract: first }, { offerId: 72, contract: second }] } };
  const both = play(play(offered, { type: "accept-contract", offerId: 71 }), { type: "accept-contract", offerId: 72 });
  return advance(both, 3 * TICKS_PER_ORBIT - 200);
}

/** A light cargo launch moments from arriving. */
export const cargoArrivingSoon = (): Station => cargoArrivingIn(30);

/** A light cargo launch arriving in so many ticks. */
export function cargoArrivingIn(ticks: number): Station {
  const arrives = (LAUNCH_WINDOW_ORBITS + LAUNCH_TRANSIT_ORBITS) * TICKS_PER_ORBIT;
  const ordered = play(createCampaign(7), {
    type: "order-launch",
    vehicle: "light-cargo",
    window: LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT,
    manifest: { equipment: {}, food: 30, water: 0 },
  });
  return advance(ordered, arrives - ticks);
}

/** Chapter 2, with a light cargo launch that the seed scrubs at its window, `ticks` from now (#234). */
export function scrubbedIn(ticks: number): Station {
  let seed = 1;
  while (scrubRoll(seed, (createCampaign(seed).campaign as NonNullable<Station["campaign"]>).nextLaunchId).value >= SCRUBS.odds.standard) seed++;
  const start = createCampaign(seed);
  const window = LAUNCH_WINDOW_ORBITS * TICKS_PER_ORBIT;
  const s: Station = { ...start, campaign: { ...(start.campaign as NonNullable<Station["campaign"]>), chapter: 2, money: 500 } };
  const ordered = play(s, { type: "order-launch", vehicle: "light-cargo", window, manifest: { equipment: {}, food: 30, water: 0 } });
  return advance(ordered, window - ticks);
}

/** Two long contracts running, the most at once with 2 crew, with a third offered (#123, #143). */
export function atContractLimit(): Station {
  const base = createCampaign(7);
  const c = base.campaign as NonNullable<typeof base.campaign>;
  const board = Array.from({ length: 5 }, (_, i) => ({ offerId: 80 + i, contract: { ...contractById("sleep-study"), id: `study-${i}`, title: `Study ${i}`, orbits: 20 } }));
  // 2 crew: a limit of 3 (#204).
  return play({ ...base, campaign: { ...c, board } }, ...[80, 81, 82].map((offerId) => ({ type: "accept-contract" as const, offerId })));
}
