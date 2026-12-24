// The build panel's buttons: one per module type, equipment type and overlay.
import type { Renderer } from "pixi.js";
import { EQUIPMENT_TYPES, MODULE_TYPES, sizeText, type EquipmentType, type EquipmentTypeId, type ModuleTypeId } from "../sim";
import { OVERLAYS, type OverlayKind } from "../view/overlays";
import { partPicture } from "../view/partPicture";
import { esc } from "./html";
import { plural } from "./words";

export interface BuildPanelActions {
  pickModule(id: ModuleTypeId): void;
  pickEquipment(id: EquipmentTypeId): void;
  toggleOverlay(kind: OverlayKind): void;
}

/** Modules the player can build in the sandbox: not the campaign's escape vehicle, which arrives with its crew. */
export const BUILDABLE_MODULES = (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter((id) => MODULE_TYPES[id].buildable);

/** Equipment the player can fit: not what comes built into its module (E12). */
export const BUILDABLE_EQUIPMENT = (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).filter((id) => !(EQUIPMENT_TYPES[id] as EquipmentType).builtIn);

/** How big a part's picture is, in px. */
const PICTURE = 44;

/** The number key that picks a module, for the first nine in the palette's order. */
export const moduleKey = (id: ModuleTypeId): string | undefined => {
  const index = BUILDABLE_MODULES.indexOf(id);
  return index >= 0 && index < 9 ? String(index + 1) : undefined;
};

export function buildPanel(actions: BuildPanelActions): void {
  const modules = document.getElementById("modules") as HTMLElement;
  const inSlots = document.getElementById("equipment-slots") as HTMLElement;
  const onHardpoints = document.getElementById("equipment-hardpoints") as HTMLElement;
  const overlays = document.getElementById("overlays") as HTMLElement;

  // The systems strip's chips toggle the network overlays; Limits and Wear keep their own buttons.
  for (const { kind, name, key } of OVERLAYS.filter((o) => o.kind === "bottlenecks" || o.kind === "wear")) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.overlay = kind;
    button.className = `net ${kind}`;
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = `${name} <kbd>${key.toUpperCase()}</kbd>`;
    button.addEventListener("click", () => actions.toggleOverlay(kind));
    overlays.appendChild(button);
  }
  BUILDABLE_MODULES.forEach((id) => {
    const type = MODULE_TYPES[id];
    const key = moduleKey(id);
    const slots = type.slots > 0 ? ` · ${plural(type.slots, "slot")}` : "";
    modules.appendChild(partButton(id, type.name, type.does, `${sizeText(id)}${slots}`, () => actions.pickModule(id), key));
  });
  BUILDABLE_EQUIPMENT.forEach((id) => {
    const type: EquipmentType = EQUIPMENT_TYPES[id];
    const list = type.mount === "internal" ? inSlots : onHardpoints;
    list.appendChild(partButton(id, type.name, type.does, "", () => actions.pickEquipment(id)));
  });
}

/** One part (#340): its picture, its name and key, what it does, and any other facts. */
function partButton(id: ModuleTypeId | EquipmentTypeId, name: string, does: string, facts: string, pick: () => void, key?: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.id = id;
  button.className = "part";
  if (key) button.setAttribute("aria-keyshortcuts", key);
  button.innerHTML =
    `<span class="part-picture" aria-hidden="true"></span>` +
    `<span class="part-text"><span class="part-name">${esc(name)}</span> <span class="part-does">${esc(does)}</span>${facts ? ` <small>${esc(facts)}</small>` : ""}</span>` +
    (key ? `<kbd aria-hidden="true">${key}</kbd>` : "");
  button.addEventListener("click", pick);
  return button;
}

/** Draws each part's picture, once there's a renderer to draw them with. */
export function drawPartPictures(renderer: Renderer): void {
  for (const button of document.querySelectorAll<HTMLElement>(".part[data-id]")) {
    button.querySelector(".part-picture")!.replaceChildren(partPicture(renderer, button.dataset.id as ModuleTypeId | EquipmentTypeId, PICTURE));
  }
}
