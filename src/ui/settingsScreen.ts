// The Settings screen on the page (#359): each group of settings, and each setting's choices side by side. A choice
// applies at once, so there's nothing to save. What there is to set is settings.ts's.
import { esc } from "./html";
import { choose, settingNow, SETTINGS, type Setting } from "./settings";

const row = (setting: Setting): string => {
  const id = setting.key.replace(".", "-");
  const picks = Object.entries(setting.choices).map(([value, name]) => `<label class="pick choice"><input type="radio" name="${setting.key}" value="${value}" />${esc(name)}</label>`);
  return (
    `<div class="setting-row" role="radiogroup" aria-labelledby="${id}" aria-describedby="${id}-what">` +
    `<h3 id="${id}">${esc(setting.name)}</h3><div class="picks">${picks.join("")}</div><p class="note" id="${id}-what">${esc(setting.what)}</p></div>`
  );
};

/** Fills the Settings screen, and says when something was changed. Returns how to show what's chosen now. */
export function bindSettings(changed: () => void): () => void {
  const host = document.getElementById("settings-groups") as HTMLElement;
  const all = Object.values(SETTINGS).flat();
  const by = (input: HTMLInputElement) => all.find(({ key }) => key === input.name);
  host.innerHTML = Object.entries(SETTINGS)
    .map(([group, settings]) => `<section class="card settings-group" role="group" aria-label="${esc(group)}"><h2>${esc(group)}</h2>${settings.map(row).join("")}</section>`)
    .join("");
  host.addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const setting = by(input);
    if (!setting) return;
    choose(setting, input.value);
    changed();
  });
  return () => {
    for (const input of host.querySelectorAll("input")) {
      const setting = by(input);
      input.checked = setting !== undefined && settingNow(setting) === input.value;
      // The focus starts on the first setting's choice.
      input.toggleAttribute("data-first", input.checked && setting === all[0]);
    }
  };
}
