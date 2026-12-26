// The campaign's windows (#229 split them by window): Contracts and Launches in their own files, and here the
// job queue and Development. Buttons are handled by delegation on each container, so the panels can be
// patched in place every frame without losing clicks. Only what can be seen is rendered (#187).
import {
  EQUIPMENT_TYPES,
  mountKey,
  parseMountKey,
  MODULE_TYPES,
  dueForService,
  equipmentName,
  type CampaignReport,
  type Command,
  type JobReport,
  type MountRef,
  type UnlockId,
  type UnlockReport,
  type ModuleTypeId,
  type Station,
  stationReadings,
  SPACEWALK,
} from "../sim";
import { remember, remembered } from "./browserStore";
import { costText, lockedText, researchLists } from "./developmentText";
import { createFold } from "./folding";
import { foldedGroup } from "./foldedGroup";
import { bindContractsWindow } from "./contractsWindow";
import { bindLaunchesWindow } from "./launchesWindow";
import { esc } from "./html";
import { renderHtml as render } from "./renderHtml";
import { shown } from "./shown";
import { orbitAt } from "./words";

const METHOD_KEY = "orbitwright.externalMethod";

/** How external work is done, once the robotic arm is developed: a per-browser choice. */
export function externalMethod(station: Station): "arm" | undefined {
  if (!station.campaign?.developed.includes("robotic-arm")) return undefined;
  return remembered(METHOD_KEY) === "arm" ? "arm" : undefined;
}

const setExternalMethod = (method: "arm" | "spacewalk") => remember(METHOD_KEY, method);

export interface CampaignActions {
  /** Runs a command; returns whether it was accepted. */
  run(command: Command): boolean;
  current(): Station;
  changed(): void;
  /** Pick a port for an arrived module: the placement preview, then a click docks it. */
  dock(arrivalId: number, module: ModuleTypeId): void;
  /** Reopens a crew decision's pop-up. */
  decide(decisionId: number): void;
}


/** A job in player terms: "Install antenna", "Hook up lab". */
export function describeJob(job: JobReport, moduleName: string): string {
  if (job.kind === "hook-up") return `Hook up ${moduleName}`;
  if (job.kind === "unload") return `Unload ${moduleName}`;
  if (job.kind === "find-leak") return `Search the ${moduleName} for a leak`;
  if (job.kind === "patch") return `Patch the leak in the ${moduleName}`;
  if (job.kind === "fight-fire") return `Fight the fire in the ${moduleName}`;
  if (job.kind === "refit") return `Refit the burnt-out ${moduleName}`;
  if (job.kind === "review") return `Independent review, in the ${moduleName}`;
  if (job.kind === "make-extinguisher") return `Make an extinguisher in the ${moduleName}`;
  // A service in the hold (#230), done inside the module crew work in.
  if (job.kind === "service" && !job.mount) return `Service the ${job.equipment ? equipmentName(job.equipment) : "equipment"} from the hold, in the ${moduleName}`;
  if (job.kind === "repair" || job.kind === "service") {
    return `${job.kind === "repair" ? "Repair" : "Service"} the ${job.equipment ? equipmentName(job.equipment) : "equipment"} ${job.mount?.kind === "slot" ? "in" : "on"} the ${moduleName}`;
  }
  const equipment = job.equipment ? EQUIPMENT_TYPES[job.equipment].name.toLowerCase() : "equipment";
  return `${job.kind === "install" ? "Install" : "Remove"} ${equipment}`;
}

/** A row of the Jobs window's "Due for service" list (#164). */
export interface ServiceRow {
  moduleId: number;
  mount: MountRef;
  text: string;
  /** A service is already queued for it. */
  queued: boolean;
}

/** Everything past half worn, most worn first, as the Jobs window lists it (#164). */
export function serviceRows(station: Station): ServiceRow[] {
  const jobs = station.campaign?.jobs ?? [];
  return dueForService(station).map((p) => {
    const module = station.modules.find((m) => m.id === p.moduleId);
    const where = `${p.mount.kind === "slot" ? "in" : "on"} the ${module ? MODULE_TYPES[module.type].name.toLowerCase() : "module"}`;
    return {
      moduleId: p.moduleId,
      mount: p.mount,
      text: `${EQUIPMENT_TYPES[p.equipment].name} ${where} · wear ${Math.round(p.wear * 100)}%`,
      queued: jobs.some((j) => j.kind === "service" && j.moduleId === p.moduleId && j.mount?.kind === p.mount.kind && j.mount.index === p.mount.index),
    };
  });
}

export function bindCampaignPanels(actions: CampaignActions): { render(station: Station): void; reset(): void } {
  const jobsEl = document.getElementById("jobs") as HTMLElement;
  const developmentEl = document.getElementById("development") as HTMLElement;
  developmentEl.addEventListener("click", (e) => {
    const id = (e.target as Element).closest<HTMLButtonElement>("[data-develop]")?.dataset.develop;
    if (id) actions.run({ type: "develop", unlock: id as UnlockId });
    const fold = (e.target as Element).closest<HTMLElement>("[data-fold]")?.dataset.fold;
    if (fold !== undefined) {
      research.toggle(fold);
      actions.changed();
    }
  });
  jobsEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.method === undefined) return;
    setExternalMethod(select.value === "arm" ? "arm" : "spacewalk");
    actions.changed();
  });
  /** What's finished is folded away until it's asked for (#373). */
  const research = createFold();
  const contracts = bindContractsWindow(actions);
  const launches = bindLaunchesWindow(actions);

  jobsEl.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    const jobId = Number(button.dataset.job);
    if (button.dataset.cancelJob !== undefined) actions.run({ type: "cancel-job", jobId });
    if (button.dataset.to !== undefined) actions.run({ type: "move-job", jobId, to: Number(button.dataset.to) });
    if (button.dataset.service !== undefined) {
      const at = parseMountKey(button.dataset.service);
      if (at) actions.run({ type: "queue-service", moduleId: at.moduleId, mount: at.mount });
    }
  });

  return {
    /** Another station (#225): the launch being planned and the offers held in view belong to the old one. */
    reset() {
      launches.reset();
      contracts.reset();
    },
    render(station) {
      const c = stationReadings(station).campaign;
      if (!c) return;
      // Only what can be seen is rendered (#187): a window shows up to date as soon as it opens.
      launches.render(station, c);
      if (shown(jobsEl)) renderJobs(station, c);
      if (shown(developmentEl)) renderDevelopment(c);
      contracts.render(station, c);
    },
  };

  function renderJobs(station: Station, c: CampaignReport): void {
    const jobs: string[] = [];
    const name = (id: number) => {
      const m = station.modules.find((x) => x.id === id);
      return m ? MODULE_TYPES[m.type].name.toLowerCase() : "module";
    };
    c.jobs.forEach((j, i) => {
      const what = describeJob(j, name(j.moduleId));
      const state =
        j.state === "working" ? (j.fatigued ? "working: crew fatigued, slower" : j.engineerSpeed ? "working: an engineer, a quarter faster" : "working") : j.state === "paused" ? "paused: module offline" : j.method === "arm" ? "waiting for the arm" : j.behindHatch ? "waiting: a closed hatch is in the way" : "waiting for crew";
      jobs.push(
        `<div class="job list-row ${j.state}"><span><strong>${what}</strong><small>${j.method === "arm" ? "robotic arm · " : j.spacewalk ? "spacewalk · " : ""}${name(j.moduleId)} · ${state}</small></span>` +
          `<span class="job-actions">` +
          `<button type="button" data-key="sooner-${j.id}" data-job="${j.id}" data-to="${Math.max(0, i - 1)}" aria-label="Sooner: ${esc(what)}">↑</button>` +
          `<button type="button" data-key="later-${j.id}" data-job="${j.id}" data-to="${i + 1}" aria-label="Later: ${esc(what)}">↓</button>` +
          (j.kind === "hook-up" || j.kind === "unload" ? "" : `<button type="button" data-job="${j.id}" data-cancel-job aria-label="Cancel: ${esc(what)}">✕</button>`) +
          `</span>` +
          `<span class="job-bar"><span style="width:${Math.round((j.progress / j.duration) * 100)}%"></span></span></div>`,
      );
    });
    if (c.jobs.length === 0) jobs.push(`<p class="muted">No jobs. Install equipment from the cargo hold, or remove it from a module's details.</p>`);
    // Due for service (#164): everything past half worn, most worn first.
    const due = serviceRows(station);
    if (due.length > 0) {
      jobs.push(`<h3 class="due list-name">Due for service</h3>`);
      for (const row of due) {
        jobs.push(
          `<div class="job list-row due"><span>${row.text}</span><span class="job-actions">` +
            (row.queued ? `<small>queued</small>` : `<button type="button" data-service="${mountKey(row.moduleId, row.mount)}">Service</button>`) +
            `</span></div>`,
        );
      }
    }
    if (station.campaign?.developed.includes("robotic-arm")) {
      const arm = externalMethod(station) === "arm";
      jobs.push(
        `<label class="setting">External work <select data-method>` +
          `<option value="spacewalk"${arm ? "" : " selected"}>Spacewalk (${SPACEWALK.crew} crew)</option>` +
          `<option value="arm"${arm ? " selected" : ""}>Robotic arm (no crew, slower)</option></select></label>`,
      );
    }
    render(jobsEl, jobs.join(""));
  }

  function renderDevelopment(c: CampaignReport): void {
    const row = (u: UnlockReport) => {
      const cost = costText(u);
      const state =
        u.status === "developing"
          ? `<small>ready at orbit ${orbitAt(u.readyAt ?? 0)}</small>`
          : u.status === "locked"
            ? `<small${u.bloc ? " data-exclusive" : ""}>${esc(lockedText(u, c.chapter))}</small>`
            : u.status === "available"
              ? `<button type="button" data-key="develop-${u.id}" data-develop="${u.id}" aria-label="Develop: ${esc(u.name)}">Develop</button>`
              : "";
      return (
        `<li class="list-row unlock"><span><strong>${esc(u.name)}</strong><small>${esc(u.description)}</small>` +
        (cost && u.status !== "developed" ? `<span class="cost">${esc(cost)}</span>` : "") +
        `</span>${state}</li>`
      );
    };
    const { lists, finished } = researchLists(c.unlocks, c.chapter);
    render(
      developmentEl,
      lists.map((l) => `<h3 class="list-name">${l.title}</h3><ul class="list-rows">${l.unlocks.map(row).join("")}</ul>`).join("") +
        (finished.length > 0 ? foldedGroup({ key: "finished", title: "Finished", figure: String(finished.length) }, research.open === "finished", () => `<ul class="list-rows">${finished.map(row).join("")}</ul>`) : "") ||
        `<p class="muted">Nothing to develop yet.</p>`,
    );
  }
}
