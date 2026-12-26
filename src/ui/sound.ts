// Ties sound to the page (#374): the player's clicks and building, the Sound settings, M and the crossed-out speaker.
// What's heard is heard.ts's to decide, and player.ts plays it.
import type { Command, Station } from "../sim";
import { ear, gains, heardBetween, heardSoon, humOf, SILENT, type Group, type Looking } from "../sound/heard";
import { player } from "../sound/player";
import type { Once } from "../sound/make";
import type { Scene } from "../sound/music";
import { choose, isOn, MUTE, QUIET_AWAY, settingNow, VOLUMES } from "./settings";

export interface Sound {
  /** After ticks ran. `stopped`: they ended a skip. */
  ticked(before: Station, after: Station, how: { speed: number; skipping: boolean; stopped: boolean }): void;
  /** After a command of the player's: a part placed is a clunk, and one that can't go there a dull tap. */
  ran(command: Command, ok: boolean): void;
  /** Each frame: what's on screen, or null when no time passes or the station isn't what's shown. */
  frame(station: Station, looking: Looking | null): void;
  play(sound: Once): void;
  /** A setting changed. */
  changed(): void;
}

/** Commands that put a part somewhere. */
const PLACING: ReadonlySet<Command["type"]> = new Set<Command["type"]>(["place", "fit", "dock", "queue-install"]);
/** The hum follows the view this often, in milliseconds. */
const HUM_EVERY = 150;

/** Whether keys pressed there are words being typed, or pick from a list. */
const typing = (at: EventTarget | null): boolean =>
  at instanceof HTMLTextAreaElement || at instanceof HTMLSelectElement || (at instanceof HTMLInputElement && !["radio", "checkbox", "button", "range"].includes(at.type));

/** `muted` runs when M or the speaker mutes the game or brings sound back; `scene` says what the player is doing, for the music. */
export function bindSound(muted: (on: boolean) => void, scene: () => Scene): Sound {
  const speaker = document.getElementById("unmute") as HTMLButtonElement;
  const out = player(scene);
  const listening = ear();
  const seconds = () => performance.now() / 1000;
  let hummedAt = 0;
  let humFor: { station: Station; looking: string } | null = null;

  function changed(): void {
    const volume = (group: Group | "everything") => Number(settingNow(VOLUMES[group]));
    const silent = isOn(MUTE);
    const away = document.hidden || !document.hasFocus();
    out.gains(gains({ everything: volume("everything"), music: volume("music"), station: volume("station"), signals: volume("signals"), muted: silent, quietAway: isOn(QUIET_AWAY) }, away));
    speaker.hidden = !silent;
  }
  const play = (sound: Once) => out.play([{ sound, in: 0 }]);
  function mute(on: boolean): void {
    choose(MUTE, on ? "on" : "off");
    changed();
    muted(on);
  }

  for (const event of ["pointerdown", "keydown"]) window.addEventListener(event, () => out.wake(), { capture: true });
  for (const event of ["focus", "blur"]) window.addEventListener(event, changed);
  document.addEventListener("visibilitychange", changed);
  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "m" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    mute(!isOn(MUTE));
  });
  speaker.addEventListener("click", () => mute(false));
  // Every button clicks, however it was pressed; a choice clicks as it's made. Pointing at things is silent.
  document.addEventListener("click", (e) => (e.target as Element | null)?.closest?.("button, summary, a[href]") && play("click"), { capture: true });
  // A volume is heard at what it's set to.
  document.addEventListener("change", (e) => {
    const at = (Object.keys(VOLUMES) as (keyof typeof VOLUMES)[]).find((group) => (e.target as HTMLInputElement).name === VOLUMES[group].key.replace(".", "-"));
    if (at === "station") out.play([{ sound: "clunk", in: 0, at }]);
    else play("click");
  });
  changed();

  return {
    changed,
    play,
    ticked(before, after, how) {
      out.expect(heardSoon(after));
      out.play(listening.hear(before === after ? [] : heardBetween(before, after), seconds(), how));
    },
    ran(command, ok) {
      if (PLACING.has(command.type)) play(ok ? "clunk" : "refused");
    },
    frame(station, looking) {
      if (!looking) {
        humFor = null;
        return out.hum(SILENT);
      }
      const now = performance.now();
      if (now - hummedAt < HUM_EVERY) return;
      const at = Object.values(looking).join();
      if (humFor?.station === station && humFor.looking === at) return;
      hummedAt = now;
      humFor = { station, looking: at };
      out.hum(humOf(station, looking));
    },
  };
}
