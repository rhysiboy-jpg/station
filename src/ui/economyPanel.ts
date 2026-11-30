// The campaign's money and public interest: the figures in the status panel,
// and a panel with the last few orbits' ledger and the news.
import { campaignOf, TICKS_PER_ORBIT, type Station } from "../sim";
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
  text("money-flow", `${money(c.fundingPerOrbit)} / ${money(c.operatingCostPerOrbit)}`, net < 0 ? "warn" : "");
  text("public-interest", `${c.publicInterest.toFixed(1)} / 100`, c.publicInterest < 15 ? "warn" : "");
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
        `<tr><td>${e.orbit}</td><td class="good">${money(e.funding)}</td><td>${money(e.operatingCost)}</td>` +
          `<td class="${e.publicInterestChange < 0 ? "warn" : e.publicInterestChange > 0 ? "good" : ""}">${signed(e.publicInterestChange)}</td></tr>`,
      );
    }
    html.push(`</tbody></table>`);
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
