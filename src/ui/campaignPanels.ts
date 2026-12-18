// The campaign's windows (#229 split them by window): Contracts and Launches in their own files, and here the
// job queue and Development. Buttons are handled by delegation on each container, so the panels can be
// patched in place every frame without losing clicks. Only what can be seen is rendered (#187).
import {
  EQUIPMENT_TYPES,
  mountKey,
  parseMountKey,
  MODULE_TYPES,
  TICKS_PER_ORBIT,
  dueForService,
  equipmentName,
  type CampaignReport,
  type Command,
  type JobReport,
  type MountRef,
  type UnlockId,
  type ModuleTypeId,
  type Station,
  stationReadings,
} from "../sim";
import { money } from "./contractCards";
import { bindContractsWindow } from "./contractsWindow";
import { bindLaunchesWindow } from "./launchesWindow";
import { esc } from "./html";
import { renderHtml as render } from "./renderHtml";
import { shown } from "./shown";

const METHOD_KEY = "orbitwright.externalMethod";

/** How external work is done, once the robotic arm is developed: a per-browser choice. */
export function externalMethod(station: Station): "arm" | undefined {
  if (!station.campaign?.developed.includes("robotic-arm")) return undefined;
  try {
    return localStorage.getItem(METHOD_KEY) === "arm" ? "arm" : undefined;
  } catch {
    return undefined;
  }
}

function setExternalMethod(method: "arm" | "spacewalk"): void {
  try {
    localStorage.setItem(METHOD_KEY, method);
  } catch {
    // Storage blocked: the choice just won't be remembered.
  }
}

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

const orbitOfTick = (tick: number) => Math.floor(tick / TICKS_PER_ORBIT) + 1;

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
  });
  jobsEl.addEventListener("change", (e) => {
    const select = e.target as HTMLSelectElement;
    if (select.dataset.method === undefined) return;
    setExternalMethod(select.value === "arm" ? "arm" : "spacewalk");
    actions.changed();
  });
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
        `<div class="job ${j.state}"><span>${what}<br /><small>${j.method === "arm" ? "robotic arm · " : j.spacewalk ? "spacewalk · " : ""}${name(j.moduleId)} · ${state}</small></span>` +
          `<span class="job-actions">` +
          `<button type="button" data-job="${j.id}" data-to="${Math.max(0, i - 1)}" aria-label="Sooner: ${esc(what)}">↑</button>` +
          `<button type="button" data-job="${j.id}" data-to="${i + 1}" aria-label="Later: ${esc(what)}">↓</button>` +
          (j.kind === "hook-up" || j.kind === "unload" ? "" : `<button type="button" data-job="${j.id}" data-cancel-job aria-label="Cancel: ${esc(what)}">✕</button>`) +
          `</span>` +
          `<span class="job-bar"><span style="width:${Math.round((j.progress / j.duration) * 100)}%"></span></span></div>`,
      );
    });
    if (c.jobs.length === 0) jobs.push(`<p class="muted">No jobs. Install equipment from the cargo hold, or remove it from a module's inspector.</p>`);
    // Due for service (#164): everything past half worn, most worn first.
    const due = serviceRows(station);
    if (due.length > 0) {
      jobs.push(`<h3 class="due">Due for service</h3>`);
      for (const row of due) {
        jobs.push(
          `<div class="job due"><span>${row.text}</span><span class="job-actions">` +
            (row.queued ? `<small>queued</small>` : `<button type="button" data-service="${mountKey(row.moduleId, row.mount)}">Service</button>`) +
            `</span></div>`,
        );
      }
    }
    if (station.campaign?.developed.includes("robotic-arm")) {
      const arm = externalMethod(station) === "arm";
      jobs.push(
        `<label class="setting">External work <select data-method>` +
          `<option value="spacewalk"${arm ? "" : " selected"}>Spacewalk (2 crew)</option>` +
          `<option value="arm"${arm ? " selected" : ""}>Robotic arm (no crew, slower)</option></select></label>`,
      );
    }
    render(jobsEl, jobs.join(""));
  }

  function renderDevelopment(c: CampaignReport): void {
    const development = c.unlocks
      .filter((u) => u.status !== "locked" || u.chapter === c.chapter + 1)
      .map((u) => {
        const state =
          u.status === "developed"
            ? `<span class="good">Ready</span>`
            : u.status === "developing"
              ? `<small>ready at orbit ${orbitOfTick(u.readyAt ?? 0)}</small>`
              : u.status === "locked"
                ? `<small>chapter ${u.chapter}</small>`
                : `<button type="button" data-develop="${u.id}">Develop</button>`;
        const off = u.discount > 0 && u.status === "available" ? ` (${money(Math.min(u.price, u.discount))} off, won from a contract)` : "";
        const cost = u.price > 0 ? ` · ${money(Math.max(0, u.price - u.discount))}${off}, ${u.orbits} orbits` : "";
        return `<div class="contract"><span><strong>${u.name}</strong><br /><small>${u.description}${cost}</small></span>${state}</div>`;
      });
    render(developmentEl, development.join("") || `<p class="muted">Nothing to develop yet.</p>`);
  }
}
