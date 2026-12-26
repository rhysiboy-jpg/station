// The campaign's money, public interest and supplies: the figures in the status
// panel, and a panel with the last few orbits' ledger, the cargo hold and the news.
import { EQUIPMENT_TYPES, heldPieces, SERVICE_SPARES, type CampaignReport, type EquipmentTypeId, type Station, stationReadings, supplyOpen } from "../sim";
import { createFold } from "./folding";
import { renderHtml } from "./renderHtml";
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

/** The Money window's own state (#373): which tab shows, and which orbit's detail is open. */
let moneyTab: "money" | "news" = "money";
const orbitOpen = createFold();
/** What the Money page showed last, to draw it again when a tab or an orbit is chosen. */
let latest: CampaignReport | null = null;

/** Opens the Money window's News tab: the news line along the bottom goes there. */
export function showNewsTab(): void {
  moneyTab = "news";
}

function bindMoneyPage(panel: HTMLElement): void {
  if (panel.dataset.bound) return;
  panel.dataset.bound = "1";
  panel.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const tab = button?.dataset.moneyTab;
    if (tab === "money" || tab === "news") moneyTab = tab;
    else if (button?.dataset.orbitFace !== undefined) orbitOpen.toggle(button.dataset.orbitFace);
    else return;
    if (latest) renderMoneyPage(panel, latest);
  });
}

/** The Money page: a line for each orbit, opening to its detail, and the news in a tab of its own (#373). */
function renderMoneyPage(panel: HTMLElement, c: CampaignReport): void {
  bindMoneyPage(panel);
  latest = c;
  const tabs =
    `<div class="tabs" role="tablist" aria-label="Money">` +
    (["money", "news"] as const).map((t) => `<button type="button" role="tab" data-key="tab-${t}" data-money-tab="${t}" aria-selected="${moneyTab === t}">${t === "money" ? "Money" : "News"}</button>`).join("") +
    `</div>`;
  const news =
    c.news.length === 0
      ? `<p class="muted">Nothing yet. What happens on the station makes the news, and moves public interest.</p>`
      : `<ul class="news">${newsHistory(c.news).join("")}</ul>`;
  renderHtml(panel, tabs + (moneyTab === "news" ? news : ledgerHtml(c)));
}

/** Each orbit's net, newest first; opened, its money line by line: in, then out, then the net (#122). */
function ledgerHtml(c: CampaignReport): string {
  if (c.ledger.length === 0) return `<p class="muted">Funding and operating cost settle at the end of each orbit.</p>`;
  orbitOpen.keep(c.ledger.map((e) => String(e.orbit)));
  return (
    `<p class="muted interest-explained">${esc(interestExplained(c.fundingScale))}</p>` +
    `<div class="list">` +
    [...c.ledger]
      .reverse()
      .map((e) => {
        const { rows, net } = ledgerRows(e);
        const open = orbitOpen.open === String(e.orbit);
        const interest = `<small class="${e.publicInterestChange < 0 ? "warn" : e.publicInterestChange > 0 ? "good" : ""}">${signed(e.publicInterestChange)} interest</small>`;
        return (
          `<div class="entry orbit${open ? " open" : ""}" data-orbit="${e.orbit}">` +
          `<button type="button" class="entry-face" data-key="orbit-${e.orbit}" data-orbit-face="${e.orbit}" aria-expanded="${open}">` +
          `<span class="entry-line"><span>Orbit ${e.orbit} ${interest}</span><strong class="${net.className}">${net.amount}</strong></span></button>` +
          (open
            ? `<div class="entry-body"><table class="ledger"><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="${r.className}">${r.amount}</td></tr>`).join("")}</tbody>` +
              `<tfoot><tr><th>Net</th><td class="${net.className}">${net.amount}</td></tr></tfoot></table></div>`
            : "") +
          `</div>`
        );
      })
      .join("") +
    `</div>`
  );
}

/** The Cargo page: equipment waiting to be installed, and supplies in the hold. */
function renderCargoPage(hold: HTMLElement, c: CampaignReport): void {
  const cargo: string[] = [`<h3 class="list-name">Equipment</h3>`];
  const equipment = (Object.entries(c.cargo.equipment) as [EquipmentTypeId, number][]).filter(([, n]) => n > 0);
  if (equipment.length === 0) cargo.push(`<p class="muted">No equipment waiting to be installed. Order some in Launches.</p>`);
  else {
    cargo.push(`<ul class="list-rows">`);
    for (const [id, n] of equipment) {
      const name = EQUIPMENT_TYPES[id].name;
      // Each worn piece's wear (#230): installs take the least worn first, and a worn one can be serviced here.
      const wears = heldPieces(c.cargo, id).filter((w) => w > 0);
      const worn = wears.length > 0 ? `<small class="held-wear" data-held-wear="${id}">${wears.length === n ? "" : `${n - wears.length} unworn, `}wear ${wears.map((w) => `${Math.round(w * 100)}%`).join(", ")}</small>` : "";
      const service =
        wears.length > 0
          ? `<button type="button" data-key="service-${id}" data-service-held="${id}" aria-label="Service: ${esc(name)}" title="${esc(`Service the most worn one in the hold: ${SERVICE_SPARES} kg of spare parts and a little crew time, inside.`)}">Service</button>`
          : "";
      cargo.push(`<li class="list-row"><span><strong>${esc(name)}${n > 1 ? ` × ${n}` : ""}</strong>${worn}</span><span class="job-actions">${service}<button type="button" data-key="install-${id}" data-install="${id}" aria-label="Install: ${esc(name)}">Install</button></span></li>`);
    }
    cargo.push(`</ul>`);
  }
  cargo.push(`<h3 class="list-name">Supplies</h3><dl class="totals cargo">`);
  cargo.push(`<dt>Food</dt><dd>${c.cargo.food.toFixed(1)} kg</dd><dt>Water</dt><dd>${c.cargo.water.toFixed(1)} kg</dd>`);
  if (supplyOpen(c.chapter, "spares") || (c.cargo.spares ?? 0) > 0) cargo.push(`<dt>Spare parts</dt><dd>${(c.cargo.spares ?? 0).toFixed(0)} kg</dd>`);
  // Extinguishers (#165) from chapter 4.
  if (supplyOpen(c.chapter, "extinguishers") || (c.cargo.extinguishers ?? 0) > 0) cargo.push(`<dt>Extinguishers</dt><dd>${c.cargo.extinguishers ?? 0}</dd>`);
  // Ore (#238), from the Harvester, for the Workshop.
  if ((c.cargo.ore ?? 0) > 0 || supplyOpen(c.chapter, "ore")) cargo.push(`<dt>Ore</dt><dd data-ore>${Math.floor(c.cargo.ore ?? 0)} kg</dd>`);
  cargo.push(`</dl>`);
  renderHtml(hold, cargo.join(""));
}
