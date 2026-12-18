// The crew pop-up (campaign): once a crew capsule has docked beside an older
// escape vehicle, keep the old one (more seats, its docking port stays taken)
// or send it home empty (its docking port is freed). Both stay until the
// player chooses; "Later" leaves the choice in Launches. For a crew rotation,
// it says who leaves, when, and which port frees, and asks which vehicle the
// old crew go home in.
import { connectionsOf, goingHomeChoices, MODULE_TYPES, TICKS_PER_SECOND_AT_1X, type Station, stationReadings } from "../sim";
import { crewLine } from "./fatigueText";
import { esc } from "./html";

export interface CrewPopupActions {
  current(): Station;
  /** Keep every vehicle (null) or send one home; false if the game refused (it says why). */
  decide(decisionId: number, sendHome: number | null): boolean;
  /** Fatigue (#236): name the old crew a rotation sends home; false if the game refused. */
  chooseGoingHome?(decisionId: number, members: number[]): boolean;
  /** The player opened this Decision (it's in front of them again), or put it off with Later. */
  bringBack?(decisionId: number): void;
  putOff?(decisionId: number): void;
  /** True while it must wait to open by itself: another pop-up has the place, or a tool is in hand (#225). */
  waiting?(): boolean;
}

export interface CrewPopup {
  open(decisionId: number): void;
  /** Closes it without putting the Decision off: it comes back once the pop-up place is free (#225). */
  close(): void;
  /** Another station (#225): forget the Decisions put off with Later, and close. */
  reset(): void;
  isOpen(): boolean;
  render(station: Station): void;
}

export function bindCrewPopup(actions: CrewPopupActions): CrewPopup {
  const popup = document.getElementById("crew-popup") as HTMLElement;
  const text = document.getElementById("crew-popup-text") as HTMLElement;
  const choices = document.getElementById("crew-choices") as HTMLElement;
  const goingHome = document.getElementById("crew-going-home") as HTMLElement;
  let decisionId: number | null = null;
  /** Decisions put off with Later: not opened again by themselves. */
  const later = new Set<number>();
  let shown = "";

  const title = document.getElementById("crew-popup-title") as HTMLElement;
  const close = () => {
    decisionId = null;
    shown = "";
    popup.hidden = true;
    goingHome.hidden = true;
    goingHome.innerHTML = "";
  };
  choices.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("[data-choice]");
    if (!button || button.disabled || decisionId === null) return;
    const choice = button.dataset.choice === "keep" ? null : Number(button.dataset.choice);
    // Picking a rotation's vehicle settles it; it isn't asked again.
    if (actions.decide(decisionId, choice)) {
      later.add(decisionId);
      close();
    }
  });
  // Fatigue (#236): toggle who goes home. Past the rotation's number, the earliest picked drops off.
  goingHome.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("[data-member]");
    const station = actions.current();
    const rotation = station.campaign?.decisions.find((d) => d.id === decisionId)?.rotation;
    if (!button || decisionId === null || !rotation) return;
    const id = Number(button.dataset.member);
    const now = rotation.goingHome ?? [];
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id].slice(-rotation.crew);
    actions.chooseGoingHome?.(decisionId, next);
  });
  document.getElementById("crew-popup-later")?.addEventListener("click", () => {
    if (decisionId !== null) {
      later.add(decisionId);
      actions.putOff?.(decisionId);
    }
    close();
  });

  /** Where an escape vehicle is docked, in words. */
  const whereIs = (station: Station, id: number) => {
    const link = connectionsOf(station).find((c) => c.a.moduleId === id || c.b.moduleId === id);
    if (!link) return "";
    const host = link.a.moduleId === id ? link.b : link.a;
    const module = station.modules.find((m) => m.id === host.moduleId);
    return module ? ` at the ${MODULE_TYPES[module.type].name.toLowerCase()}'s ${host.port.side} docking port` : "";
  };

  const render = (station: Station) => {
    const c = stationReadings(station).campaign;
    // A different station (a sandbox, or another save): nothing here to decide.
    if (!c) {
      later.clear();
      return close();
    }
    if (decisionId === null) {
      // Another pop-up has the place, or a tool is in hand (#225): it waits.
      if (actions.waiting?.()) return;
      const next = c.decisions.find((d) => !later.has(d.id));
      if (!next) return;
      decisionId = next.id;
      popup.hidden = false;
      actions.bringBack?.(next.id);
    }
    const decision = c.decisions.find((d) => d.id === decisionId);
    if (!decision) return close();
    const crew = station.modules.reduce((sum, m) => sum + m.crew, 0);
    if (decision.rotation) {
      const r = decision.rotation;
      const leaving = r.leaving ?? decision.oldVehicles[0] ?? null;
      const seconds = Math.max(0, Math.ceil((r.handoverUntil - station.tick) / TICKS_PER_SECOND_AT_1X));
      const people = goingHomeChoices(station, decision.id);
      const picked = station.campaign?.decisions.find((d) => d.id === decision.id)?.rotation?.goingHome ?? [];
      const key = `r${decision.id}:${leaving}:${decision.oldVehicles.join(",")}:${picked.join(",")}:${people.map((p) => `${p.id}${p.fatigued ? "f" : ""}`).join(",")}`;
      // The countdown changes every second; the buttons only when the choice does.
      const port = leaving === null ? "" : whereIs(station, leaving).replace(" at the", " the");
      text.textContent =
        `Crew rotation: ${r.crew} new crew have arrived to replace ${r.crew} of the old. After the handover (${seconds}s at 1×), ` +
        `${r.crew} old crew go home in the escape vehicle picked below${port ? `, freeing${port}` : ""}.`;
      if (key === shown) return;
      shown = key;
      title.textContent = "Crew rotation";
      choices.innerHTML = decision.oldVehicles
        .map(
          (id) =>
            `<button type="button" data-choice="${id}" aria-pressed="${id === leaving}">They go home in the escape vehicle${whereIs(station, id)}</button>`,
        )
        .join("");
      goingHome.hidden = people.length === 0;
      goingHome.innerHTML =
        people.length === 0
          ? ""
          : `<p class="small">Who goes home: pick up to ${r.crew}. Anyone not picked is chosen longest aboard first.</p>` +
            people
              .map((p) => `<button type="button" data-member="${p.id}" aria-pressed="${picked.includes(p.id)}"${p.fatigued ? ' class="fatigued"' : ""}>${esc(crewLine(p))}</button>`)
              .join("");
      return;
    }
    goingHome.hidden = true;
    title.textContent = "New crew aboard";
    const key = `${decision.id}:${c.seats}:${crew}:${decision.oldVehicles.map((id) => `${id}-${station.modules.find((m) => m.id === id)?.crew}`).join(",")}`;
    if (key === shown) return;
    shown = key;
    const seats = MODULE_TYPES["crew-vehicle"].seats;
    text.textContent =
      `The new crew's escape vehicle has docked, so there are ${c.seats} escape seats for ${crew} crew. ` +
      `Keep the old escape vehicle for the extra seats (its docking port stays taken), or send it home empty to free its docking port.`;
    choices.innerHTML =
      `<button type="button" data-choice="keep">Keep it · ${c.seats} seats</button>` +
      decision.oldVehicles
        .map((id) => {
          const vehicle = station.modules.find((m) => m.id === id);
          const left = c.seats - seats;
          const why = vehicle && vehicle.crew > 0 ? "Crew are aboard it: move them out first." : crew > left ? `Its seats are needed: ${left} seats would be left for ${crew} crew.` : "";
          return `<button type="button" data-choice="${id}"${why ? ` disabled title="${esc(why)}"` : ""}>Send it home empty · ${left} seats${whereIs(station, id) ? `, frees the port${whereIs(station, id).replace(" at the", " on the")}` : ""}</button>`;
        })
        .join("");
  };

  return {
    open(id) {
      later.delete(id);
      decisionId = id;
      actions.bringBack?.(id);
      shown = "";
      popup.hidden = false;
      render(actions.current());
    },
    close,
    reset() {
      later.clear();
      close();
    },
    isOpen: () => decisionId !== null,
    render,
  };
}
