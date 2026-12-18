// The crew roles pop-up (#172): when chapter 5 opens, after its briefing, the
// player makes each of the crew aboard a scientist or an engineer. It must be
// answered, once; new crew bring their roles with them after that.
import { CREW_ROLES, crewByRole, type Station } from "../sim";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const percent = (x: number) => `${Math.round(x * 100)}%`;

/** What each role is good at, in a line each. */
export const ROLE_TEXT = {
  scientist: `Scientists tend lab racks, running experiments ${percent(CREW_ROLES.scientistRackBoost)} faster.`,
  engineer: `Engineers service, repair, patch, find leaks, fight fires and refit ${percent(CREW_ROLES.engineerJobBoost)} faster.`,
} as const;

/** The pop-up's choice: how many scientists, kept between none and the whole crew, and the line saying so. */
export function rolesChoice(crew: number, scientists: number): { scientists: number; engineers: number; summary: string } {
  const s = Math.max(0, Math.min(crew, Math.round(scientists)));
  return { scientists: s, engineers: crew - s, summary: `${plural(s, "scientist")} and ${plural(crew - s, "engineer")}.` };
}

export interface RolesPopupActions {
  /** Set the roles; false if the game refused (it says why). */
  choose(scientists: number): boolean;
  /** Pause through the clock while it's open (#224). */
  pause(): void;
  /** It's closed: the clock may resume. */
  resume(): void;
  /** True while it must wait to open: the shelter prompt has the pop-up place (#225). */
  waiting?(): boolean;
}

export interface RolesPopup {
  isOpen(): boolean;
  render(station: Station): void;
}

export function bindRolesPopup(actions: RolesPopupActions): RolesPopup {
  const popup = document.getElementById("roles-popup") as HTMLElement;
  const summary = document.getElementById("roles-summary") as HTMLElement;
  const count = document.getElementById("roles-scientists") as HTMLElement;
  const fewer = document.getElementById("roles-fewer") as HTMLButtonElement;
  const more = document.getElementById("roles-more") as HTMLButtonElement;
  const confirm = document.getElementById("roles-confirm") as HTMLButtonElement;
  (document.getElementById("roles-scientist-text") as HTMLElement).textContent = ROLE_TEXT.scientist;
  (document.getElementById("roles-engineer-text") as HTMLElement).textContent = ROLE_TEXT.engineer;
  let crew = 0;
  let scientists = 0;

  const show = () => {
    const c = rolesChoice(crew, scientists);
    scientists = c.scientists;
    count.textContent = String(c.scientists);
    summary.textContent = `Your ${plural(crew, "crew member")}: ${c.summary}`;
    fewer.disabled = c.scientists === 0;
    more.disabled = c.scientists === crew;
  };
  fewer.addEventListener("click", () => ((scientists -= 1), show()));
  more.addEventListener("click", () => ((scientists += 1), show()));
  confirm.addEventListener("click", () => {
    if (actions.choose(scientists)) {
      popup.hidden = true;
      actions.resume();
    }
  });

  return {
    isOpen: () => !popup.hidden,
    render(station) {
      const roles = station.campaign?.roles;
      if (!roles || roles.chosen) {
        if (!popup.hidden) actions.resume();
        popup.hidden = true;
        return;
      }
      // It waits for the chapter's briefing to be read.
      const briefing = document.getElementById("briefing");
      if (popup.hidden && (!briefing || briefing.hidden) && !actions.waiting?.()) {
        popup.hidden = false;
        const aboard = crewByRole(station);
        crew = aboard.scientists + aboard.engineers;
        scientists = roles.scientists;
        show();
        actions.pause();
      }
    },
  };
}
