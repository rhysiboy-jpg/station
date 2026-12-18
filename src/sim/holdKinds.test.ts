// Hold kinds as one table (#95): every kind the game knows is described end to
// end in one place — what it says, its reading in words, how a save keeps it,
// and how a complication tightens it. A new kind needs a sample here.
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  contractById,
  createCampaign,
  holdKinds,
  holdLabel,
  holdValueText,
  loadStation,
  saveStation,
  stationReadings,
  tightenHold,
  COLDEST_TARGET,
  type CommandResult,
  type Hold,
  type Station,
} from "./index";

/** One of every kind. */
const SAMPLES: Hold[] = [
  { kind: "crew", atLeast: 4 },
  { kind: "racks", atLeast: 2 },
  { kind: "coolerThan", celsius: 24 },
  { kind: "fitted", equipment: "antenna", atLeast: 2 },
  { kind: "online", module: "lab" },
  { kind: "portsFree", atLeast: 1 },
  { kind: "moduleCooler", module: "habitat", celsius: 22 },
  { kind: "payloadPowered" },
  { kind: "payloadCooler", celsius: 25 },
  { kind: "payloadLinked" },
  { kind: "housed" },
  { kind: "spareDownlink", atLeast: 3 },
];

const ok = (result: CommandResult): Station => {
  if (!result.ok) throw new Error(`expected ok, got ${result.reason}: ${result.message}`);
  return result.station;
};

describe("every hold kind", () => {
  it("has a sample here", () => {
    expect(SAMPLES.map((h) => h.kind).sort()).toEqual([...holdKinds()].sort());
  });

  it.each(SAMPLES)("$kind: says itself, and its reading, in words", (hold) => {
    expect(holdLabel(hold)).toMatch(/^\S.*\S$/);
    expect(holdLabel(hold)).not.toMatch(/undefined|NaN|\[object/);
    expect(holdValueText(hold.kind, 3)).toMatch(/\d/);
  });

  it.each(SAMPLES)("$kind: is kept in a save, on a running contract", (hold) => {
    const base = createCampaign(1);
    const c = base.campaign as NonNullable<Station["campaign"]>;
    const contract = { ...contractById("sleep-study"), holds: [hold] };
    const s = advance(ok(applyCommand({ ...base, campaign: { ...c, board: [{ offerId: 9, contract }] } }, { type: "accept-contract", offerId: 9 })), 1);
    expect(loadStation(saveStation(s))).toEqual({ ok: true, station: s });
  });

  it.each(SAMPLES)("$kind: on a running contract, says its reading now (#120)", (hold) => {
    const base = createCampaign(1);
    const c = base.campaign as NonNullable<Station["campaign"]>;
    const contract = { ...contractById("sleep-study"), holds: [hold] };
    const s = advance(ok(applyCommand({ ...base, campaign: { ...c, board: [{ offerId: 9, contract }] } }, { type: "accept-contract", offerId: 9 })), 1);
    const now = stationReadings(s).campaign?.contracts[0]?.holds[0]?.now ?? "";
    expect(now).toMatch(/^\S.*\S$|^\d$/);
    expect(now).not.toMatch(/undefined|NaN|Infinity|\[object/);
  });

  it("names the module a temperature or online hold is about (#120)", () => {
    const base = createCampaign(1);
    const habitat = base.modules.find((m) => m.type === "habitat");
    if (!habitat) throw new Error("no habitat");
    const warm = { ...base, temperature: { ...base.temperature, [habitat.id]: 26 } };
    const c = warm.campaign as NonNullable<Station["campaign"]>;
    const holds: Hold[] = [
      { kind: "coolerThan", celsius: 24 },
      { kind: "moduleCooler", module: "habitat", celsius: 24 },
      { kind: "online", module: "habitat" },
      { kind: "crew", atLeast: 2 },
    ];
    const contract = { ...contractById("sleep-study"), holds };
    const s = ok(applyCommand({ ...warm, campaign: { ...c, board: [{ offerId: 9, contract }] } }, { type: "accept-contract", offerId: 9 }));
    const read = stationReadings(s).campaign?.contracts[0]?.holds ?? [];
    expect(read.map((h) => h.moduleId)).toEqual([habitat.id, habitat.id, habitat.id, undefined]);
    expect(read[0]?.now).toMatch(/^warmest 2\d\.\d °C$/);
    expect(read[2]?.now).toBe("online");
  });

  it("a save with a hold kind the game doesn't know is refused", () => {
    const base = createCampaign(1);
    const c = base.campaign as NonNullable<Station["campaign"]>;
    const s = ok(applyCommand({ ...base, campaign: { ...c, board: [{ offerId: 9, contract: contractById("sleep-study") }] } }, { type: "accept-contract", offerId: 9 }));
    const saved = JSON.parse(saveStation(s));
    saved.station.campaign.contracts[0].contract.holds[0] = { kind: "levitating", atLeast: 2 };
    expect(loadStation(JSON.stringify(saved)).ok).toBe(false);
  });

  it("tightens a step where it can, within reach, and not past it", () => {
    expect(tightenHold({ kind: "crew", atLeast: 4 })?.hold).toEqual({ kind: "crew", atLeast: 6 });
    expect(tightenHold({ kind: "crew", atLeast: 8 })).toBeUndefined();
    expect(tightenHold({ kind: "coolerThan", celsius: 24 })).toEqual({ hold: { kind: "coolerThan", celsius: 22 }, blanks: { celsius: "22" } });
    expect(tightenHold({ kind: "coolerThan", celsius: 23 })).toBeUndefined();
    expect(COLDEST_TARGET).toBe(22);
    expect(tightenHold({ kind: "online", module: "lab" })).toBeUndefined();
  });
});
