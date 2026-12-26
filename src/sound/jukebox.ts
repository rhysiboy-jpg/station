// Plays the music that music.ts decides (#378), through the browser: fetched a piece at a time, once the game is open and
// the player has clicked. A piece that can't be had is passed over, and nothing is said.
import { conductor, PIECES, type PieceId, type Scene } from "./music";

/** Each piece as the composer made it, then the copy for browsers that can't play that. */
const FILES = import.meta.glob<string>("../assets/music/*.{ogg,mp3}", { eager: true, query: "?url", import: "default" });
const filesOf = (piece: PieceId): string[] => ["ogg", "mp3"].map((kind) => FILES[`../assets/music/${piece}.${kind}`]!);

/** Seconds a piece takes to fade away, to come in when trouble starts, and for a change of loudness. */
const LEAVE = 4;
const CREEP_IN = 8;
const EASE = 1.5;
const EVERY = 1000;

/** Starts the music, out through `to`. `scene` says what the player is doing; `wanted` whether any music is to be heard. */
export function jukebox(context: AudioContext, to: AudioNode, scene: () => Scene, wanted: () => boolean): void {
  const leads = conductor(Math.random);
  const loud = context.createGain();
  loud.connect(to);
  let playing: { piece: PieceId; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let fetching: PieceId | null = null;
  /** What should be playing. */
  let asked: PieceId | null = null;
  // Each of these brings a value nine tenths of the way in `seconds`.
  const ease = (gain: AudioParam, value: number, seconds: number) => {
    gain.cancelScheduledValues(context.currentTime);
    gain.setTargetAtTime(value, context.currentTime, seconds / 2.3);
  };

  async function got(piece: PieceId): Promise<AudioBuffer | null> {
    for (const url of filesOf(piece)) {
      try {
        const answer = await fetch(url);
        if (answer.ok) return await context.decodeAudioData(await answer.arrayBuffer());
      } catch {
        // The next file, or none.
      }
    }
    return null;
  }

  function leave(): void {
    if (!playing) return;
    ease(playing.gain.gain, 0, LEAVE);
    playing.source.stop(context.currentTime + 3 * LEAVE);
    playing = null;
    delete document.body.dataset.music;
  }

  async function begin(piece: PieceId): Promise<void> {
    fetching = piece;
    const buffer = await got(piece);
    fetching = null;
    if (!buffer) return leads.missing(piece);
    // Things may have moved on meanwhile.
    if (asked !== piece || playing) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = context.createGain();
    const { level, for: when } = PIECES[piece];
    if (when === "crisis") {
      gain.gain.value = 0;
      ease(gain.gain, level, CREEP_IN);
    } else gain.gain.value = level;
    source.connect(gain).connect(loud);
    source.start();
    playing = { piece, source, gain };
    leads.started(context.currentTime);
    // What's playing, for the browser tests.
    document.body.dataset.music = piece;
  }

  let was = 1;
  window.setInterval(() => {
    if (context.state !== "running" || !wanted()) return;
    const cue = leads.cue(context.currentTime, scene());
    asked = cue.piece;
    if (cue.loud !== was) ease(loud.gain, (was = cue.loud), EASE);
    if (playing && playing.piece !== asked) leave();
    if (asked && !playing && !fetching) void begin(asked);
  }, EVERY);
}
