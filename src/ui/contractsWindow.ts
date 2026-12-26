// The Contracts window (#144, #145, #370): running contracts and the board's offers, one open at a
// time inside the list, or the sponsors met. Buttons are handled by delegation on the window, so it
// can be patched in place every frame without losing clicks.
import { parseMountKey, type CampaignReport, type Command, type Station } from "../sim";
import { contractCards, sponsorsPage, type CardAction, type CardLine, type ContractCard, type ShownOffer } from "./contractCards";
import { currentGuideStep } from "./chapterPanel";
import { createFold } from "./folding";
import { esc } from "./html";
import { renderHtml as render } from "./renderHtml";
import { shown } from "./shown";
import type { CampaignActions } from "./campaignPanels";

export function bindContractsWindow(actions: CampaignActions): { render(station: Station, c: CampaignReport): void; reset(): void } {
  const contractsEl = document.getElementById("contracts") as HTMLElement;
  /** The commands the contracts window's buttons send, by their data-action index. */
  let cardCommands: Command[] = [];
  /** The offers shown while the window stays open, so the board holds still (#133); null while it's closed. */
  let heldOffers: ShownOffer[] | null = null;
  /** Whether the contracts window was open at the last render, to scroll to guided offers as it opens (#191). */
  let contractsOpen = false;
  /** The Contracts window's tab: the board and running contracts, or the sponsors met (#145). */
  let contractsTab: "offers" | "sponsors" = "offers";
  /** The entry open, by its card's key. */
  const fold = createFold();
  /** A button has just taken its own entry off the list: the focus goes to the tabs, not to nowhere. */
  let refocus = false;
  /** The contracts running when an offer was accepted: the one that joins them opens, as it may want a rack or a look. */
  let runningBefore: Set<string> | null = null;
  contractsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const tab = button?.dataset.contractsTab;
    if (tab === "offers" || tab === "sponsors") {
      contractsTab = tab;
      actions.changed();
      return;
    }
    if (!button) return;
    if (button.dataset.key !== undefined) {
      fold.toggle(button.dataset.key);
      actions.changed();
      return;
    }
    // Each button sends the command its card gave it.
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    // An offer taken leaves the board as accepted, not withdrawn.
    if (command?.type === "accept-contract") {
      heldOffers = heldOffers?.filter((o) => o.offerId !== command.offerId) ?? null;
      runningBefore = new Set([...contractsEl.querySelectorAll<HTMLElement>(".running > [data-key]")].map((el) => el.dataset.key ?? ""));
    }
    refocus = document.activeElement === button;
    if (command) actions.run(command);
  });
  // Choosing the rack an experiment runs in ("" pauses it).
  contractsEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.experiment === undefined) return;
    const at = parseMountKey(select.value);
    actions.run({
      type: "assign-experiment",
      contractId: Number(select.dataset.experiment),
      rack: at ? { moduleId: at.moduleId, slot: at.mount.index } : null,
    });
  });

  return {
    reset() {
      heldOffers = null;
    },
    render: renderContracts,
  };

  function renderContracts(station: Station, c: CampaignReport): void {
    const open = shown(contractsEl);
    if (!open) {
      // Closed: nothing is drawn.
      heldOffers = null;
      contractsOpen = false;
      return;
    }
    const opening = !contractsOpen;
    contractsOpen = true;
    const { cards, notes, offers } = contractCards(station, c, open ? heldOffers : null, currentGuideStep(station)?.offers);
    heldOffers = open ? offers : null;
    cardCommands = [];
    const toCommand = (command: Command) => cardCommands.push(command) - 1;
    const tabs =
      `<div class="tabs" role="tablist" aria-label="Contracts">` +
      (["offers", "sponsors"] as const)
        .map((t) => `<button type="button" role="tab" data-key="tab-${t}" data-contracts-tab="${t}" aria-selected="${contractsTab === t}">${t === "offers" ? "Contracts" : "Sponsors"}</button>`)
        .join("") +
      `</div>`;
    if (contractsTab === "sponsors") render(contractsEl, tabs + sponsorsHtml(c));
    else {
      const running = cards.filter((card) => card.state === "running");
      const joined = runningBefore && running.find((card) => !runningBefore?.has(card.key));
      if (joined) {
        fold.set(joined.key);
        runningBefore = null;
      }
      fold.keep(cards.map((card) => card.key));
      const board = cards.filter((card) => card.state !== "running");
      const list = (name: string, of: ContractCard[]) => (of.length === 0 ? "" : `<h3 class="list-name">${name}</h3>${of.map((card) => cardHtml(card, toCommand, fold.open === card.key)).join("")}`);
      render(contractsEl, tabs + list("Running", running) + list("Offers", board) + notes.map((n) => `<p class="muted">${n}</p>`).join(""));
    }
    if (refocus && !contractsEl.contains(document.activeElement)) contractsEl.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    refocus = false;
    // Opening onto a guide step's offers: they're at the top, so bring the top into view.
    if (opening && contractsTab === "offers") contractsEl.querySelector(".contract.guided")?.scrollIntoView({ block: "nearest" });
  }
}

const SEP = "<small> · </small>";

/** The Sponsors tab (#145): each sponsor met, and the public interest each tier needs. */
function sponsorsHtml(report: Parameters<typeof sponsorsPage>[0]): string {
  const page = sponsorsPage(report);
  const cards = page.cards.map(
    (s) =>
      `<div class="contract entry sponsor"><span class="entry-line"><strong>${esc(s.name)}</strong><span class="standing standing-${s.standing.level}" title="${esc(s.standing.title)}">${esc(s.standing.word)}</span></span>` +
      `<p class="about"><small class="tier">${esc(s.tier)}</small>${s.bloc ? `${SEP}<small class="bloc">${esc(s.bloc)}</small>` : ""}</p>` +
      `<p>${s.progress}</p><p>${s.leaning}</p><p>${s.offers}</p></div>`,
  );
  return [...(page.empty ? [`<p class="muted">${page.empty}</p>`] : []), ...cards, `<p class="muted tiers-note">${page.tiers}</p>`].join("");
}

/** A card's button: it sends its command, or shows disabled with why. */
function buttonHtml(a: CardAction, command: (c: Command) => number): string {
  return a.command
    ? `<button type="button" data-action="${command(a.command)}"${a.command.type === "accept-contract" ? " data-accept" : ""}${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`
    : `<button type="button" disabled${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`;
}
/** What its sponsor is to us, and what kind of contract it is: ordinary words in one line (#368). */
const aboutHtml = (card: ContractCard) =>
  `<p class="about">${[
    ...(card.tier ? [`<small class="tier">${esc(card.tier)} sponsor</small>`] : []),
    `<small class="standing standing-${card.standing.level}" title="${esc(card.standing.title)}">${esc(card.standing.word)}</small>`,
    ...(card.bloc ? [`<small class="bloc">${esc(card.bloc)}</small>`] : []),
    ...card.tags.filter((t) => !ON_FACE.has(t.className)).map((t) => `<small class="${t.className}">${esc(t.text)}</small>`),
  ].join(SEP)}</p>`;
/** Words that say how an offer stands on the board, beside its sponsor. */
const ON_FACE = new Set(["withdrawn", "new", "needs"]);
/** Whether the full words say more than the few beside the title. */
const says = (full: string, short: string) => !full.endsWith(short);

/**
 * An offer's detail (#144): its brief, every Need ticked or crossed against
 * the station now (#124), its length and what's at risk.
 */
function offerHtml(card: ContractCard): string {
  const d = card.detail;
  if (!d) return "";
  const needs = d.needs.map(
    (n) =>
      `<li class="need${n.met ? " marked good" : ""}" title="${esc(n.met ? "The station has this now" : "The station doesn't have this yet")}">${n.met ? "✓" : "✗"} ${esc(n.text)}` +
      // What would meet it, and how soon it pays for itself (#147).
      (n.payback ? `<br /><small class="payback">${esc(n.payback)}</small>` : "") +
      `</li>`,
  );
  const pay = card.face?.pay ?? "";
  return (
    `<p class="brief">${esc(d.brief)}</p>` +
    (d.host ? d.host.map((line) => `<p class="host">${esc(line)}</p>`).join("") : "") +
    (needs.length > 0 ? `<h4>Needs</h4><ul class="needs-list">${needs.join("")}</ul>` : `<p class="good">Needs nothing more.</p>`) +
    `<p class="terms">${says(pay, card.pay) ? `${esc(pay)}<br />` : ""}<small>${esc(d.terms)}</small></p>` +
    (d.bonus ? `<p class="bonus">Their leaning: ${esc(d.bonus)}.</p>` : "") +
    (card.rivalry ? `<p class="rivalry warn">${esc(card.rivalry)}</p>` : "") +
    (card.scrutiny ? `<p class="scrutiny warn">${esc(card.scrutiny)}</p>` : "") +
    (d.withdraw ? `<p class="withdraw">${esc(d.withdraw)}</p>` : "") +
    (d.pitch ? `<p class="pitch">“${esc(d.pitch)}”</p>` : "")
  );
}

/** A line tracking a running contract: a hold's light, a goal's bar, or words. */
function lineHtml(l: CardLine): string {
  if (l.kind === "hold")
    return `<li class="${l.tone} marked hold"${l.moduleId === undefined ? "" : ` data-point-out="${l.moduleId}" title="Hover to see where"`}><span class="light ${l.tone}"></span>${esc(l.text)}</li>`;
  if (l.kind === "goal") return `<li class="${l.tone}">${esc(l.text)}<span class="job-bar goal-bar"><span style="width:${Math.round((l.progress ?? 0) * 100)}%"></span></span></li>`;
  return `<li class="${l.tone}${/^[✓✗]/.test(l.text) ? " marked" : ""}">${esc(l.text)}</li>`;
}

/** What a running contract tells once open: every condition and goal, its rack, and its terms. */
function runningHtml(card: ContractCard): string {
  const p = card.rackPicker;
  const picker = p
    ? `<li><select data-experiment="${p.contractId}" data-key="rack-${card.key}" aria-label="${esc(p.label)}"${p.locked ? ` disabled title="${esc(p.locked)}"` : ""}>` +
      p.options.map((o) => `<option value="${o.value}"${o.value === p.current ? " selected" : ""}>${esc(o.label)}</option>`).join("") +
      `</select></li>`
    : "";
  const tracked = card.lines.filter((l) => l.kind === "hold" || l.kind === "goal").map(lineHtml);
  const rest = card.lines.filter((l) => l.kind !== "hold" && l.kind !== "goal").map(lineHtml);
  return (
    `<ul class="conditions">${tracked.join("")}${picker}${rest.join("")}</ul>` +
    (card.terms && says(card.terms, card.pay) ? `<p class="terms"><small>${esc(card.terms)}</small></p>` : "") +
    (card.scrutiny ? `<p class="scrutiny warn">${esc(card.scrutiny)}</p>` : "")
  );
}

/**
 * An entry in the list (#370): its title and pay, its sponsor and time left (or
 * whether the station can do it), and anything wrong. Selecting it opens the
 * rest under it. The card decides what it says and what its buttons send.
 */
function cardHtml(card: ContractCard, command: (c: Command) => number, open: boolean): string {
  const running = card.state === "running";
  const flags = card.tags.filter((t) => ON_FACE.has(t.className)).map((t) => `${SEP}<small class="${t.className}">${esc(t.text)}</small>`).join("");
  const verdict = card.face?.verdict;
  const beside = running
    ? `<small class="left${card.left?.short ? " warn" : ""}">${esc(card.left?.text ?? "")}</small>`
    : verdict
      ? `<small class="verdict${verdict.ready ? " marked good" : ""}">${esc(verdict.ready || open ? verdict.text : verdict.short)}</small>`
      : "";
  const face =
    `<button type="button" class="entry-face" data-key="${card.key}" aria-expanded="${open}">` +
    `<span class="entry-line"><strong>${esc(card.title)}</strong><span class="pay">${esc(card.pay)}</span></span>` +
    `<span class="entry-line"><span><small>${esc(card.sponsor)}</small>${flags}</span>${beside}</span>` +
    (running
      ? `<span class="job-bar contract-bar" role="img" aria-label="${esc(card.elapsed?.title ?? "")}" title="${esc(card.elapsed?.title ?? "")}"><span style="width:${Math.round((card.elapsed?.share ?? 0) * 100)}%"></span></span>`
      : "") +
    `</button>`;
  // What's wrong shows while it's closed too; open, it's among the rest.
  const wrong = running ? card.lines.filter((l) => l.tone === "bad" || l.tone === "warn").map(lineHtml) : card.warnings.map((w) => `<li class="warn">${esc(w)}</li>`);
  const problems = !open && wrong.length > 0 ? `<ul class="conditions problems">${wrong.join("")}</ul>` : "";
  // New terms wait for an answer, so they show either way.
  const comp = card.complication
    ? `<div class="complication"><small>${esc(card.complication.text)}</small><span class="reward-choices">${card.complication.actions.map((a) => buttonHtml(a, command)).join("")}</span></div>`
    : "";
  const body = open
    ? `<div class="entry-body">${running ? runningHtml(card) : offerHtml(card)}${aboutHtml(card)}<div class="entry-actions">${card.actions.map((a) => buttonHtml(a, command)).join("")}</div></div>`
    : "";
  return (
    `<div class="contract entry ${running ? "running" : "offer"}${card.state === "teaser" ? " teaser" : ""}${card.guided ? " guided" : ""}${card.held ? ` ${card.held}` : ""}${open ? " open" : ""}"${card.offerId === undefined ? "" : ` data-offer="${card.offerId}"`}>` +
    `${face}${problems}${comp}${body}</div>`
  );
}
