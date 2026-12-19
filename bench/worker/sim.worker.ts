// Spike: the simulation on its own thread. Runs `speed` ticks a second (as many as it can, if it can't keep up)
// and posts the station about 60 times a second.
import { advance, loadStation, type Station } from "../../src/sim";

let station: Station | undefined;
let speed = 0;
let ticks = 0;
let owed = 0;
let last = performance.now();
let lastPost = 0;

self.onmessage = (e: MessageEvent<{ save?: string; speed?: number }>) => {
  if (e.data.save) {
    const r = loadStation(e.data.save);
    if (!r.ok) throw new Error(r.message);
    station = r.station;
  }
  if (e.data.speed !== undefined) speed = e.data.speed;
};

function loop(): void {
  const now = performance.now();
  if (station && speed > 0) {
    owed = Math.min(owed + ((now - last) / 1000) * speed, speed / 4);
    const until = now + 14;
    while (owed >= 1 && performance.now() < until) {
      station = advance(station, 1);
      ticks++;
      owed--;
    }
    if (performance.now() - lastPost > 16) {
      lastPost = performance.now();
      self.postMessage({ station, ticks });
    }
  }
  last = now;
  setTimeout(loop, 0);
}
loop();
