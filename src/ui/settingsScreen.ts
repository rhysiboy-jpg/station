// The Settings screen on the page (#359): each group of settings, and each setting's choices side by side. A choice
// applies at once, so there's nothing to save. What there is to set is settings.ts's.
import { esc } from "./html";
import { choose, settingNow, SETTINGS, type Setting } from "./settings";

/** A few choices side by side under their name, with what they do. Its radio buttons have this id for a name. */
export function choiceRow(id: string, name: string, what: string, choices: Readonly<Record<string, string>>): string {
  const picks = Object.entries(choices).map(([value, words]) => `<label class="pick choice"><input type="radio" name="${id}" value="${value}" />${esc(words)}</label>`);
  return (
    `<div class="setting-row" role="radiogroup" aria-labelledby="${id}" aria-describedby="${id}-what">` +
    `<h3 id="${id}">${esc(name)}</h3><div class="picks">${picks.join("")}</div><p class="note" id="${id}-what">${esc(what)}</p></div>`
  );
}

const idOf = (setting: Setting): string => setting.key.replace(".", "-");
/** A slider under its name, with what it's set to beside it. */
function sliderRow(id: string, { name, what, choices }: Setting): string {
  const steps = Object.keys(choices).map(Number);
  const [least = 0, next = 1] = steps;
  return (
    `<div class="setting-row"><h3 id="${id}">${esc(name)}</h3>` +
    `<div class="slide"><input type="range" name="${id}" min="${least}" max="${steps.at(-1)}" step="${next - least}" aria-labelledby="${id}" aria-describedby="${id}-what" /><output></output></div>` +
    `<p class="note" id="${id}-what">${esc(what)}</p></div>`
  );
}
const row = (setting: Setting): string => (setting.slides ? sliderRow(idOf(setting), setting) : choiceRow(idOf(setting), setting.name, setting.what, setting.choices));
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
  host.innerHTML = Object.entries(SETTINGS)
    .map(([group, settings]) => `<section class="card settings-group" role="group" aria-label="${esc(group)}"><h2>${esc(group)}</h2>${settings.map(row).join("")}</section>`)
    .join("");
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
