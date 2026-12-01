// The campaign's money, public interest and supplies: the figures in the status
// panel, and a panel with the last few orbits' ledger, the cargo hold and the news.
import { campaignOf, EQUIPMENT_TYPES, FOOD_LOW_ORBITS, TICKS_PER_ORBIT, type EquipmentTypeId, type Station } from "../sim";
import { patch } from "./patch";

const money = (m: number) => `${m < 0 ? "−" : ""}$${Math.abs(m).toFixed(1)}M`;
const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(digits)}`;

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}

function text(id: string, value: string, className?: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  if (el.textContent !== value) el.textContent = value;
  if (className !== undefined && el.className !== className) el.className = className;
}

export function renderEconomy(station: Station): void {
  const c = campaignOf(station);
  if (!c) return;
  const net = c.fundingPerOrbit - c.operatingCostPerOrbit;
  text("money", money(c.money), c.money < 0 ? "bad" : "");
  // Money in and out, each with its sign: out is always a red negative.
  const flow = document.getElementById("money-flow");
  if (flow) {
    const html = `<span class="good">+${money(c.fundingPerOrbit)}</span> / <span class="bad">−${money(c.operatingCostPerOrbit)}</span>`;
    if (flow.innerHTML !== html) flow.innerHTML = html;
    flow.title = `Net ${net >= 0 ? "+" : "−"}${money(Math.abs(net))} per orbit`;
  }
  text("public-interest", `${c.publicInterest.toFixed(1)} / 100`, c.publicInterest < 15 ? "warn" : "");
  const orbits = (n: number | null) => (n === null ? "–" : n > 999 ? "999+ orbits" : `${Math.floor(n)} orbit${Math.floor(n) === 1 ? "" : "s"}`);
  text(
    "food",
    c.cargo.food <= 0 ? "none left" : orbits(c.foodOrbitsLeft),
    c.cargo.food <= 0 ? "bad" : c.foodOrbitsLeft !== null && c.foodOrbitsLeft < FOOD_LOW_ORBITS ? "warn" : "",
  );
  text("water-hold", `${c.cargo.water.toFixed(1)} kg`);
  // Until an orbit has measured how fast it goes, say how much there is.
  text("water-left", c.waterOrbitsLeft === null ? `${Math.round(c.waterAboard)} kg aboard` : orbits(c.waterOrbitsLeft), c.waterOrbitsLeft !== null && c.waterOrbitsLeft < FOOD_LOW_ORBITS ? "warn" : "");
  text("seats", `${c.seats} (crew cap ${c.crewCap})`);
  const debt = document.getElementById("debt-note");
  if (debt) debt.hidden = c.canSpend;

  const panel = document.getElementById("economy");
  if (!panel) return;
  const html: string[] = [`<h2>Ledger</h2>`];
  if (c.ledger.length === 0) {
    html.push(`<p class="muted">Funding and operating cost settle at the end of each orbit.</p>`);
  } else {
    html.push(`<table class="ledger"><thead><tr><th>Orbit</th><th>In</th><th>Out</th><th>Interest</th></tr></thead><tbody>`);
    for (const e of [...c.ledger].reverse()) {
      html.push(
        `<tr><td>${e.orbit}</td><td class="good">+${money(e.funding)}</td><td class="bad">−${money(e.operatingCost)}</td>` +
          `<td class="${e.publicInterestChange < 0 ? "warn" : e.publicInterestChange > 0 ? "good" : ""}">${signed(e.publicInterestChange)}</td></tr>`,
      );
    }
    html.push(`</tbody></table>`);
  }
  const cargo: string[] = [`<h2>Equipment</h2>`];
  const equipment = (Object.entries(c.cargo.equipment) as [EquipmentTypeId, number][]).filter(([, n]) => n > 0);
  if (equipment.length === 0) cargo.push(`<p class="muted">No equipment waiting to be installed. Order some in Launches.</p>`);
  else {
    cargo.push(`<dl class="totals cargo">`);
    for (const [id, n] of equipment) {
      cargo.push(`<dt>${EQUIPMENT_TYPES[id].name}</dt><dd>${n} <button type="button" class="inline" data-install="${id}">Install</button></dd>`);
    }
    cargo.push(`</dl>`);
  }
  cargo.push(`<h2>Supplies</h2><dl class="totals cargo">`);
  cargo.push(`<dt>Food</dt><dd>${c.cargo.food.toFixed(1)} kg</dd><dt>Water</dt><dd>${c.cargo.water.toFixed(1)} kg</dd>`);
  cargo.push(`</dl>`);
  const hold = document.getElementById("cargo");
  if (hold) {
    const next = document.createElement("div");
    next.innerHTML = cargo.join("");
    if (!patch(hold, next)) hold.replaceChildren(...next.childNodes);
  }
  html.push(`<h2>News</h2>`);
  if (c.news.length === 0) {
    html.push(`<p class="muted">Nothing yet. What happens on the station makes the news, and moves public interest.</p>`);
  } else {
    html.push(`<ul class="news">`);
    for (const n of [...c.news].reverse().slice(0, 6)) {
      const orbit = Math.floor(n.tick / TICKS_PER_ORBIT) + 1;
      const change = n.change === 0 ? "" : ` <span class="${n.change < 0 ? "bad" : "good"}">${signed(n.change, 0)} interest</span>`;
      html.push(`<li><span class="muted">Orbit ${orbit}</span>${change}<br />${escape(n.text)}</li>`);
    }
    html.push(`</ul>`);
  }
  const next = document.createElement("div");
  next.innerHTML = html.join("");
  if (!patch(panel, next)) panel.replaceChildren(...next.childNodes);
}
