# Stay on the web stack for Steam: the simulation on a worker, shipped in Electron

_Status: proposed (2026-12-19), from the engine spike. Revisits [ADR 0001](0001-typescript-sim-core-separate-from-rendering.md)'s promise to reconsider the engine alongside 3D and desktop/Steam._

The game targets the browser and a Steam desktop build, not mobile. Late stations will be large, so simulation speed decides the choice: a 100-module station should run smoothly at 10×, and Skip to next should manage at least 50× on it. We measured before choosing:

| Measured (cloud container, software rendering) | Result |
|---|---|
| Simulation, ms per tick (Node) | free play station, 10 modules: 0.46; sandbox 50: 1.37; sandbox 100: 3.8 to 5.2 |
| Where a 100-module tick goes | about 60% the power solver's shedding loop, about 18% the heat solver |
| Why it grows faster than the station | the shedding loop re-solves the network once per item it sheds: 4 tries a tick at 50 modules, 70 at 100 |
| Copying the station to another thread | 0.15 ms at 100 modules, 31 KB saved |
| Sim inline (today) vs on a Web Worker, sandbox 100 at 10× | 34 fps and 78 ticks/s, against 55 fps and the full 100 ticks/s |
| The same at 100× (Skip to next) | 36 fps and 89 ticks/s, against 50 fps and 144 ticks/s |
| Sandbox 50 at 100× | 47 fps and 354 ticks/s, against 60 fps and 802 ticks/s |
| The built game in Electron 33 | runs unchanged from its files; steamworks.js loads |

**Decision (proposed):** keep TypeScript, PixiJS and Vite. Move the simulation to a Web Worker, so drawing never waits on it and Skip to next gets a whole core. Make the power solver's shedding loop shed several items per try instead of one, keeping its results the same, which is where a 100-module station loses its time. Ship to Steam by wrapping the build in Electron, with steamworks.js for achievements and cloud saves.

**Why not another engine:** the time goes in the simulation, not the drawing, and no engine makes TypeScript faster. Cocos Creator, or Unity with PuerTS, would run the TypeScript simulation as it is on the same kind of JavaScript engine, so they would not speed it up; they would add an editor and native builds, but the illustrated look is drawn in code from data, which PixiJS already does. A C# or GDScript port might run the simulation two to three times faster (an estimate, not measured), but means rewriting about 19,400 lines of simulation and 16,000 of tests and proving the campaign again; the worker and the shedding fix target the same cost for far less work. How far they get is not yet measured: the worker alone took sandbox 100 from 89 to 144 ticks/s at 100×, and 50× needs 500.

**Revisit if:** after the worker and the shedding fix, a 100-module station still can't reach 50× in Skip to next; or 3D is chosen, which would put a Three.js or Babylon.js view on the same simulation (ADR 0001).
