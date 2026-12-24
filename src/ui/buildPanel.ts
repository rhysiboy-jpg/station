// The build panel's buttons: one per module type, equipment type and overlay.
import { EQUIPMENT_TYPES, MODULE_TYPES, sizeText, type EquipmentType, type EquipmentTypeId, type ModuleTypeId } from "../sim";
import { OVERLAYS, type OverlayKind } from "../view/overlays";
import { equipmentLook } from "../view/equipmentLook";

export interface BuildPanelActions {
  pickModule(id: ModuleTypeId): void;
  pickEquipment(id: EquipmentTypeId): void;
  toggleOverlay(kind: OverlayKind): void;
}

/** Modules the player can build in the sandbox: not the campaign's escape vehicle, which arrives with its crew. */
export const BUILDABLE_MODULES = (Object.keys(MODULE_TYPES) as ModuleTypeId[]).filter((id) => MODULE_TYPES[id].buildable);

/** The number key that picks a module, for the first nine in the palette's order. */
export const moduleKey = (id: ModuleTypeId): string | undefined => {
  const index = BUILDABLE_MODULES.indexOf(id);
  return index >= 0 && index < 9 ? String(index + 1) : undefined;
};

export function buildPanel(actions: BuildPanelActions): void {
  const modules = document.getElementById("modules") as HTMLElement;
  const equipment = document.getElementById("equipment") as HTMLElement;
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
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.id = id;
    button.innerHTML = `<span>${type.name}</span><small>${sizeText(id)} ${moduleKey(id) ? ` <kbd>${moduleKey(id)}</kbd>` : ""}</small>`;
    button.addEventListener("click", () => actions.pickModule(id));
    modules.appendChild(button);
  });
  (Object.keys(EQUIPMENT_TYPES) as EquipmentTypeId[]).forEach((id) => {
    const type: EquipmentType = EQUIPMENT_TYPES[id];
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.id = id;
    button.title = `${type.name} (${type.mount})`;
    const colour = `#${equipmentLook(id).colour.toString(16).padStart(6, "0")}`;
    const shortName = type.shortName ?? type.name;
    button.innerHTML = `<span class="name"><span class="swatch" style="background:${colour}"></span>${shortName}</span>`;
    button.addEventListener("click", () => actions.pickEquipment(id));
    equipment.appendChild(button);
  });
}
