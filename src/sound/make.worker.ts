// Makes the game's sounds on a thread of its own (#374), so the page never waits for them: each one when it's asked for.
import { make, type SoundName, type Wave } from "./make";

export interface Made {
  name: SoundName;
  wave: Wave;
}

self.onmessage = ({ data }: MessageEvent<SoundName[]>) => {
  for (const name of data) {
    const wave = make(name);
    self.postMessage({ name, wave } satisfies Made, { transfer: [...new Set(wave.map((side) => side.buffer))] });
  }
};
