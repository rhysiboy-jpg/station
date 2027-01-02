// The Settings screen on the page (#359): each group of settings, and each setting's choices side by side. A choice
// applies at once, so there's nothing to save. What there is to set is settings.ts's.
import { esc } from "./html";
import { choose, settingNow, SETTINGS, SETTINGS_COLUMNS, type Setting } from "./settings";
import { lower } from "./words";

/** A few choices side by side under their name, each with what it does. Its radio buttons have this id for a name. */
export function choiceRow<T extends string>(id: string, name: string, what: Readonly<Record<T, string>>, choices: Readonly<Record<T, string>>): string {
  const picks = (Object.keys(choices) as T[]).map(
    (value) =>
      `<label class="pick choice"><input type="radio" name="${id}" value="${value}" data-name="${esc(name)}: ${esc(lower(choices[value]))}" aria-describedby="${id}-${value}" />${esc(choices[value])}</label>` +
      `<span id="${id}-${value}" hidden>${esc(what[value])}</span>`,
  );
  return `<div class="setting-row" role="radiogroup" aria-labelledby="${id}"><h3 id="${id}">${esc(name)}</h3><div class="picks">${picks.join("")}</div></div>`;
}

const idOf = (setting: Setting): string => setting.key.replace(".", "-");
/** A slider beside its name, with what it's set to. */
function sliderRow(id: string, name: string, what: string, choices: Setting["choices"]): string {
  const steps = Object.keys(choices).map(Number);
  const [least = 0, next = 1] = steps;
  return (
    `<div class="setting-row"><h3 id="${id}">${esc(name)}</h3>` +
    `<div class="slide"><input type="range" name="${id}" min="${least}" max="${steps.at(-1)}" step="${next - least}" aria-labelledby="${id}" aria-describedby="${id}-what" /><output></output></div>` +
    `<span id="${id}-what" hidden>${esc(what)}</span></div>`
  );
}
const row = (setting: Setting): string => {
  const { name, what, choices } = setting;
  return typeof what === "string" ? sliderRow(idOf(setting), name, what, choices) : choiceRow(idOf(setting), name, what, choices);
};
/** Sets a slider, and says in words what it's at. */
function slide(input: HTMLInputElement, setting: Setting, value: string): void {
  if (input.value !== value) input.value = value;
  const words = setting.choices[value] ?? value;
  input.setAttribute("aria-valuetext", words);
  if (input.nextElementSibling) input.nextElementSibling.textContent = words;
}

/** Fills the Settings screen, and says when something was changed. Returns how to show what's chosen now. */
export function bindSettings(changed: () => void): () => void {
  const host = document.getElementById("settings-groups") as HTMLElement;
  const all = Object.values(SETTINGS).flat();
  const by = (input: HTMLInputElement) => all.find((setting) => idOf(setting) === input.name);
  const groupHtml = (group: keyof typeof SETTINGS) => `<section class="settings-group" role="group" aria-label="${esc(group)}"><h2>${esc(group)}</h2>${SETTINGS[group].map(row).join("")}</section>`;
  host.innerHTML = SETTINGS_COLUMNS.map((groups) => `<div class="settings-column">${groups.map(groupHtml).join("")}</div>`).join("");
  // A slider is followed as it moves.
  host.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    const setting = by(input);
    if (!setting) return;
    choose(setting, input.value);
    if (setting.slides) slide(input, setting, input.value);
    changed();
  });
  return () => {
    for (const input of host.querySelectorAll("input")) {
      const setting = by(input);
      if (setting?.slides) {
        slide(input, setting, settingNow(setting));
        continue;
      }
      input.checked = setting !== undefined && settingNow(setting) === input.value;
      // The focus starts on the first setting's choice.
      input.toggleAttribute("data-first", input.checked && setting === all[0]);
    }
  };
}
