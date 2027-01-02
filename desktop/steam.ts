// The game's only way to Steam (#402): everything asked of it goes through `connect`. It calls Valve's own library
// directly, as the packages that wrap it are either no longer kept up or can't say when the overlay opens. The game's
// page knows nothing of this, and without Steam it is simply not there.
import { createRequire } from "node:module";

export interface Steam {
  /** The game Steam takes this for. */
  appId: number;
  /** Whether the overlay can open now. It takes a few seconds after the start. */
  overlayReady(): boolean;
  /** Unlocks achievements, as soon as Steam has said which the player has. */
  unlock(...achievements: string[]): void;
  /** Takes an achievement away again, for testing. */
  forget(achievement: string): void;
  close(): void;
}

/** How often Steam is asked what has happened, in milliseconds. */
const ASK_MS = 50;
/** What Steam tells the game, by its own numbers. */
const OVERLAY = 331;
const STATS_RECEIVED = 1101;
const ACHIEVEMENT_STORED = 1103;
const OK = 1;
const REFUSED = ["", "no reason given", "Steam isn't running", "Steam is too old"];

/** The game Steam started, if it was Steam that did: Steam says so in the program's environment. */
export const startedFor = (env: NodeJS.ProcessEnv): number | null => {
  const id = Number(env.SteamAppId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * Connects to Steam through Valve's library at this path. Null if Steam didn't start the game or can't be reached: it
 * plays on without. `say` hears what happens, in words, for a tester's report.
 */
export function connect(library: string, env: NodeJS.ProcessEnv, say: (words: string) => void = () => {}): Steam | null {
  if (startedFor(env) === null) return null;
  try {
    // Loaded only now: without Steam the game needs none of it.
    const koffi = createRequire(import.meta.url)("koffi") as typeof import("koffi");
    const Message = koffi.struct({ user: "int32_t", kind: "int32_t", data: "void *", size: "int32_t" });
    const steam = koffi.load(library);
    const problem = Buffer.alloc(1024);
    const result = steam.func("SteamAPI_InitFlat", "int", ["void *"])(problem) as number;
    if (result !== 0) {
      say(`Steam refused: ${REFUSED[result] ?? result}. ${problem.toString("utf8").split("\0")[0]}`);
      return null;
    }
    const call = (name: string, returns: string, ...takes: string[]) => steam.func(`SteamAPI_${name}`, returns, takes);
    const shutDown = call("Shutdown", "void");
    const runFrame = call("ManualDispatch_RunFrame", "void", "int32_t");
    const nextMessage = steam.func("SteamAPI_ManualDispatch_GetNextCallback", "bool", ["int32_t", koffi.out(koffi.pointer(Message))]);
    const doneWithMessage = call("ManualDispatch_FreeLastCallback", "void", "int32_t");
    const overlayEnabled = call("ISteamUtils_IsOverlayEnabled", "bool", "void *");
    const set = call("ISteamUserStats_SetAchievement", "bool", "void *", "str");
    const clear = call("ISteamUserStats_ClearAchievement", "bool", "void *", "str");
    const store = call("ISteamUserStats_StoreStats", "bool", "void *");
    call("ManualDispatch_Init", "void")();
    const pipe = call("GetHSteamPipe", "int32_t")() as number;
    const utils: unknown = call("SteamUtils_v010", "void *")();
    const stats: unknown = call("SteamUserStats_v012", "void *")();
    const appId = call("ISteamUtils_GetAppID", "uint32_t", "void *")(utils) as number;

    // Steam takes changes to achievements only once it has sent the player's own.
    let received = false;
    const waiting: (() => void)[] = [];
    const change = (names: string[], how: typeof set, words: string): void => {
      const now = (): void => {
        const taken = names.filter((name) => how(stats, name));
        // Stored once for them all.
        const sent = taken.length > 0 && (store(stats) as boolean);
        for (const name of names) say(`${words} ${name}: ${sent && taken.includes(name) ? "sent" : "refused"}`);
      };
      if (received) now();
      else waiting.push(now);
    };
    const heard = (kind: number, data: Uint8Array): void => {
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      if (kind === OVERLAY) say(data[0] !== 0 ? "overlay opened" : "overlay closed");
      else if (kind === STATS_RECEIVED && !received) {
        received = view.getInt32(8, true) === OK;
        say(received ? "achievements received" : "achievements not available");
        if (received) for (const now of waiting.splice(0)) now();
      } else if (kind === ACHIEVEMENT_STORED) say("achievement kept by Steam");
    };
    const listen = (): void => {
      runFrame(pipe);
      const message: { kind?: number; data?: unknown; size?: number } = {};
      while (nextMessage(pipe, message)) {
        // Copied before it's given back, as Steam then uses the memory again.
        const data = message.size ? Uint8Array.from(koffi.decode(message.data, "uint8_t", message.size) as Uint8Array) : new Uint8Array();
        doneWithMessage(pipe);
        heard(message.kind!, data);
      }
    };
    call("ISteamUserStats_RequestCurrentStats", "bool", "void *")(stats);
    const timer = setInterval(listen, ASK_MS);
    say(`connected to Steam as game ${appId}`);
    return {
      appId,
      overlayReady: () => overlayEnabled(utils) as boolean,
      unlock: (...names) => change(names, set, "unlock"),
      forget: (name) => change([name], clear, "forget"),
      close() {
        clearInterval(timer);
        shutDown();
      },
    };
  } catch (error) {
    // Whatever is wrong with Steam or its library, the game still starts.
    say(`Steam couldn't be used: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
