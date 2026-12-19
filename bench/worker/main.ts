// Spike: draws the station the way the game does (a new drawing only when its draw key changes),
// with the simulation either here, inside the frame's time budget, or on a worker thread.
import { Application, Container } from "pixi.js";
import { advance, loadStation, type Station } from "../../src/sim";
import { runTicks } from "../../src/ui/frameBudget";
import { palette } from "../../src/view/palette";
import { drawStation, stationDrawKey, type StationDrawing } from "../../src/view/stationView";

declare global {
  interface Window {
    spike: { start(save: string, mode: "inline" | "worker", speed: number): void; ticks(): number };
  }
}

const app = new Application();
await app.init({ resizeTo: document.getElementById("view") as HTMLElement, background: palette.background, antialias: true });
(document.getElementById("view") as HTMLElement).appendChild(app.canvas);
const scene = new Container();
scene.position.set(720, 450);
scene.scale.set(0.35);
app.stage.addChild(scene);

let station: Station | undefined;
let drawn: { key: string; drawing: StationDrawing } | undefined;
let ticks = 0;
let mode: "inline" | "worker" = "inline";
let speed = 0;
let owed = 0;
let worker: Worker | undefined;

function draw(): void {
  if (!station) return;
  const key = stationDrawKey(station);
  if (drawn?.key !== key) {
    if (drawn) {
      scene.removeChild(drawn.drawing.layer);
      drawn.drawing.layer.destroy({ children: true });
    }
    drawn = { key, drawing: drawStation(station) };
    scene.addChild(drawn.drawing.layer);
  }
}

app.ticker.add((t) => {
  if (mode === "inline" && station && speed > 0) {
    owed = Math.min(owed + (t.deltaMS / 1000) * speed, speed / 4);
    const wanted = Math.floor(owed);
    const result = runTicks(station, wanted);
    station = result.station;
    ticks += result.ran;
    owed -= result.ran;
  }
  draw();
});

window.spike = {
  start(save, m, s) {
    const r = loadStation(save);
    if (!r.ok) throw new Error(r.message);
    station = advance(r.station, 1);
    mode = m;
    speed = s;
    ticks = 0;
    if (m === "worker") {
      worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<{ station: Station; ticks: number }>) => {
        station = e.data.station;
        ticks = e.data.ticks;
      };
      worker.postMessage({ save, speed: s });
    }
  },
  ticks: () => ticks,
};
