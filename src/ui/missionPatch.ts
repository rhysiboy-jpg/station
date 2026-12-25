// The mission's name and patch in the panels (#296): the designer on the New
// game screen and in a dialog of its own, and the patch shown in the game menu and on
// mission control's briefing. The patch lives in the station (sim/mission.ts).
import {
  MISSION_NAME_MAX,
  PATCH_COLOURS,
  PATCH_SHAPES,
  PATCH_SYMBOLS,
  readyMission,
  tidyMissionName,
  withPatchColour,
  type MissionPatch,
  type PatchColour,
  type PatchRole,
  type PatchShape,
  type PatchSymbol,
} from "../sim";
import { patchSvg } from "../view/patchArt";
import { answered } from "./dialogs";

const options = (named: Record<string, string>) => Object.entries(named).map(([id, name]) => `<option value="${id}">${name}</option>`).join("");
const choice = (label: string, id: string, inside: string) => `<label class="field">${label}<select data-choice="${id}">${inside}</select></label>`;

/** Another ready-made mission, never the patch showing now. */
export function surprise(now: MissionPatch, random: () => number = Math.random): MissionPatch {
  const look = (m: MissionPatch) => [m.shape, m.symbol, m.ground, m.symbolColour, m.trim].join();
  let seed = Math.floor(random() * 2 ** 32);
  while (look(readyMission(seed)) === look(now)) seed++;
  return readyMission(seed);
}

export interface PatchDesigner {
  /** The mission as designed; a name left blank keeps the ready-made one. */
  read(): MissionPatch;
  /** Shows this mission. `named`: the player chose its name, so Surprise me leaves it alone. */
  show(mission: MissionPatch, named: boolean): void;
  focus(): void;
}

/** Fills `host` with a patch, the choices that make it, and Surprise me. */
export function patchDesigner(host: HTMLElement): PatchDesigner {
  host.classList.add("patch-designer");
  host.innerHTML =
    `<div class="patch-preview"><div class="patch" data-preview></div><button type="button" class="screen-button small" data-surprise title="Another ready-made patch. A name you've typed stays.">Surprise me</button></div>` +
    `<div class="patch-choices">` +
    `<label class="field">Mission name<input type="text" maxlength="${MISSION_NAME_MAX}" autocomplete="off" spellcheck="false" data-choice="name" data-first /></label>` +
    choice("Shape", "shape", options(PATCH_SHAPES)) +
    choice("Symbol", "symbol", options(PATCH_SYMBOLS)) +
    choice("Background", "ground", options(PATCH_COLOURS)) +
    choice("Symbol colour", "symbolColour", options(PATCH_COLOURS)) +
    choice("Trim", "trim", `<option value="">None</option>${options(PATCH_COLOURS)}`) +
    `</div>`;
  const preview = host.querySelector("[data-preview]") as HTMLElement;
  const name = host.querySelector('input[data-choice="name"]') as HTMLInputElement;
  const selects = [...host.querySelectorAll<HTMLSelectElement>("select[data-choice]")];
  let mission = readyMission(0);
  let named = false;

  const read = (): MissionPatch => ({ ...mission, name: tidyMissionName(name.value) || mission.name });
  const draw = (): void => {
    for (const select of selects) select.value = mission[select.dataset.choice as keyof MissionPatch] ?? "";
    preview.innerHTML = patchSvg(read());
  };
  const show = (next: MissionPatch, byPlayer: boolean): void => {
    mission = next;
    named = byPlayer;
    name.value = next.name;
    name.placeholder = next.name;
    // Typing replaces a name that came ready-made.
    if (!byPlayer) name.select();
    draw();
  };

  name.addEventListener("input", () => {
    named = tidyMissionName(name.value) !== "";
    draw();
  });
  for (const select of selects) {
    select.addEventListener("change", () => {
      const id = select.dataset.choice;
      if (id === "shape") mission = { ...mission, shape: select.value as PatchShape };
      else if (id === "symbol") mission = { ...mission, symbol: select.value as PatchSymbol };
      else mission = withPatchColour(mission, id as PatchRole, (select.value || undefined) as PatchColour | undefined);
      draw();
    });
  }
  host.querySelector("[data-surprise]")?.addEventListener("click", () => {
    const next = surprise(mission);
    show(named ? { ...next, name: read().name } : next, named);
  });
  draw();
  return { read, show, focus: () => name.focus() };
}

let designer: PatchDesigner | undefined;

/** Lets the player change a mission's name and patch. Null if they leave it as it is. */
export async function changeMission(mission: MissionPatch): Promise<MissionPatch | null> {
  designer ??= patchDesigner(document.getElementById("patch-dialog-designer") as HTMLElement);
  designer.show(mission, true);
  const closing = answered(document.getElementById("patch-dialog") as HTMLDialogElement);
  designer.focus();
  return (await closing) === "save" ? designer.read() : null;
}

/** A patch beside its mission's name, as plain text. */
export function showMission(host: HTMLElement, mission: MissionPatch): void {
  const patch = document.createElement("div");
  patch.className = "patch";
  patch.innerHTML = patchSvg(mission);
  host.replaceChildren(patch, Object.assign(document.createElement("span"), { className: "mission-name", textContent: mission.name }));
}

/** What a mission's exported save, or a picture of it, is called: its name in letters and digits, and the orbit. */
export function exportName(mission: MissionPatch, orbit: number, kind: "json" | "png" = "json"): string {
  const name = mission.name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${name || "orbitwright-station"}-orbit-${orbit}.${kind}`;
}
