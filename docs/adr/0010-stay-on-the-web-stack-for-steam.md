# Stay on the web stack for Steam: the simulation on a worker, shipped in Electron

_Status: accepted (2026-12-19), from the engine spike. Revisits [ADR 0001](0001-typescript-sim-core-separate-from-rendering.md)'s promise to reconsider the engine alongside 3D and desktop/Steam._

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

**Decision:** keep TypeScript, PixiJS and Vite. Move the simulation to a Web Worker, so drawing never waits on it and Skip to next gets a whole core. Make the power solver's shedding loop shed several items per try instead of one, keeping its results the same, which is where a 100-module station loses its time. Ship to Steam by wrapping the build in Electron, with steamworks.js for achievements and cloud saves.

**Why not another engine:** the time goes in the simulation, not the drawing, and no engine makes TypeScript faster. Cocos Creator, or Unity with PuerTS, would run the TypeScript simulation as it is on the same kind of JavaScript engine, so they would not speed it up; they would add an editor and native builds, but the illustrated look is drawn in code from data, which PixiJS already does. A C# or GDScript port might run the simulation two to three times faster (an estimate, not measured), but means rewriting about 19,400 lines of simulation and 16,000 of tests and proving the campaign again; the worker and the shedding fix target the same cost for far less work. How far they get is not yet measured: the worker alone took sandbox 100 from 89 to 144 ticks/s at 100×, and 50× needs 500.

**Revisit if:** after the worker and the shedding fix, a 100-module station still can't reach 50× in Skip to next (it now does on a plugged-in laptop: see the end); or 3D is chosen, which would put a Three.js or Babylon.js view on the same simulation (ADR 0001).

## Measured after the worker and the shedding fix (#263–#265)

Skip to next on the 100-module station falls short of 50×. In the browser benchmark, timed from the page, it runs between about 285 and 410 ticks a second; this container's figures vary that much from run to run. Inside the worker it runs about 350. 50× needs 500. Sandbox 50 reaches 555 to 690.

| Measured (cloud container, software rendering) | Result |
|---|---|
| Sandbox 100, Skip to next, ticks/s | 106 after the worker, 271 after the shedding fix, now 285 to 410 once running (230 to 315 counted from the click, since the skip takes a moment to start) |
| Inside the worker during the skip, per second | 857 ms ticking (350 ticks, 2.45 ms each), 74 ms working out what's failing, 7 ms posting |
| The same ticks on a bare worker, no game around it | 378 ticks/s |
| A 100-module tick in Node | 2.2 to 2.5 ms: the same as in the browser's worker |
| Where it goes | power about 55% (the shedding loop about 27%, setting up the networks about 17%, each module's figures about 10%), heat about 30% (two full solves of the cooling loop), life support about 8% |
| Tried and left out | the flow graph in flat typed arrays, and a many-paths-a-search max flow for heat: neither changed the tick measurably |

So the time is the simulation's own work, spread across power and heat, and the browser runs it as fast as Node does. Neither the engine nor the solver's inner loop is what's slow. What #265 kept was sharing work between the tick and what the page is sent. Power works out what runs once, whether or not bottlenecks are asked for. Heat keeps its fair-share answer for the same inputs. That brought the worker's extra work per tick down by about two-thirds, with exactly the same results.

**Next step (proposed):** carry the solves from one tick to the next. On most ticks nothing changes what runs: the same modules run the same tiers, and only battery charge and temperatures drift. A tick could check last tick's answer with one solve, and fall back to serving tier by tier only when the check fails. The cooling loop could do the same with last tick's share. Like #264, it needs a test that the result is exactly what solving from scratch gives. If that still leaves the 100-module station short, the choice is between accepting about 30× there (Skip to next still ends at the same moment, only more slowly) and porting the simulation (the estimate above). Moving to another engine on the same JavaScript wouldn't help.

## Carrying solves from tick to tick (#278, #279)

Neither half of that next step can be done exactly:

- **Heat (#278).** Starting the fair share search from last tick's share changes the answer. Where the search follows a cut, the flow the solver pushes across it and the cut's own capacity differ in the last bit about 70% of the time, so any start but no flow shifts the share and the temperatures. What #278 did instead is exact: a share that fits, solved from no flow, isn't solved a second time to read who is held there. That halved the cooling loop's solves on the 100-module station.
- **Power (#279), closed.** On a running station the shedding loop isn't where the time goes. On the 100-module station each tick serves 8 tiers with 9 solves and almost never solves again after a drop (sandbox 25: 6 tiers, 8 solves, none again; free play: 6.4 and 6.4, 0.01). Each tier's solve is needed for its flows: sunlight first, then each tier drawing batteries down to its own floor. Checking last tick's answer would mean the same solve for each tier, so it saves nothing. Changing ADR 0004's shedding rule wouldn't change that either, so it stays as it is. Solving all the tiers at once would be faster but would drop the per-tier battery floors, a bigger change to the game than the speed is worth.

After #278 the 100-module station runs 1.94 ms a tick in Node and Skip to next about 450 ticks a second once running (about 45×; 50× needs 500). What's left is the simulation's own work, spread across power, heat and life support. The remaining choice is between accepting about 45× on a 100-module station and porting the simulation, as above.

## Less repeated work in a tick (#262)

There was more to take out than "What's left" above suggests, still with exactly the same results: a tick on the 100-module station is about 21% shorter, main and the change measured one after the other. It came from carrying each path search on from the last one within a solve, and from not working out again what a layout already settled. Skip to next there now runs at a median of 374 to 462 ticks a second in the container, depending on how much is drawn, against 353 to 377 before. The container draws in software on the cores the simulation needs, so whether it reaches 500 had to be measured on a machine with a graphics card.

**50× is met on a plugged-in laptop (2026-12-23).** With Intel Iris Xe graphics, Skip to next on the 100-module station runs at a median of 604 ticks a second, about 60×; 11 of 12 skips reached 500 and one ran at 487 (`bench/baseline.md`). It also holds 60 fps there at 10× (#273). So both targets are met there, and the simulation stays in TypeScript: there's no need to port it.

On battery, in Windows' lower power mode, the same laptop meets neither in full: Skip to next runs at about 23× on that station, and the Illustrated look drops to 42 to 46 fps up close at 10×, while the other levels stay at 57 to 60. The targets are judged plugged in. A slower skip still ends at the same moment, so it doesn't reopen the choice above.

## The desktop version as built (#401, 2027-01-01)

It is still the browser's build in an Electron window, and the game's code knows nothing of the window. Three things differ from the decision above:

- **Electron 45, not 33.** The spike's version no longer gets security fixes. Electron supports only its latest few major versions, so the version is pinned exactly and has to be moved on before each release.
- **Steam's calls go behind a small interface of our own**, in the window's code and never in the game's. steamworks.js is one way to fill it: if it falls behind Steam or Electron, only that changes.
- **Cloud saves are files that Steam copies**, not calls to Steam. The game writes its saves as files and Steam is told where they are, so saving works the same with Steam, without it, or offline.

**The game's address is `app://game`, and it must not change.** Chromium keeps what a page stores under its address, so a new one would lose every player's settings, bests and, until saves are files, their games. It says nothing of the game's name, so a new name doesn't touch it. `file://` was the other choice, but its pages don't get workers, modules and storage the way a website does.

The page is sandboxed and can load only the game's own files: no Node, no internet, no other site. Links out open in the player's browser. Pictures and exported games go through the system's own save window.

It runs at the browser's speed. Skip to next on the 100-module station gave a median of 418 ticks a second in the window and 416 in Chromium, eight runs of each in turn in the cloud container.

**That says nothing of how smoothly it draws**, which the container can't show without a graphics card. On the first real PC it was tried on, it was much less smooth than in Chrome. Two things changed:

- The program asks Windows for the fast graphics card. On a computer with two, Windows gives a program it doesn't know the slow one.
- Earth glides on every frame, in the browser as well. It had moved only with the ticks, ten times a second at 1×, in steps of about 17 pixels. Every frame of it costs the whole view, so Low Earth detail, which is for slower graphics, still moves it with the ticks. At first it was left out of the frames where the crew moved, about half of them on a busy station, and it stuttered at a full 60 frames a second (#417).

`check-speed.bat`, beside the program, measures the frames on a player's own computer, four ways: as the game starts, with the graphics card left to Windows, and with each set of switches that Steam's overlay may need.

With both, that PC (one NVIDIA RTX 4070 SUPER, a 100 Hz screen, a new station in a 1602×902 window) draws something new in all 100 frames a second, none late, all four ways. So the card wasn't the cause there, and the overlay's switches cost nothing; the overlay itself is still to be tried.

## The connection to Steam (#402, 2027-01-02)

`desktop/steam.ts` calls Valve's library itself, through koffi, in place of steamworks.js. steamworks.js has had no release since 2024 and can't say when the overlay opens or closes. steamworks-ffi-node is kept up, but is large for the few calls the game makes and leaves Valve's library to be fetched by hand. Ours makes about a dozen calls and is tested against a stand-in written in C. Valve's library still comes from the steamworks.js package, which is used for nothing else. If Steam ever needs a newer one, it comes from the Steamworks SDK.

- Steam is used only when it started the game, which it says in the program's environment. Otherwise its library isn't even loaded. If it refuses, the game starts without it.
- The overlay needs Chromium to draw inside the game's own program and not straight to the window. So those two settings are on only with Steam; `--no-steam-overlay` leaves them off. A graphics fault that Chromium would otherwise recover from then closes the game.
- The overlay is drawn only when the window is, and a paused game draws nothing (#317). With Steam, the window is drawn again 60 times a second while it can be seen. The game's own drawing still stops.

Tried with the real Steam on 2027-01-02, as Valve's test game (480), on Windows with an RTX 4070 SUPER and a 100 Hz screen: an achievement was taken away and unlocked again, the overlay opened and closed, and the tester found the picture, sound and keyboard fine. What the overlay needs cost nothing there: 100 frames a second with Steam, on the title and in play, with none of 600 late, the same as without. On a laptop with Intel Iris Xe graphics (59 Hz) the same worked, and play ran at 59 frames a second with 4 of 356 late; its title stopped once for about 3 seconds, the first time the game was ever started there, and whether Steam's settings had a part in that isn't known. Still to try: the overlay over a paused game for certain, and starting from the Steam library.

## Saved games as files (#404, 2027-01-02)

The desktop version keeps everything in files, as Steam copies files between computers and Chromium's storage is neither meant for that nor safe from being cleared. They're in `%APPDATA%\Earthstar`, one file for each thing kept: `saves` holds what the player has done (saved games with their Earlier points, bests, unlocks), and `settings` what suits that computer. So Steam Cloud can take the first and leave the second.

- `src/ui/browserStore.ts` is the only code that knows the difference. Saved games, Earlier points and setting aside a save that can't be read all work above it, the same in both versions.
- The page reads every file once, at the start. A save is written beside the old one and the page is answered at once; it's then made safe on the disk and renamed into place, in between frames. Whenever the power goes, one whole version is there. At worst the last moment's save is lost, not the game.
- What earlier desktop versions kept in Chromium's storage is moved to files at the first start.

## Window, trouble and licences (#406–#409, 2027-01-02)

- **Closing asks the page first.** The window's close is held back while the page saves, and it closes in the end whatever happens: after three seconds without an answer, or when its button is pressed again while the player is being asked something.
- **Nothing is fetched from the internet.** Chromium fetched a spelling dictionary from Google as soon as the window had the focus, even with spell checking off. Giving the checker no languages stops it. The desktop check now sends everything the program asks for to a stand-in and fails if there's anything.
- **The log is written by the program, not Electron's crash reporter**, which is made to upload. Folder names are stripped of the player's name before anything is written.
- **Licences are one list** that every build is checked against, so a new library can't ship unnoticed.
