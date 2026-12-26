// The campaign's money, public interest and supplies: the figures in the status
// panel, and a panel with the last few orbits' ledger, the cargo hold and the news.
import { EQUIPMENT_TYPES, heldPieces, SERVICE_SPARES, type CampaignReport, type EquipmentTypeId, type Station, stationReadings, supplyOpen } from "../sim";
import { patch } from "./patch";
import { setText } from "./setText";
import { interestLine, statusLines } from "./statusLines";
import { interestExplained, ledgerRows } from "./moneyBreakdown";
import { esc } from "./html";
import { shown } from "./shown";
import { money, orbitAt } from "./words";

const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(digits)}`;

/** The news history (#227): every story the campaign keeps, newest first, as design.md promises. */
export function newsHistory(news: readonly { tick: number; text: string; change: number; full?: number }[]): string[] {
  return [...news].reverse().map((n) => {
    const orbit = orbitAt(n.tick);
    const change = n.change === 0 ? "" : ` <span class="${n.change < 0 ? "bad" : "good"}">${newsInterest(n)}</span>`;
    return `<li><span class="muted">Orbit ${orbit}</span>${change}<br />${esc(n.text)}</li>`;
  });
}

/** What a piece of news did to interest; a rise that high interest shrank shows what it would have been (#203). */
export function newsInterest(n: { change: number; full?: number }): string {
  const shrank = n.full !== undefined ? ` (${signed(n.full, 0)}, less at high interest)` : "";
  return `${signed(n.change, 0)} interest${shrank}`;
}

function text(id: string, value: string, className?: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  setText(id, value);
  if (className !== undefined && el.className !== className) el.className = className;
}

export function renderEconomy(station: Station): void {
  const c = stationReadings(station).campaign;
  if (!c) return;
  const net = c.fundingPerOrbit - c.operatingCostPerOrbit;
  text("money", money(c.money), c.money < 0 ? "figure bad" : "figure");
  // Money in and out, each with its sign: out is always a red negative.
  const flow = document.getElementById("money-flow");
  if (flow) {
    const html = `<span class="money-in">+${money(c.fundingPerOrbit)}</span> <span class="money-out">−${money(c.operatingCostPerOrbit)}</span>`;
    const title = `Funding in and operating cost out at the end of each orbit: net ${net >= 0 ? "+" : "−"}${money(Math.abs(net))}`;
    if (flow.innerHTML !== html) flow.innerHTML = html;
    if (flow.title !== title) flow.title = title;
  }
  const interest = interestLine(c.publicInterest, c.fadeScale);
  text("public-interest", interest.text, `figure ${interest.className}`.trim());
  text("interest-fade", interest.fade);
  const lines = statusLines(station);
  for (const id of ["food", "water-left"]) {
    const line = lines[id];
    if (line) text(id, line.text, line.className);
  }
  text("water-hold", `${c.cargo.water.toFixed(1)} kg`);
  text("seats", `${c.seats} (crew cap ${c.crewCap})`);
  const debt = document.getElementById("debt-note");
  if (debt && debt.hidden !== c.canSpend) debt.hidden = c.canSpend;

  // The Money and Cargo pages render only while they can be seen (#229).
  const panel = document.getElementById("economy");
  if (panel && shown(panel)) renderMoneyPage(panel, c);
  const hold = document.getElementById("cargo");
  if (hold && shown(hold)) renderCargoPage(hold, c);
}

/** The Money page: the ledger and the news. */
function renderMoneyPage(panel: HTMLElement, c: CampaignReport): void {
  const html: string[] = [`<h2>Ledger</h2>`];
  if (c.ledger.length === 0) {
    html.push(`<p class="muted">Funding and operating cost settle at the end of each orbit.</p>`);
  } else {
    // Each orbit's money line by line, newest first: in, then out, then the net (#122).
    html.push(`<p class="muted interest-explained">${esc(interestExplained(c.fundingScale))}</p>`);
    for (const e of [...c.ledger].reverse()) {
      const { rows, net } = ledgerRows(e);
      const interest = `<span class="${e.publicInterestChange < 0 ? "warn" : e.publicInterestChange > 0 ? "good" : "muted"}">${signed(e.publicInterestChange)} interest</span>`;
      html.push(`<table class="ledger" data-orbit="${e.orbit}"><caption>Orbit ${e.orbit} · ${interest}</caption><tbody>`);
      for (const r of rows) html.push(`<tr><td>${esc(r.label)}</td><td class="${r.className}">${r.amount}</td></tr>`);
      html.push(`</tbody><tfoot><tr><th>Net</th><td class="${net.className}">${net.amount}</td></tr></tfoot></table>`);
    }
  }
  html.push(`<h2>News</h2>`);
  if (c.news.length === 0) {
    html.push(`<p class="muted">Nothing yet. What happens on the station makes the news, and moves public interest.</p>`);
  } else {
    html.push(`<ul class="news">${newsHistory(c.news).join("")}</ul>`);
  }
  const next = document.createElement("div");
  next.innerHTML = html.join("");
  if (!patch(panel, next)) panel.replaceChildren(...next.childNodes);
}

/** The Cargo page: equipment waiting to be installed, and supplies in the hold. */
function renderCargoPage(hold: HTMLElement, c: CampaignReport): void {
  const cargo: string[] = [`<h2>Equipment</h2>`];
  const equipment = (Object.entries(c.cargo.equipment) as [EquipmentTypeId, number][]).filter(([, n]) => n > 0);
  if (equipment.length === 0) cargo.push(`<p class="muted">No equipment waiting to be installed. Order some in Launches.</p>`);
  else {
    cargo.push(`<dl class="totals cargo">`);
    for (const [id, n] of equipment) {
      // Each worn piece's wear (#230): installs take the least worn first, and a worn one can be serviced here.
      const wears = heldPieces(c.cargo, id).filter((w) => w > 0);
      const worn = wears.length > 0 ? ` <small class="held-wear" data-held-wear="${id}">${wears.length === n ? "" : `${n - wears.length} unworn, `}wear ${wears.map((w) => `${Math.round(w * 100)}%`).join(", ")}</small>` : "";
      const service =
        wears.length > 0
          ? ` <button type="button" class="inline" data-service-held="${id}" title="${esc(`Service the most worn one in the hold: ${SERVICE_SPARES} kg of spare parts and a little crew time, inside.`)}">Service</button>`
          : "";
      cargo.push(`<dt>${EQUIPMENT_TYPES[id].name}</dt><dd>${n}${worn} <button type="button" class="inline" data-install="${id}">Install</button>${service}</dd>`);
    }
    cargo.push(`</dl>`);
  }
  cargo.push(`<h2>Supplies</h2><dl class="totals cargo">`);
  cargo.push(`<dt>Food</dt><dd>${c.cargo.food.toFixed(1)} kg</dd><dt>Water</dt><dd>${c.cargo.water.toFixed(1)} kg</dd>`);
  if (supplyOpen(c.chapter, "spares") || (c.cargo.spares ?? 0) > 0) cargo.push(`<dt>Spare parts</dt><dd>${(c.cargo.spares ?? 0).toFixed(0)} kg</dd>`);
  // Extinguishers (#165) from chapter 4.
  if (supplyOpen(c.chapter, "extinguishers") || (c.cargo.extinguishers ?? 0) > 0) cargo.push(`<dt>Extinguishers</dt><dd>${c.cargo.extinguishers ?? 0}</dd>`);
  // Ore (#238), from the Harvester, for the Workshop.
  if ((c.cargo.ore ?? 0) > 0 || supplyOpen(c.chapter, "ore")) cargo.push(`<dt>Ore</dt><dd data-ore>${Math.floor(c.cargo.ore ?? 0)} kg</dd>`);
  cargo.push(`</dl>`);
  const next = document.createElement("div");
  next.innerHTML = cargo.join("");
  if (!patch(hold, next)) hold.replaceChildren(...next.childNodes);
}
