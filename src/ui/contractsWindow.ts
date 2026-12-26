// The Contracts window (#144, #145, split out of campaignPanels by #229): the board and running contracts, or
// the sponsors met, and an offer's detail beside the window. Buttons are handled by delegation on the
// window, so it can be patched in place every frame without losing clicks.
import { parseMountKey, type CampaignReport, type Command, type Station } from "../sim";
import { contractCards, sponsorsPage, type CardAction, type CardLine, type ContractCard, type ShownOffer } from "./contractCards";
import { currentGuideStep } from "./chapterPanel";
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
  // An offer's detail (#144): shown beside the window while an offer is hovered,
  // pinned by a click (a tap on a touchscreen), and closed by its ✕ or another click.
  const detailEl = document.getElementById("offer-detail") as HTMLElement;
  let detailOffer: number | null = null;
  let pinned = false;
  const showDetail = (offerId: number | null, pin: boolean) => {
    detailOffer = offerId;
    pinned = offerId !== null && pin;
    actions.changed();
  };
  const placeDetail = () => {
    const card = contractsEl.querySelector<HTMLElement>(`.offer[data-offer="${detailOffer}"]`);
    const win = contractsEl.closest<HTMLElement>(".window");
    if (!card || !win || detailEl.hidden) return;
    const w = win.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const width = detailEl.offsetWidth;
    const height = detailEl.offsetHeight;
    // Beside the window, on the side toward the middle of the screen, where there's room; otherwise over it, under the card.
    const toLeft = win.classList.contains("window-right");
    const beside = toLeft ? w.left - 8 - width >= 8 : w.right + 8 + width <= window.innerWidth - 8;
    const left = beside ? (toLeft ? w.left - 8 - width : w.right + 8) : Math.max(8, Math.min(w.left, window.innerWidth - width - 8));
    // Never lower than the window, so never over the bottom bar (#190).
    const top = Math.max(8, Math.min(beside ? c.top : c.bottom + 4, w.bottom - height));
    detailEl.style.left = `${left}px`;
    detailEl.style.top = `${top}px`;
  };
  // Hovering: a short grace before it hides, so the pointer can cross to the detail.
  let hiding: number | undefined;
  const keep = () => window.clearTimeout(hiding);
  contractsEl.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || pinned) return;
    const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
    if (!card) return;
    keep();
    if (Number(card.dataset.offer) !== detailOffer) showDetail(Number(card.dataset.offer), false);
  });
  const leaving = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || pinned || detailOffer === null) return;
    const to = e.relatedTarget as Element | null;
    if (to && (detailEl.contains(to) || to.closest(".offer[data-offer]"))) return;
    keep();
    hiding = window.setTimeout(() => {
      if (!pinned) showDetail(null, false);
    }, 300);
  };
  contractsEl.addEventListener("pointerout", (e) => {
    if ((e.target as Element).closest(".offer[data-offer]")) leaving(e);
  });
  detailEl.addEventListener("pointerenter", keep);
  detailEl.addEventListener("pointerleave", leaving);
  detailEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.dataset.closeDetail !== undefined) return showDetail(null, false);
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    if (command?.type === "accept-contract") {
      heldOffers = heldOffers?.filter((o) => o.offerId !== command.offerId) ?? null;
      showDetail(null, false);
    }
    if (command) actions.run(command);
  });
  contractsEl.addEventListener("keydown", (e) => {
    const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
    if (!card || e.target !== card || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    card.click();
  });
  contractsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const tab = button?.dataset.contractsTab;
    if (tab === "offers" || tab === "sponsors") {
      contractsTab = tab;
      if (tab === "sponsors") showDetail(null, false);
      else actions.changed();
      return;
    }
    if (!button) {
      // A click (or tap) on an offer pins its detail, or unpins it if pinned already.
      const card = (e.target as Element).closest<HTMLElement>(".offer[data-offer]");
      if (card) {
        const id = Number(card.dataset.offer);
        showDetail(pinned && detailOffer === id ? null : id, true);
      }
      return;
    }
    // Each button sends the command its card gave it.
    const command = button.dataset.action === undefined ? undefined : cardCommands[Number(button.dataset.action)];
    // An offer taken leaves the board as accepted, not withdrawn.
    if (command?.type === "accept-contract") heldOffers = heldOffers?.filter((o) => o.offerId !== command.offerId) ?? null;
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
      // Closed: nothing is drawn, and the detail closes with it.
      heldOffers = null;
      detailOffer = null;
      pinned = false;
      detailEl.hidden = true;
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
        .map((t) => `<button type="button" role="tab" data-contracts-tab="${t}" aria-selected="${contractsTab === t}">${t === "offers" ? "Contracts" : "Sponsors"}</button>`)
        .join("") +
      `</div>`;
    const html =
      contractsTab === "sponsors"
        ? [tabs, sponsorsHtml(c)]
        : [tabs, ...cards.map((card) => cardHtml(card, toCommand, card.offerId === detailOffer, pinned)), ...notes.map((n) => `<p class="muted">${n}</p>`)];
    render(contractsEl, html.join(""));
    // Opening onto a guide step's offers: they're at the top, so bring the top into view.
    if (opening && contractsTab === "offers") contractsEl.querySelector(".contract.guided")?.scrollIntoView({ block: "nearest" });
    // The detail follows its offer while the window is open; it closes when the offer goes.
    const detailCard = open && contractsTab === "offers" ? cards.find((card) => card.offerId !== undefined && card.offerId === detailOffer) : undefined;
    if (!detailCard) {
      detailOffer = null;
      pinned = false;
    }
    detailEl.hidden = !detailCard;
    if (detailCard) {
      render(detailEl, detailHtml(detailCard, toCommand, pinned));
      placeDetail();
    }
  }
}

const SEP = "<small> · </small>";

/** The Sponsors tab (#145): each sponsor met, and the public interest each tier needs. */
function sponsorsHtml(report: Parameters<typeof sponsorsPage>[0]): string {
  const page = sponsorsPage(report);
  const cards = page.cards.map(
    (s) =>
      `<div class="contract sponsor"><span><strong>${esc(s.name)}</strong><br /><small class="tier">${esc(s.tier)}</small>${SEP}${s.bloc ? `<small class="bloc">${esc(s.bloc)}</small>${SEP}` : ""}` +
      `<small class="standing standing-${s.standing.level}" title="${esc(s.standing.title)}">${esc(s.standing.word)}</small><br />` +
      `<small>${s.progress}</small><br /><small>${s.leaning}</small><br /><small>${s.offers}</small></span></div>`,
  );
  return [...(page.empty ? [`<p class="muted">${page.empty}</p>`] : []), ...cards, `<p class="muted tiers-note">${page.tiers}</p>`].join("");
}

/** A card's button: it sends its command, or shows disabled with why. */
function buttonHtml(a: CardAction, command: (c: Command) => number): string {
  return a.command
    ? `<button type="button" data-action="${command(a.command)}"${a.command.type === "accept-contract" ? " data-accept" : ""}${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`
    : `<button type="button" disabled${a.title ? ` title="${esc(a.title)}"` : ""}>${esc(a.label)}</button>`;
}
const actionsHtml = (card: ContractCard, command: (c: Command) => number) =>
  card.actions.length > 1
    ? `<span class="reward-choices">${card.actions.map((a) => buttonHtml(a, command)).join("")}</span>`
    : card.actions.map((a) => buttonHtml(a, command)).join("");
/** Who offers it, what they are to us and what kind of contract it is: ordinary words in one line (#368). */
const sponsorHtml = (card: ContractCard) =>
  [
    `<small>${esc(card.sponsor)}</small>`,
    ...(card.tier ? [`<small class="tier">${esc(card.tier)}</small>`] : []),
    ...(card.bloc ? [`<small class="bloc">${esc(card.bloc)}</small>`] : []),
    `<small class="standing standing-${card.standing.level}" title="${esc(card.standing.title)}">${esc(card.standing.word)}</small>`,
  ].join(SEP);

/**
 * An offer's detail (#144): its brief, every Need ticked or crossed against
 * the station now (#124), its length and what's at risk, and its actions.
 */
function detailHtml(card: ContractCard, command: (c: Command) => number, pinned: boolean): string {
  const d = card.detail;
  if (!d) return "";
  const needs = d.needs.map(
    (n) =>
      `<li class="need marked ${n.met ? "good" : "bad"}" title="${esc(n.met ? "The station has this now" : "The station doesn't have this yet")}">${n.met ? "✓" : "✗"} ${esc(n.text)}` +
      // What would meet it, and how soon it pays for itself (#147).
      (n.payback ? `<br /><small class="payback">${esc(n.payback)}</small>` : "") +
      `</li>`,
  );
  return (
    `<header class="window-header"><h2>${esc(card.title)}</h2>${pinned ? `<button type="button" data-close-detail aria-label="Close">✕</button>` : ""}</header>` +
    `<p>${sponsorHtml(card)}</p>${d.pitch ? `<p class="pitch">“${esc(d.pitch)}”</p>` : ""}<p class="brief">${esc(d.brief)}</p>` +
    (d.host ? d.host.map((line) => `<p class="host">${esc(line)}</p>`).join("") : "") +
    (needs.length > 0 ? `<h3>Needs</h3><ul class="needs-list">${needs.join("")}</ul>` : `<p class="good">Needs nothing more.</p>`) +
    `<p class="terms">${esc(card.face?.pay ?? "")}<br /><small>${esc(d.terms)}</small></p>` +
    (d.bonus ? `<p class="bonus">Their leaning: ${esc(d.bonus)}.</p>` : "") +
    (card.rivalry ? `<p class="rivalry warn">${esc(card.rivalry)}</p>` : "") +
    (card.scrutiny ? `<p class="scrutiny warn">${esc(card.scrutiny)}</p>` : "") +
    (d.withdraw ? `<p class="withdraw">${esc(d.withdraw)}</p>` : "") +
    `<div class="detail-actions">${actionsHtml(card, command)}</div>`
  );
}

/** A contract card as markup: the card decides what it says and what its buttons send. */
function cardHtml(card: ContractCard, command: (c: Command) => number, detailed = false, pinned = false): string {
  const button = (a: CardAction) => buttonHtml(a, command);
  const buttons = actionsHtml(card, command);
  const sponsor = sponsorHtml(card);
  const tags = card.tags.map((t) => `${SEP}<small class="${t.className}">${esc(t.text)}</small>`).join("");
  if (card.state !== "running") {
    // The face (#144): title, sponsor and standing, flags, pay and one Needs verdict. A click or tap opens the detail.
    const f = card.face;
    const verdict = f ? `<small class="verdict marked ${f.verdict.ready ? "good" : "bad"}">${esc(f.verdict.text)}</small>` : "";
    return (
      `<div class="contract offer${card.state === "teaser" ? " teaser" : ""}${card.guided ? " guided" : ""}${card.held ? ` ${card.held}` : ""}${detailed ? " detailed" : ""}" data-offer="${card.offerId}" tabindex="0" aria-expanded="${detailed && pinned}" title="Click for the detail">` +
      `<span><strong>${esc(card.title)}</strong><br />${sponsor}${tags}<br /><small class="pay">${esc(f?.pay ?? "")}</small><br />${verdict}${card.rivalry ? `<br /><small class="rivalry warn">${esc(card.rivalry)}</small>` : ""}${card.scrutiny ? `<br /><small class="scrutiny warn">${esc(card.scrutiny)}</small>` : ""}</span>` +
      `<span class="face-actions">${buttons}</span></div>`
    );
  }
  const line = (l: CardLine) =>
    l.kind === "hold"
      ? `<li class="${l.tone} marked hold"${l.moduleId === undefined ? "" : ` data-point-out="${l.moduleId}" title="Hover to see where"`}><span class="light ${l.tone}"></span>${esc(l.text)}</li>`
      : l.kind === "goal"
        ? `<li class="${l.tone}">${esc(l.text)}<span class="job-bar goal-bar"><span style="width:${Math.round((l.progress ?? 0) * 100)}%"></span></span></li>`
        : `<li class="${l.tone}${/^[✓✗]/.test(l.text) ? " marked" : ""}">${esc(l.text)}</li>`;
  const tracked = card.lines.filter((l) => l.kind === "hold" || l.kind === "goal").map(line);
  const p = card.rackPicker;
  const picker = p
    ? [
        `<li><select data-experiment="${p.contractId}" aria-label="${esc(p.label)}"${p.locked ? ` disabled title="${esc(p.locked)}"` : ""}>` +
          p.options.map((o) => `<option value="${o.value}"${o.value === p.current ? " selected" : ""}>${esc(o.label)}</option>`).join("") +
          `</select></li>`,
      ]
    : [];
  const rest = card.lines.filter((l) => l.kind !== "hold" && l.kind !== "goal").map(line);
  const share = Math.round((card.elapsed?.share ?? 0) * 100);
  const comp = card.complication
    ? `<div class="complication"><small>${esc(card.complication.text)}</small><span class="reward-choices">${card.complication.actions.map(button).join("")}</span></div>`
    : "";
  return (
    `<div class="contract running"><span><strong>${esc(card.title)}</strong><br />${sponsor}${tags}<br /><small>${esc(card.terms)}</small></span>${buttons}` +
    `<span class="job-bar contract-bar" title="${esc(card.elapsed?.title ?? "")}"><span style="width:${share}%"></span></span>` +
    `<ul class="conditions">${[...tracked, ...picker, ...rest].join("")}</ul>${comp}</div>`
  );
}
