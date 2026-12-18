// The attitude pop-up (#157): which side of the station faces forward, into
// most debris. Each choice shows a small plan of the station shaded by how
// exposed each module would be. The first choice (when chapter 3 opens) is
// free and must be made; changing it later is a paid manoeuvre, and the
// pop-up can be put off.
import { ATTITUDE, ATTITUDES, exposureOf, footprintOf, type Attitude, type Facing, type Station } from "../sim";

export interface AttitudePreview {
  attitude: Attitude;
  /** Each module's cells, with its exposure. */
  cells: { x: number; y: number; exposure: Facing | "covered" }[];
  /** How many modules face debris head-on, from the side and from behind (open, unshielded). */
  counts: Record<Facing | "covered", number>;
  /** One line for the choice's button. */
  summary: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The plan of the station for an attitude, shaded by exposure. */
export function attitudePreview(station: Station, attitude: Attitude): AttitudePreview {
  const exposure = exposureOf(station, attitude);
  const counts: AttitudePreview["counts"] = { front: 0, flank: 0, rear: 0, covered: 0 };
  for (const e of exposure) counts[e.exposure] += 1;
  const cells = exposure.flatMap((e) => {
    const m = station.modules.find((x) => x.id === e.moduleId);
    return m ? footprintOf(m).map((c) => ({ x: c.x, y: c.y, exposure: e.exposure })) : [];
  });
  const parts = [`${plural(counts.front, "module")} face debris head-on`];
  if (counts.flank) parts.push(`${counts.flank} from the side`);
  return { attitude, cells, counts, summary: `${parts.join(", ")}.` };
}

/** A small SVG plan: one square per cell, shaded by exposure, and an arrow for the direction of travel. */
export function previewSvg(preview: AttitudePreview): string {
  if (preview.cells.length === 0) return "";
  const xs = preview.cells.map((c) => c.x);
  const ys = preview.cells.map((c) => c.y);
  const [minX, minY] = [Math.min(...xs) - 1, Math.min(...ys) - 1];
  const [w, h] = [Math.max(...xs) - minX + 2, Math.max(...ys) - minY + 2];
  const rects = preview.cells
    .map((c) => `<rect class="exposure-${c.exposure}" x="${c.x - minX + 0.05}" y="${c.y - minY + 0.05}" width="0.9" height="0.9"/>`)
    .join("");
  // The arrow sits in the margin on the forward side.
  const mid = { x: w / 2, y: h / 2 };
  const arrow = {
    north: `M${mid.x} 0.9 L${mid.x} 0.1 M${mid.x - 0.3} 0.4 L${mid.x} 0.1 L${mid.x + 0.3} 0.4`,
    south: `M${mid.x} ${h - 0.9} L${mid.x} ${h - 0.1} M${mid.x - 0.3} ${h - 0.4} L${mid.x} ${h - 0.1} L${mid.x + 0.3} ${h - 0.4}`,
    east: `M${w - 0.9} ${mid.y} L${w - 0.1} ${mid.y} M${w - 0.4} ${mid.y - 0.3} L${w - 0.1} ${mid.y} L${w - 0.4} ${mid.y + 0.3}`,
    west: `M0.9 ${mid.y} L0.1 ${mid.y} M0.4 ${mid.y - 0.3} L0.1 ${mid.y} L0.4 ${mid.y + 0.3}`,
  }[preview.attitude];
  return `<svg class="attitude-plan" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rects}<path class="attitude-arrow" d="${arrow}"/></svg>`;
}

export interface AttitudePopupActions {
  current(): Station;
  /** Set the attitude; false if the game refused (it says why). */
  choose(attitude: Attitude): boolean;
  /** The first choice must be made: pause through the clock (#224). */
  pause(): void;
  /** It's closed: the clock may resume. */
  resume(): void;
}

export interface AttitudePopup {
  /** Open it to change the attitude. */
  open(): void;
  isOpen(): boolean;
  render(station: Station): void;
}

export function bindAttitudePopup(actions: AttitudePopupActions): AttitudePopup {
  const popup = document.getElementById("attitude-popup") as HTMLElement;
  const title = document.getElementById("attitude-popup-title") as HTMLElement;
  const text = document.getElementById("attitude-popup-text") as HTMLElement;
  const choices = document.getElementById("attitude-choices") as HTMLElement;
  const later = document.getElementById("attitude-popup-later") as HTMLButtonElement;
  let shown = "";

  const close = () => {
    popup.hidden = true;
    shown = "";
    actions.resume();
  };
  choices.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("[data-attitude]");
    if (!button || button.disabled) return;
    if (actions.choose(button.dataset.attitude as Attitude)) close();
  });
  later.addEventListener("click", close);

  const render = (station: Station) => {
    const c = station.campaign ?? undefined;
    // The first choice is asked for as soon as chapter 3 opens.
    const first = c !== undefined && c.chapter >= ATTITUDE.fromChapter && c.attitude === undefined;
    if (!c || c.chapter < ATTITUDE.fromChapter) return close();
    // It waits for the chapter's briefing to be read.
    const briefing = document.getElementById("briefing");
    if (first && popup.hidden && (!briefing || briefing.hidden)) {
      popup.hidden = false;
      actions.pause();
    }
    if (popup.hidden) return;
    const key = `${c.attitude}:${station.modules.map((m) => `${m.id}:${m.hardpoints.join(",")}`).join("|")}`;
    if (key === shown) return;
    shown = key;
    title.textContent = first ? "Which side faces forward?" : "Turn the station";
    text.textContent = first
      ? "Most debris comes from the direction of travel. Pick the side of the station that faces forward: modules shaded red would face it head-on, yellow from the side. Shielding goes on their exposed faces."
      : `Turning the station costs $${ATTITUDE.changePrice}M and takes an orbit, with no launches or dockings until it's done.`;
    later.style.display = first ? "none" : "";
    choices.innerHTML = ATTITUDES.map((a) => {
      const p = attitudePreview(station, a);
      const now = c.attitude === a;
      return (
        `<button type="button" class="attitude-choice" data-attitude="${a}"${now ? ' disabled title="Faces forward now."' : ""}>` +
        `${previewSvg(p)}<span><strong>${a[0]?.toUpperCase()}${a.slice(1)} side forward</strong>${now ? " (now)" : ""}<br><span class="small">${p.summary}</span></span></button>`
      );
    }).join("");
  };

  return {
    open() {
      popup.hidden = false;
      shown = "";
      render(actions.current());
    },
    isOpen: () => !popup.hidden,
    render,
  };
}
