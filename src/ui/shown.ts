/** Whether a panel can be seen: none of it, or what holds it, is hidden (a closed window or another page). */
export const shown = (el: HTMLElement): boolean => el.closest("[hidden]") === null;
