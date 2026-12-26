// The docking pop-up (campaign): when a spacecraft arrives (a cargo ship or a
// crew spacecraft), it lists the free docking ports. Pointing at one previews
// where the spacecraft would sit; picking one docks it there. "Later" leaves it
// waiting in orbit, and Dock… in Launches brings the pop-up back.
import { cargoSupplies, dockingSpots, inWords, equipmentCount, isPayload, MODULE_TYPES, type DockingSpot, type Station, stationReadings } from "../sim";
import { orbitAt } from "./words";

export interface DockPopupActions {
  current(): Station;
  /** Docks the arrival at a spot; false if the game refused (it says why). */
  dock(arrivalId: number, spot: DockingSpot): boolean;
  /** Shows where it would sit, or clears the preview. */
  preview(arrivalId: number, spot: DockingSpot | null): void;
  /** The player opened this Decision (it's in front of them again), or put it off with Later. */
  bringBack?(arrivalId: number): void;
  putOff?(arrivalId: number): void;
}

export interface DockPopup {
  open(arrivalId: number): void;
  close(): void;
  /** Puts the arrival off, as its Later button does, and closes. */
  later(): void;
  isOpen(): boolean;
  render(station: Station): void;
}

const SIDE_NAME = { north: "north", east: "east", south: "south", west: "west" } as const;

export function bindDockPopup(actions: DockPopupActions): DockPopup {
  const popup = document.getElementById("dock-popup") as HTMLElement;
  const title = document.getElementById("dock-popup-title") as HTMLElement;
  const text = document.getElementById("dock-popup-text") as HTMLElement;
  const ports = document.getElementById("dock-ports") as HTMLElement;
  let arrivalId: number | null = null;
  let shown = "";

  const close = () => {
    if (arrivalId !== null) actions.preview(arrivalId, null);
    arrivalId = null;
    shown = "";
    popup.hidden = true;
  };

  const spotAt = (button: Element | null): DockingSpot | undefined => {
    if (arrivalId === null || !(button instanceof HTMLElement) || button.dataset.spot === undefined) return undefined;
    return dockingSpots(actions.current(), arrivalId)[Number(button.dataset.spot)];
  };
  ports.addEventListener("click", (e) => {
    const spot = spotAt((e.target as Element).closest("[data-spot]"));
    if (spot && arrivalId !== null && actions.dock(arrivalId, spot)) close();
  });
  const hover = (e: Event) => {
    if (arrivalId === null) return;
    actions.preview(arrivalId, spotAt((e.target as Element).closest("[data-spot]")) ?? null);
  };
  ports.addEventListener("pointerover", hover);
  ports.addEventListener("focusin", hover);
  // The pointer gone, it shows the port that has the focus again, as when it opened.
  ports.addEventListener("pointerleave", () => {
    if (arrivalId !== null) actions.preview(arrivalId, ports.contains(document.activeElement) ? (spotAt(document.activeElement) ?? null) : null);
  });
  const later = () => {
    if (arrivalId !== null) actions.putOff?.(arrivalId);
    close();
  };
  document.getElementById("dock-popup-later")?.addEventListener("click", later);

  const render = (station: Station) => {
    if (arrivalId === null) return;
    const arrival = stationReadings(station).campaign?.arrivals.find((a) => a.id === arrivalId);
    if (!arrival) return close();
    const spots = dockingSpots(station, arrival.id);
    const key = `${arrival.id}:${spots.map((s) => `${s.moduleId}${s.side}`).join(",")}`;
    if (key === shown) return;
    shown = key;
    const cargo = arrival.cargo;
    const pieces = cargo ? equipmentCount(cargo.equipment) : 0;
    if (arrival.visitors) {
      // A Host contract's visitors (#147).
      title.textContent = "Dock the visitors' spacecraft";
      text.textContent = `${arrival.visitors} ${arrival.visitors === 1 ? "visitor is" : "visitors are"} waiting in orbit. Their stay starts once they've docked, and they leave in their spacecraft when it's done, freeing the port. The contract's clock is running.`;
    } else if (isPayload(arrival.module)) {
      title.textContent = "Dock the payload";
      text.textContent = "A sponsor's payload is waiting in orbit. Dock it where it can be powered, cooled and linked to an antenna: its stay starts once it has docked, and it leaves when it's done, freeing the port. The contract's clock is running.";
    } else if (arrival.crew) {
      title.textContent = "Dock the new crew's escape vehicle";
      text.textContent = `${arrival.crew} new crew are waiting in orbit. Their escape vehicle stays docked, so it keeps its docking port.`;
    } else if (arrival.harvester) {
      // The Harvester (#238): it waits an orbit, then leaves with its cargo.
      title.textContent = "Dock the Harvester";
      const parts = cargo ? cargoSupplies(cargo) : [];
      const left = arrival.leavesAt === undefined ? "" : ` If it isn't docked by orbit ${orbitAt(arrival.leavesAt)}, it leaves with it.`;
      text.textContent = `The Harvester has brought ${inWords(parts)} from a nearby body: it goes to the hold as soon as it docks, and the Harvester leaves soon after, freeing the port.${left}`;
    } else {
      title.textContent = "Dock the cargo ship";
      const parts = cargo ? cargoSupplies(cargo) : [];
      // "30 kg of food goes", "2 extinguishers go", "food and water go".
      const many = parts.length > 1 || (cargo?.extinguishers ?? 0) > 1;
      const supplies = parts.length > 0 ? `Its ${inWords(parts)} ${many ? "go" : "goes"} to the hold as soon as it docks. ` : "";
      const unload = pieces > 0 ? `Crew then unload its ${pieces} piece${pieces === 1 ? "" : "s"} of equipment, and it leaves, freeing the port.` : "It leaves soon after it docks, freeing the port.";
      text.textContent = `${supplies}${unload}`;
    }
    ports.innerHTML =
      spots.length === 0
        ? `<p class="warn small">No docking port is free. It waits in orbit, cargo safe, until one is: a cargo ship leaves once it's unloaded.</p>`
        : spots
            .map((s, i) => {
              const host = station.modules.find((m) => m.id === s.moduleId);
              const name = host ? MODULE_TYPES[host.type].name : "Module";
              return `<button type="button" data-spot="${i}">${name} · ${SIDE_NAME[s.side]} docking port</button>`;
            })
            .join("");
  };

  return {
    later,
    open(id) {
      arrivalId = id;
      shown = "";
      popup.hidden = false;
      actions.bringBack?.(id);
      render(actions.current());
      (ports.querySelector("button") as HTMLButtonElement | null)?.focus({ preventScroll: true });
    },
    close,
    isOpen: () => arrivalId !== null,
    render,
  };
}
