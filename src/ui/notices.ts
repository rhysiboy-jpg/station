// Things that happen while the player looks elsewhere: a notice when a launch
// arrives (with a Dock button for a module), when a module finishes docking,
// and when a contract ends (an outcome notice: what it paid or cost, and for a
// failure why, staying until dismissed), when a contract's complication comes
// (its new terms, to take or refuse), and the news ticker along the bottom bar,
// showing each new story in turn.
import { complicationWords, outcomeWords } from "./contractCards";
import { isSpacecraft, MODULE_TYPES, type ModuleTypeId, type Station, stationReadings } from "../sim";

/** How long a notice stays, in ms, unless it's waiting for the player. */
const NOTICE_MS = 7000;
/** How long a met contract's card stays, in ms of real time, whatever the game speed (#120). */
export const MET_CARD_MS = 8000;

export interface NoticeActions {
  dock(arrivalId: number, module: ModuleTypeId): void;
  /** A spacecraft has arrived: it gets the docking pop-up rather than a notice. False if its pop-up has to wait (something is being placed), to be asked again next time. */
  spacecraftArrived(arrivalId: number): boolean;
  openMoney(): void;
  openContracts(): void;
  /** Answer a contract's complication: take the new terms, or carry on with the old. */
  decideComplication(contractId: number, take: boolean): void;
  /** A complication's notice was dismissed: the player put it off. */
  putOffComplication(contractId: number): void;
}

export interface Notices {
  render(station: Station): void;
  /** Forget what's been seen: a different station is loaded, so nothing in it is news. */
  reset(station: Station): void;
}

export function bindNotices(actions: NoticeActions): Notices {
  const stack = document.getElementById("notices") as HTMLElement;
  const ticker = document.getElementById("ticker") as HTMLElement;
  const tickerText = document.getElementById("ticker-text") as HTMLElement;
  let seenArrivals = new Set<number>();
  let docking = new Set<number>();
  let newsSeen = "";
  let outcomesSeen = 0;
  /** Contracts whose complication has had its notice. */
  let complicationsSeen = new Set<number>();
  /** Complication notices still showing, by contract: closed once it's answered anywhere. */
  const complicationNotices = new Map<number, HTMLElement>();

  ticker.addEventListener("click", () => actions.openMoney());

  type Action = { label: string; act: () => void };
  const notice = (
    text: string,
    button?: Action | Action[],
    options: { className?: string; sticky?: boolean; dismissed?: () => void; fadeMs?: number } = {},
  ) => {
    const el = document.createElement("div");
    el.className = `notice${options.className ? ` ${options.className}` : ""}`;
    el.setAttribute("role", "status");
    const p = document.createElement("span");
    p.textContent = text;
    el.append(p);
    const remove = () => el.remove();
    for (const action of button === undefined ? [] : Array.isArray(button) ? button : [button]) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = action.label;
      b.addEventListener("click", () => {
        action.act();
        remove();
      });
      el.append(b);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "notice-close";
    close.setAttribute("aria-label", "Dismiss");
    close.textContent = "✕";
    close.addEventListener("click", () => {
      options.dismissed?.();
      remove();
    });
    el.append(close);
    stack.append(el);
    // A notice that offers an action, or a failure, waits for the player; others fade, or
    // fade after `fadeMs` even with a button. Hovering pauses a fading notice; leaving resumes
    // it with the time it had left (#136). Real time: game speed and pause don't touch it.
    const fadeMs = options.fadeMs ?? (!button && !options.sticky ? NOTICE_MS : undefined);
    if (fadeMs !== undefined) {
      let left = fadeMs;
      let started = performance.now();
      let timer = setTimeout(remove, left);
      el.dataset.fades = String(fadeMs);
      el.addEventListener("pointerenter", () => {
        clearTimeout(timer);
        left = Math.max(0, left - (performance.now() - started));
      });
      el.addEventListener("pointerleave", () => {
        clearTimeout(timer);
        started = performance.now();
        timer = setTimeout(remove, left);
      });
    }
    return el;
  };

  const snapshot = (station: Station) => {
    const c = stationReadings(station).campaign;
    seenArrivals = new Set(c?.arrivals.map((a) => a.id) ?? []);
    docking = new Set(station.modules.filter((m) => m.attachment?.stage === "docking").map((m) => m.id));
    newsSeen = c ? storyKey(c.news) : "";
    outcomesSeen = c?.outcomes.at(-1)?.id ?? 0;
    complicationsSeen = new Set(c?.contracts.filter((k) => k.complication !== undefined).map((k) => k.id) ?? []);
  };

  return {
    reset(station) {
      stack.replaceChildren();
      complicationNotices.clear();
      snapshot(station);
      tickerText.textContent = "";
      ticker.title = "Open money and the news";
    },
    render(station) {
      const c = stationReadings(station).campaign;
      ticker.hidden = !c;
      if (!c) return;

      const waiting = new Set<number>();
      for (const a of c.arrivals) {
        if (seenArrivals.has(a.id)) continue;
        if (isSpacecraft(a.module)) {
          if (!actions.spacecraftArrived(a.id)) waiting.add(a.id);
          continue;
        }
        const name = MODULE_TYPES[a.module].name;
        const text = `${name} arrived. Choose a port for it to dock at.`;
        notice(text, { label: "Dock…", act: () => actions.dock(a.id, a.module) });
      }
      const nowDocking = new Set(station.modules.filter((m) => m.attachment?.stage === "docking").map((m) => m.id));
      for (const id of docking) {
        const m = station.modules.find((x) => x.id === id);
        if (!nowDocking.has(id) && m) {
          notice(
            m.attachment?.stage === "hook-up"
              ? `The ${MODULE_TYPES[m.type].name.toLowerCase()} has docked. Its hook-up spacewalk is in the job queue.`
              : `The ${MODULE_TYPES[m.type].name.toLowerCase()} has docked and is connected.`,
          );
        }
      }
      seenArrivals = new Set(c.arrivals.map((a) => a.id).filter((id) => !waiting.has(id)));

      // Contracts that have ended: met in green and fading; failed in red, saying why, until dismissed.
      for (const o of c.outcomes) {
        if (o.id <= outcomesSeen) continue;
        notice(
          outcomeWords(o),
          { label: "Contracts", act: () => actions.openContracts() },
          o.met ? { className: "outcome met", fadeMs: MET_CARD_MS } : { className: "outcome failed", sticky: true },
        );
      }
      outcomesSeen = Math.max(outcomesSeen, c.outcomes.at(-1)?.id ?? 0);

      // A complication has come: its new terms, to take or refuse. It waits for an answer.
      for (const k of c.contracts) {
        if (k.complication !== "pending" || complicationsSeen.has(k.id)) continue;
        complicationsSeen.add(k.id);
        const comp = k.contract.complication;
        if (!comp) continue;
        const el = notice(
          `${k.contract.title}: ${complicationWords(comp)}`,
          [
            { label: "Take new terms", act: () => actions.decideComplication(k.id, true) },
            { label: "Carry on", act: () => actions.decideComplication(k.id, false) },
          ],
          { className: "outcome complication", sticky: true, dismissed: () => actions.putOffComplication(k.id) },
        );
        complicationNotices.set(k.id, el);
      }
      for (const [id, el] of complicationNotices) {
        if (c.contracts.some((k) => k.id === id && k.complication === "pending")) continue;
        el.remove();
        complicationNotices.delete(id);
      }
      docking = nowDocking;

      // The ticker shows the newest story, sliding in when it changes; a game just opened shows its last one as it stood.
      const latest = c.news.at(-1);
      const fresh = storyKey(c.news) !== newsSeen;
      if (latest && (fresh || tickerText.textContent === "")) {
        newsSeen = storyKey(c.news);
        const change = latest.change === 0 ? "" : ` (${latest.change > 0 ? "+" : "−"}${Math.abs(latest.change).toFixed(0)} interest)`;
        tickerText.textContent = `${latest.text}${change}`;
        ticker.title = `${latest.text}${change} (click for money and all the news)`;
        tickerText.className = latest.change < 0 ? "bad" : latest.change > 0 ? "good" : "";
        if (fresh) {
          void tickerText.offsetWidth; // restart the slide-in
          tickerText.classList.add("fresh");
        }
      } else if (!latest && tickerText.textContent === "") {
        tickerText.textContent = "No news yet. What happens on the station makes the news.";
      }
    },
  };
}

/**
 * Which story the ticker last showed (#225): its tick alone would miss a second
 * story in the same tick, such as one the player's choice made while paused.
 */
export function storyKey(news: readonly { tick: number; text: string }[]): string {
  const latest = news.at(-1);
  return latest ? `${latest.tick}:${news.length}:${latest.text}` : "";
}
