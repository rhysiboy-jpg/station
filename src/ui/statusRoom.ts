// Room for the module's details under the status panel (#369): where the
// screen is too short for both, Money, Public interest and the Reserve take one
// line. Measured only when something in the column changes size, never each tick.

/** The least height the module's details should have, at Normal text size. */
export const DETAILS_ROOM = 300;

/** Whether the details would have too little room under the status panel in full. All in pixels; `scale` is the text size's. */
export const shortOfSpace = (column: number, taken: number, scale: number): boolean => column - taken < DETAILS_ROOM * scale;

export function bindStatusRoom(): void {
  const column = document.querySelector<HTMLElement>(".right-column") as HTMLElement;
  const status = column.querySelector<HTMLElement>(".status") as HTMLElement;
  const inspector = document.getElementById("inspector") as HTMLElement;
  const fit = () => {
    const was = status.classList.contains("brief");
    if (was) status.classList.remove("brief");
    const style = getComputedStyle(column);
    const gap = parseFloat(style.rowGap);
    const others = [...column.children].filter((el): el is HTMLElement => el !== inspector && el instanceof HTMLElement && !el.hidden);
    const taken = others.reduce((sum, el) => sum + el.offsetHeight + gap, 0);
    const brief = !inspector.hidden && shortOfSpace(parseFloat(style.maxHeight), taken, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);
    if (brief) status.classList.add("brief");
  };
  const sizes = new ResizeObserver(fit);
  for (const el of column.children) sizes.observe(el);
  window.addEventListener("resize", fit);
}
