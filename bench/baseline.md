# Performance baseline

What `npm run bench` and `npm run bench:fps` measured, ticket by ticket, so each performance change shows its effect ([#179](https://github.com/rhysiboy-jpg/station/issues/179)). The numbers depend on the machine: compare runs made on the same one. These were made in a Claude Code cloud container (headless Chromium, software rendering).

The stations are in `fixtures/`: the chapter 5 save (6 modules), and sandbox stations of 25 and 50 modules from a seeded generator (`npm run bench:fixtures` rebuilds them).

## Before (#181)

Sim, ms per tick (median of 5 runs of 600 ticks):

| Station | ms/tick |
|---|---|
| chapter 5 (6 modules) | 0.236 |
| sandbox 25 | 1.048 |
| sandbox 50 | 6.455 |

Browser, frames per second (and median / p95 frame time):

| Station | Paused | 10× |
|---|---|---|
| chapter 5 | 52 fps (16.7 / 33.3 ms) | 32 fps (33.3 / 33.4 ms) |
| sandbox 25 | 42 fps (16.7 / 33.4 ms) | 27 fps (33.4 / 50.1 ms) |
| sandbox 50 | 35 fps (33.3 / 50.0 ms) | 9 fps (100.1 / 150.0 ms) |

At 10× the game runs 100 ticks a second, so sandbox 50 needs about 650 ms of sim per real second before anything is drawn.

## After #182–#189

Sim, ms per tick, as each change landed (one run each; the chapter 5 figure moves by ±0.05 from run to run):

| After | chapter 5 | sandbox 25 | sandbox 50 |
|---|---|---|---|
| Before (#181) | 0.236 | 1.048 | 6.455 |
| #182 sponsor cast kept | 0.21 | 0.98 | 6.29 |
| #183 faster flow solver | 0.23 | 0.77 | 2.1 |
| #184 heat solver skips needless work | 0.21 | 0.70 | 1.55 |
| #185 networks kept by layout | 0.22 | 0.48 | 1.5 |
| #216 heat shares follow the binding cut | 0.18 | 0.42 | 0.97 |

Browser at 10×, frames per second:

| After | chapter 5 | sandbox 25 | sandbox 50 |
|---|---|---|---|
| Before (#181) | 32 | 27 | 9 |
| #186 layered view (with the sim work) | 41 | 35 | 27 |
| #187 panels only when needed | 46 | 37 | 28 |
| #188 time budget per frame | 51 | 37 | 31 |
| #189 (last run) | 49 | 39 | 29 |

Paused, the big stations stay under 60 fps here because the container draws the canvas in software: a profile of a paused frame on sandbox 50 shows the game's own code under 2% of the time.

## #228: draw key, pulses, grid, sim memos

Measured before and after on the same machine (a different one from the rows above, so compare only these two). Sim, ms per tick, median (min) of 5 runs: unchanged within noise.

| | chapter 5 | sandbox 25 | sandbox 50 |
|---|---|---|---|
| Before | 0.271 (0.233) | 0.546 (0.526) | 1.269 (1.228) |
| After | 0.261 (0.237) | 0.576 (0.529) | 1.307 (1.217) |

Browser, frames per second, and how many times a second the station is drawn from scratch (`redraws`, new in #228):

| | chapter 5 paused / 10× | sandbox 25 paused / 10× | sandbox 50 paused / 10× |
|---|---|---|---|
| Before | 60 / 59 | 54 / 43 | 47 / 33 (p95 50 ms) |
| After | 60 / 60 | 55 / 54 | 50 / 36 (p95 33 ms) |

After, redraws stay at 0 to 0.5 a second. The bench stations have no warning; with a module in red the station used to be drawn again about 37 times a second, and a browser test now holds it under 10.


## Engine spike (2026-12-19)

New stations: `freeplay.json` (seed 1's playthrough after Free play, 10 modules) and `sandbox100.json` (100 modules, placed over a wider area). Sim, ms/tick, one run each on the same machine: free play 0.46, sandbox 50 1.37, sandbox 100 3.8 (5.2 with another job running). `bench/prof.ts` advances one station for a CPU profile; at 100 modules about 60% of a tick is the power solver's shedding loop (70 tries a tick, against 4 at 50 modules) and 18% the heat solver.

`bench/worker/run.ts` draws a station as the game does, with the simulation inline within the frame budget (the game today) or on a Web Worker; frames a second and ticks a second over 5 s:

| Station | Speed | Inline | Worker |
|---|---|---|---|
| sandbox 50 | 10× | 58 fps, 101 ticks/s | 59 fps, 100 ticks/s |
| sandbox 50 | 100× | 47 fps, 354 ticks/s | 60 fps, 802 ticks/s |
| sandbox 100 | 10× | 34 fps, 78 ticks/s | 55 fps, 101 ticks/s |
| sandbox 100 | 100× | 36 fps, 89 ticks/s | 50 fps, 144 ticks/s |
| free play | 100× | 60 fps, 1007 ticks/s | 60 fps, 1005 ticks/s |

See [ADR 0010](../docs/adr/0010-stay-on-the-web-stack-for-steam.md).

## #263: the simulation on a Web Worker

`bench:fps` now also prints ticks a second and the page's own script time a second, from Chrome's metrics. It turns off pausing for Decisions, which used to stop the clock part way through a measurement. It refuses to run if something already answers on its port: a preview server left from an earlier run used to answer in its place. `sandbox100.json` had four crew in rooms with no water, so it was abandoned 300 ticks in, in the middle of the 10× measurement. They're taken out (16 crew now), and nothing else changed.

Main and this branch, one after the other on the same machine, 1440×900:

| | Main | Worker |
|---|---|---|
| sandbox 50, 10× | 38 fps, 104 ticks/s, page script 205 ms/s | 40 fps, 105 ticks/s, 111 ms/s |
| sandbox 100, 10× | 17 fps (p95 67 ms), 39 ticks/s, 313 ms/s | 19 fps (p95 83 ms), 108 ticks/s, 230 ms/s |
| chapter 5, 10× | 58 fps, 103 ticks/s | 54 fps, 103 ticks/s |

So the 100-module station keeps up at 10× and draws a little faster. Frame rate here is held down by the container drawing in software: Chrome counts the page's main thread busy all the time, even paused, so a machine with a graphics card should gain more.

Skip to next, ticks a second while it runs (it wants 1,000; campaign stations jump quiet stretches in one go, so only the sandbox ones tick through):

| | Main | Worker |
|---|---|---|
| sandbox 25 | 349 | 809 |
| sandbox 50 | 163 | 425 |
| sandbox 100 | 31 | 106 |

Working out what's failing costs nearly a tick on the 100-module station (4.1 ms against 5.5 ms in Node). So the worker sends the ticks it has run about once a frame, with that worked out once, rather than after every slice of ticks.

## #264: power sheds in fewer tries

When a network can't serve everything, power drops items from the end one at a time and solves the network again after each (ADR 0004). Two exact shortcuts now reach the same answer with fewer solves:

- A module that no power can reach when the drops start will get nothing, whatever else is dropped. So its items are dropped at once.
- An item dropped that got no power wasn't used by the search, so the next solve would come out the same. That solve is read again instead.

`src/sim/shedding.test.ts` checks that the new loop and the one-at-a-time loop give the same report and the same tick, on every bench station and on 12 generated ones, in sunlight and eclipse, with batteries full and empty. It fails if either shortcut is made inexact. The shed-reason check is also worked out once a tier rather than once a module.

Solves a tick on the 100-module station: 70 before, 9 after. Sim, ms/tick (`npm run bench`, 5 runs of 600 ticks), on the same machine:

| | chapter 5 | free play | sandbox 25 | sandbox 50 | sandbox 100 |
|---|---|---|---|---|---|
| Before | 0.262 | 0.439 | 0.653 | 1.309 | 4.393 (min 4.286) |
| After | 0.262 | 0.367 | 0.532 | 1.412 | 2.544 (min 2.436) |

The 100-module station doesn't reach the 2 ms target. The biggest part left is heat's fair-share search, about 30% of a tick; power is now about 40%, mostly the solves that remain. The smaller stations' changes are within this machine's noise.

## #265: Skip to next on the 100-module station

`bench:fps` now measures Skip to next first on each station, as loaded, before the speeds. It then loads the station again for those. The skip is watched from the page, so its end is seen within a few milliseconds. It prints two rates. The first counts from the click. The second, "steady", counts from the first tick that moves, which leaves out the moment the skip takes to start. Campaign stations skip quiet stretches in one jump, so their rate is only how long the jump took. Names on the command line pick stations: `npm run bench:fps -- "sandbox 100"`.

Skip to next, ticks a second (it wants 1,000):

| | sandbox 25 | sandbox 50 | sandbox 100 |
|---|---|---|---|
| After #263 | 809 | 425 | 106 |
| After #264 | 863 | 572 | 271 |
| Now, from the click | 865 | 445 to 568 | 229 to 313 |
| Now, steady | 968 | 555 to 692 | 285 to 408 |

The ranges are from runs on the same machine an hour apart. The 100-module station doesn't reach 500. Timed inside the worker over a second of skipping, it spent 857 ms ticking (350 ticks, 2.45 ms each, the same as Node), 74 ms working out what's failing for the page, and 7 ms posting. A bare worker running the same ticks with nothing else does 378 a second. So what's left is the tick itself. ADR 0010 records the shortfall and the proposed next step.

What changed, all with exactly the same results (`src/sim/sharedSolves.test.ts` checks that the readings and the tick come out the same whichever is worked out first):

- What the page is sent re-solved every power network to find bottlenecks, though the tick had just worked out what runs. That part is now shared: finding bottlenecks only reads the solve.
- It also re-ran heat's fair-share search. The search's answer is now kept for the same inputs.
- Each module's power figures reuse the loads, batteries and sunlight its plan already holds.

Sim, ms/tick on the 100-module station, the same machine, one after the other: 2.22 for main and 2.21 now for the tick alone. With what the page is sent worked out every fourth tick, as the worker does at this speed, it's 2.70 for main and 2.35 now.

Tried and left out, since neither changed the tick measurably: the flow graph in flat typed arrays, and a max flow for heat that fills many paths per search.

`npm run bench` now:

| | chapter 5 | free play | sandbox 25 | sandbox 50 | sandbox 100 |
|---|---|---|---|---|---|
| ms/tick | 0.264 | 0.383 | 0.503 | 1.274 | 2.502 (min 2.417) |

## #278: the fair share in fewer solves

When the cooling loop can't keep up, the fair share search tries a share and, if it fits, reads who is held there from what can't push more heat to a radiator. It used to solve that share a second time from no flow first. When the try that fit had itself started from no flow, as it does on the first round, the graph already held exactly that solve, so the second one is skipped. On the 100-module station that's one solve of the loop a tick instead of two. `src/sim/fairShare.test.ts` checks the heat report and the temperatures 5 ticks on agree with solving twice, on every bench station and on 12 generated ones, as they are and 30 °C hotter.

Starting the search from last tick's share, as #278 first proposed, can't give exactly the same answer. Where the search follows a cut, the total the solver pushes across it and the cut's own capacity differ in the last bit about 70% of the time (sandbox 50 and generated stations, 1,800 cuts). Any start other than no flow changes that total, and the share and temperatures with it.

| | chapter 5 | free play | sandbox 25 | sandbox 50 | sandbox 100 |
|---|---|---|---|---|---|
| ms/tick, #265 | 0.264 | 0.383 | 0.503 | 1.274 | 2.502 (min 2.417) |
| ms/tick, now | 0.243 | 0.377 | 0.450 | 1.137 | 1.937 (min 1.926) |

Skip to next, ticks a second: sandbox 50 592 from the click and 706 steady; sandbox 100 338 and 450 (285 to 408 steady after #265).


## #273: detail by zoom, on the 100-module station

`bench:fps` now ends with the 100-module station in each look at the three levels of detail (`npm run bench:fps -- looks` for just those): far (zoom 0.35), middle (0.75) and near (1.5). It also measures Earth with one module in front of it, to show what Earth alone costs. Before and after on the same machine, 1440×900:

| Illustrated | Before: paused | After: paused | Before: 10×, page script | After: 10×, page script | Redraws a second at 10×, before / after |
|---|---|---|---|---|---|
| far | 10 fps (100 ms) | 15 fps (67 ms) | 227 ms/s | 98 ms/s | 2.5 / 0 |
| middle | 7 fps (150 ms) | 9 fps (100 ms) | 244 ms/s | 103 ms/s | 2.3 / 0 |
| near | 7 fps (150 ms) | 6 fps (183 ms) | 266 ms/s | 108 ms/s | 2.5 / 0 |

For comparison, after: the schematic is 20 to 21 fps paused at every level, with 121 to 127 ms/s of page script at 10× (238 to 244 before). Earth alone is 31 fps paused and only 7 fps at 10×, with 14 ms/s of page script. The schematic's own frame rate moved between runs by up to 5 fps, so small differences in fps mean little.

**This container can't show whether the frame budget is met.** It has no graphics card: Chromium draws every pixel in software, and Earth alone already takes 150 ms a frame at 10×. What can be measured is the game's own script, which is about 10% of the time at 10×, at every level. For the frame rate, run `npm run bench:fps -- looks --window` on a machine with a graphics card: without a window, Chromium draws in software there too. The first line it prints says what drew.

**On a laptop, plugged in, the frame budget is met at every level.** Windows, Intel Iris Xe graphics, a screen of about 60 Hz, 1440×900, commit 064eff7. Two runs, plugged in throughout, agree:

| Illustrated | fps | Median | p95 (both runs) | Page script (both runs) |
|---|---|---|---|---|
| far, paused | 60 | 16.7 ms | 16.9 / 16.9 ms | 42 / 47 ms/s |
| far, 10× | 60 | 16.7 ms | 16.9 / 16.9 ms | 275 / 275 ms/s |
| middle, paused | 60 | 16.7 ms | 16.9 / 16.9 ms | 49 / 50 ms/s |
| middle, 10× | 60 | 16.7 ms | 16.9 / 16.9 ms | 335 / 339 ms/s |
| near, paused | 60 | 16.7 ms | 16.8 / 16.8 ms | 67 / 78 ms/s |
| near, 10× | 60 | 16.7 ms | 16.8 / 16.9 ms | 348 / 348 ms/s |

The schematic and Earth alone also held 60 fps. The p95 is 0.1 to 0.2 ms over 16.7 in every row, Earth alone and the schematic included, so it's most likely the timing of the screen's refresh, not slow drawing: no frames were missed often enough to show. At 60 fps, 348 ms/s of page script is about 5.8 ms a frame, a third of the budget.

**On battery it's missed up close at 10×.** Two runs on the same laptop, unplugged throughout, in Windows' "Balanced" power mode ("Best performance" is what it uses plugged in), battery 79 to 81%, commit f59736d:

| Illustrated, 10× | fps (both runs) | Median | p95 (both runs) | Page script (both runs) |
|---|---|---|---|---|
| far | 60 / 60 | 16.7 / 16.7 ms | 16.8 / 16.9 ms | 546 / 646 ms/s |
| middle | 59 / 57 | 16.7 / 16.7 ms | 16.9 / 17.1 ms | 712 / 687 ms/s |
| near | 46 / 42 | 16.8 / 16.9 ms | 33.5 / 33.5 ms | 590 / 662 ms/s |

**What costs the time up close (#307).** The same laptop, on battery (73 to 70%) and "Balanced", 1440×900, 23 December 2026, commit 0896644: `npm run bench:fps -- near --window` draws the near view without one part at a time, everything twice. "Card" is how long the graphics card takes over a frame, its median.

| 10× | fps (both runs) | p95 | Card (both runs) | Draw calls a frame |
|---|---|---|---|---|
| schematic, near | 59 / 60 | 16.8 ms | 1.8 / 1.8 ms | 7 |
| middle | 60 / 60 | 16.8 ms | 7.0 / 6.4 ms | 172 |
| **near** (8 runs) | 45 to 52 | 33.4 to 33.5 ms | 8.7 to 9.9 ms | 315 |
| without smooth edges | 60 / 60 | 16.8 ms | 5.1 / 4.6 ms | 315 |
| without Earth | 58 / 59 | 16.9 ms | 6.9 / 6.3 ms | 315 |
| without room light | 60 / 58 | 16.8 ms | 7.2 / 7.0 ms | 188 |
| without what's off the screen | 57 / 60 | 33.1 / 16.8 ms | 9.2 / 8.3 ms | 222 |
| without hulls | 57 / 55 | 33.3 ms | 7.6 / 7.5 ms | 306 |
| without fittings | 58 / 56 | 16.9 / 33.3 ms | 7.9 / 7.9 ms | 255 |
| without equipment, crew or names, each | 54 to 56 | 33.3 to 33.4 ms | 8.4 to 8.7 ms | 285 to 316 |
| without panel lines, decks, window glow or rack lights, each | 45 to 53 | 33.3 to 33.5 ms | 8.4 to 9.0 ms | 305 to 315 |

No one part is the whole of it: the card has several milliseconds to spare on average, so it's the page's work and the card's together that miss a frame. Smooth edges and Earth cost the card most, but both show, and middle has them too and holds. What near adds is room light: 11 shapes laid over each other in every room, too many corners for Pixi to draw rooms together, so 127 more draw calls. And a third of the triangles were off the screen. So room light is now one picture for each kind of module, and what's off the screen isn't drawn. In the container that takes near from 331 draw calls a frame to 153, and from 111,000 triangles to 64,000.

**After that, near holds on battery too.** The same laptop, 1440×900, 23 December 2026, commit 42c8014, two runs each of `npm run bench:fps -- looks --window`: on battery ("Balanced", 64 to 61%), then plugged in ("Best performance"). At 10×:

| Illustrated | Battery: fps | p95 | Page script | Plugged in: fps | p95 | Page script |
|---|---|---|---|---|---|---|
| far | 60 / 60 | 16.8 / 16.8 ms | 509 / 546 ms/s | 60 / 60 | 16.9 / 16.9 ms | 259 / 254 ms/s |
| middle | 58 / 59 | 17.0 / 16.9 ms | 708 / 668 ms/s | 60 / 60 | 17.0 / 16.9 ms | 324 / 326 ms/s |
| near | 59 / 59 | 16.9 / 16.9 ms | 609 / 612 ms/s | 60 / 60 | 16.9 / 16.9 ms | 304 / 301 ms/s |

Paused, everything holds 60 fps. Far and middle are no slower than before. Each pressurised module now counts two more display objects, the picture of its light and what holds it, so the station has 166 more at middle and near. On battery, middle at 10× is now the closest to missing frames, and uses the most page script.

**The 8K clouds cost the card the same as the old ones.** The same laptop, on battery ("Balanced", 62 to 58%), 24 December 2026: `npm run bench:fps -- near earth --window` on the old clouds (9b8a2a1) and the new (c406d17), in turn, two runs each and two readings a run. Near at 10×:

| | fps | Card, median of each reading |
|---|---|---|
| old clouds | 58, 57 / 58, 59 | 8.2, 7.8 / 7.5, 7.4 ms |
| new clouds | 37, 39 / 59, 59 | 8.5, 7.8 / 7.3, 7.2 ms |

The first run on the new clouds hit a slow spell of about half a minute: five readings in a row at 35 to 44 fps, two of them with Earth left out, and none outside it. The card took no longer during it, and the processor ran slower (about 50% of its base speed, against 58% at the same point of the run before). In an earlier set of the same four runs, a spell also began in the first new run and carried on through the second old one. So drawing the clouds isn't the cause, but what sets the spells off isn't known.

In the first battery runs, before any of this: paused, every level holds 60 fps, and so do Earth alone and the schematic at every level and speed (59 to 60). Page script takes about twice as long as plugged in, but near uses no more of it than middle, which nearly holds, so script alone doesn't explain near: what's drawn there costs more too, as measured since (above). The simulation kept up with 10× throughout. Something else on the laptop was busy just before the second run, which may have slowed it. These runs can't tell battery power from the lower power mode. Two earlier runs, one on battery and one with the charger going in part way, dropped to 50 fps at near and 10× as well. A full screen, larger than the 1440×900 measured, hasn't been tried.

Where the script time went:

- A module entering or leaving a warning drew the whole station again, about 2.5 times a second on this station. Its ring is now set on the drawing already made.
- Drawing the station worked out the same layout as text three times for each module. It's now worked out once per layout.
- Labels fading as the view zooms drew the station again at each step. Their fade is now set on the drawing already made, and each level's drawing is kept while it still stands.

## #262: less repeated work in a tick

Four changes, all with exactly the same results:

- The max-flow solver carried nothing from one path search to the next. After pushing along a path, everything the search found before the first arc it filled still stands, so it now carries on from there. `src/sim/flow.test.ts` checks it against a fresh search each time, to the last bit, on 300 random graphs.
- A tick made a new modules list even when nobody moved, so whatever is remembered per layout was worked out again every tick. The list is now kept.
- Heat's fair share was kept under a key of some 200 numbers written out as text, every tick. The numbers are now compared instead.
- Power solved a tier a second time for batteries even when it couldn't use them. A network's connection limits and a module's lookup by id are also remembered now.

To check the results, 25 stations (the bench ones and 20 generated) were run for 1,358 ticks each, with batteries as saved and empty, and the station, power report and heat report compared with main's every 97 ticks: identical.

Sim, ms/tick (`npm run bench`), main and this branch one after the other on the same machine. It ran about 20 to 25% slower that day than when #278 was measured, so compare the rows with each other and not with earlier tables:

| | chapter 5 | free play | sandbox 25 | sandbox 50 | sandbox 100 |
|---|---|---|---|---|---|
| Main | 0.372 | 0.510 | 0.646 | 1.800 | 2.796 (min 2.672) |
| Now | 0.358 | 0.391 | 0.513 | 1.455 | 2.208 (min 2.053) |

`npm run bench:fps -- skip` is new: Skip to next five times over on the big sandbox stations. On the 100-module one a skip ends after 496 ticks, before the browser has finished compiling the simulation, so one skip alone reads low. The rate "from the click" now counts from the click itself; it used to include the time the benchmark took to press the button, so the older figures from the click are too low.

Skip to next, ticks a second from the click, median (range), main and this branch taking turns:

| | Main | Now |
|---|---|---|
| sandbox 50, 1440×900, 10 skips each | 597 (553 to 709) | 691 (550 to 888) |
| sandbox 100, 1440×900, 10 skips each | 353 (276 to 425) | 374 (311 to 561) |
| sandbox 100, a 480×300 page, 20 skips each | 377 (306 to 442) | 462 (334 to 560) |

**The container can't show whether 50× (500 ticks a second) is met on 100 modules.** It draws in software on the same few cores the simulation runs on, which is why a small page skips faster.

**On a laptop, plugged in, 50× is met.** Windows 11, Intel Core i7-1165G7, Intel Iris Xe graphics, "Best performance" power mode, 1440×900, commit f59736d. Three runs of `npm run bench:fps -- skip --window`, leaving out the first skip on each station in each run while the browser warms up, so 12 skips each. Ticks a second:

| | From the click, median (range) | Steady, range |
|---|---|---|
| sandbox 50 | 970 (786 to 988) | 808 to 1,015 |
| sandbox 100 | 604 (487 to 658) | 496 to 673 |

On sandbox 100, 11 of the 12 skips reached 500 and one ran at 487. The first skips, left out above, ran at 523 to 534. Skip to next wants 1,000 ticks a second, so sandbox 50 is close to as fast as it can go. Each skip lasts about a second, so this doesn't show how a much longer one holds up.

**On battery it isn't met.** The same laptop, commit and measurement about ten minutes later, unplugged, in "Balanced" power mode, battery 81 to 83%:

| | From the click, median (range) | Steady, range | Against plugged in |
|---|---|---|---|
| sandbox 50 | 310 (291 to 354) | 293 to 358 | 32% |
| sandbox 100 | 233 (218 to 271) | 219 to 272 | 39% |

That's about 23× on 100 modules. Skip to next still stops at the same moment, only later: this one took about 2 seconds rather than 1.

## #318: each reading worked out once for each station the page gets

The page's own script time, sandbox 100 at 10×, on a 480×300 page so that software drawing gets in the way less. Before (#317) and after (#318), taking turns, three runs of 5 seconds each, in a quiet container. Every run kept up 100 ticks a second:

| | Before, ms a second | After, ms a second | Frames a second |
|---|---|---|---|
| Schematic | 118 (115 to 123) | 75 (72 to 79) | 60 |
| Illustrated | 135 (128 to 144) | 133 (124 to 139) | 20 to 22 |

The Illustrated look shows no clear change here: at 20 frames a second in software, the time goes to the drawing, and three runs vary by more than there is to save.

Power now comes from the simulation's thread with each station. Copying it across costs about 0.31 ms, against 0.90 ms to work it out again on the page; the station itself takes 0.16 ms.

**On a laptop, plugged in** (Intel Iris Xe, "Best performance", 26 December 2026, `npm run bench:fps -- looks --window`): before both (7d72099), with #317 (d3982dd) and with #318 too (f276d13), taking turns, two runs each. Page script, ms a second. Everything held 60 fps:

| | Before both | With #317 | With #318 too |
|---|---|---|---|
| Illustrated paused, all levels | 40 to 54 | 7 to 8 | 7 |
| Schematic paused, all levels | 15 to 24 | 6 to 8 | 6 to 7 |
| Schematic at 10×, all levels | 123 to 154 | 109 to 135 | 88 to 96 |
| Illustrated at 10×, far | 253, 282 | 212, 251 | 193, 212 |
| Illustrated at 10×, middle | 324, 347 | 273, 323 | 263, 285 |
| Illustrated at 10×, near | 306, 331 | 264, 300 | 250, 270 |

So a paused game does almost nothing (#317). #318 saves about a quarter in the schematic. In the Illustrated look it was lower both times, by about 6 and 12%, but the runs themselves differ by more.

## #323: shared helpers and shorter functions

Meant to change nothing. Sim, ms/tick, fastest of each run's 5, averaged over 6 runs of each taking turns: chapter 5 0.24 before and 0.22 after, sandbox 100 1.77 and 1.77.

## #341: the station look, take two, against the look it replaces

The new look first cost 35 to 50% more a frame than the old one, with almost four times the triangles: rounded joins on thousands of thin outlines, and every person, badge and fitting drawn again wherever it appeared. Now small shapes have fewer corners, and each badge, person, rack and room's fittings is drawn once and shown as a picture from then on (`src/view/pictures.ts`). The build menu's pictures are plain images, as a page of canvases took the browser some time every frame.

The 100-module station at 10×, 1440×900, drawn in software in the container (`npm run bench:fps -- looks` and `-- near`), so only the rows' order means anything. Old and first are two runs each, now is one:

| | Old look | New look at first | New look now |
|---|---|---|---|
| Zoomed out, median ms a frame | 217 to 233 | 233 to 250 | 200 |
| Middle | 283 | 383 | 250 |
| Zoomed in | 250 to 283 | 383 to 433 | 267 |
| Middle, triangles and draw calls | 85,000 and 182 | 317,000 and 607 | 67,000 and 251 |
| Zoomed in, triangles and draw calls | 65,000 and 154 | 244,000 and 473 | 54,000 and 193 |

**On a laptop, plugged in, it's as smooth as the old look.** Windows 11, Intel Core i7-1165G7, Intel Iris Xe graphics, 1440×900, 25 and 26 December 2026: `npm run bench:fps -- looks --window` on the old look (9eb83e8) and the new (5c27ba7), taking turns, two runs each, and one run of the game as it is now (5c1cc62). "Best performance" power mode. Every level held 60 fps in every run, p95 at most 17.0 ms. Page script at 10×, ms a second:

| Illustrated, plugged in, 10× | Old look | New look | Now |
|---|---|---|---|
| far | 213, 239 | 236, 206 | 221 |
| middle | 266, 274 | 311, 276 | 283 |
| near | 253, 258 | 283, 266 | 271 |

**On battery it's as fast too, unless the laptop slows its processor down. Then both looks miss frames, the new one a little more.** The same laptop on 26 December, "Balanced", battery 78 to 72%: the game as it is now (5c1cc62) and the old look (9eb83e8), six runs in the order now, old, old, now, now, old, with the processor's speed read every 5 seconds. Partway through, the processor slowed down: from the fourth run on it sat at about 36% of its base speed while the game was being built, before anything was drawn, against 57 to 72% in the first three, and building took about twice as long. So compare runs in the same state. Paused, everything held 60 fps. Illustrated at 10×:

| | Usual speed: now | Usual speed: old look | Slowed down: now | Slowed down: old look |
|---|---|---|---|---|
| Runs | 1 | 2 | 2 | 1 |
| Processor, average over each run | 56% | 56%, 55% | 46%, 44% | 45% |
| far, fps | 60 | 60, 60 | 46, 45 | 54 |
| middle, fps | 59 | 59, 60 | 38, 39 | 42 |
| near, fps | 60 | 60, 60 | 43, 44 | 47 |
| far, page script | 557 ms/s | 579, 523 ms/s | 811, 799 ms/s | 824 ms/s |
| middle, page script | 635 ms/s | 685, 716 ms/s | 891, 898 ms/s | 952 ms/s |
| near, page script | 676 ms/s | 629, 632 ms/s | 924, 917 ms/s | 928 ms/s |

An earlier set on 25 December (battery 62 to 54%) fits. The game as it is now held 59 to 60 fps at a processor average of 57%. The commit that brought in the new look (5c27ba7) ran at 38 to 46 fps in both its runs, at 50 and 45%, the second with the same slow build, while the old look's two runs held 60 at 52 and 56%. What sets the slowing off isn't known (see also #273). It's the 100-module station at 10×, the hardest case there is.

The page's own work hasn't grown: old and now taking turns in the container, three runs each at 10× on a 480×300 page, took 119 and 115 ms/s of script in the schematic, and 144 and 138 in the Illustrated look. The new look does put more on the screen (1,833 display objects against 1,433 at middle), which fits it missing a few more frames when the processor is slow. The largest single piece of that work in the Illustrated look is working out the heat flows again on the page every tick, to light the equipment: about a fifth.

## #349: Camera mode on the 100-module station

`npm run bench:fps -- camera` changes something every frame, as nothing is drawn otherwise, at 1440×900. Drawn in software in the container, so only the rows against each other mean anything. Two runs each, median ms a frame:

| | Median ms a frame |
|---|---|
| Looking round | 417, 417 |
| Looking round, close up | 600, 650 |
| Turning Earth | 333, 367 |
| Moving the sun (shadows worked out each frame) | 400, 450 |
| With a full nebula | 450, 467 |
| With six astronauts | 383, 433 |
| Screen twice as sharp | 817, 767 |
| Nebula and astronauts, twice as sharp | 1,433, 1,200 |

It opens in about 3.5 s here. After ten openings and closings the page held 0.9 MB more (15.9 MB, then 16.8); a browser test fails at 3.

**On a laptop it's smooth.** Windows 11, Intel Core i7-1165G7, Intel Iris Xe graphics, 1440×900, 25 and 26 December 2026, commit 5c1cc62, `npm run bench:fps -- camera --window`, two readings each:

| | Battery ("Balanced"): fps | p95 | Plugged in ("Best performance"): fps | p95 |
|---|---|---|---|---|
| Looking round, close up too; turning Earth; moving the sun; six astronauts | 60 | 16.9 to 17.3 ms | 60 | 16.8 to 16.9 ms |
| With a full nebula | 58, 56 | 17.2, 33.2 ms | 60, 60 | 16.9 ms |
| Screen twice as sharp | 56, 56 | 33.3, 33.4 ms | 60, 60 | 16.9 ms |
| Nebula and astronauts, twice as sharp | 26, 27 | 50.6 ms | 43, 42 | 33.4, 50.0 ms |

Only everything at once on a screen twice as sharp is slow. It opens in 3.4 to 5.0 s on battery and 1.7 to 2.1 s plugged in.

## #363: the Title screen

`npm run bench:fps -- title` opens it five times at 1440×900, then watches it run while Earth drifts: on a first visit, with the ready-made station behind it, and with the 100-module station to carry on with. Nothing is kept from one opening to the next, but it all comes from the same computer, so downloading takes next to no time. Drawn in software in the container, so its 8 frames a second mean nothing; the rest is mostly the page's own work. Median, and range:

| | First visit | 100 modules |
|---|---|---|
| Can be used: Continue or New game answers | 147 ms (133 to 150) | 126 ms (118 to 139) |
| The station shows | 1,574 ms (1,375 to 1,710) | 1,263 ms (1,197 to 1,378) |
| Earth is behind it | 2,784 ms (2,689 to 3,220) | 2,418 ms (2,275 to 2,686) |
| The page's script while it runs | 6 ms a second | 5 ms a second |

Continue showed this soon before #363 too, but did nothing until the graphics had started.

**On a laptop it holds 60 fps.** Windows 11, Intel Core i7-1165G7, Intel Iris Xe graphics, 1440×900, 25 and 26 December 2026, commit 5c1cc62, `npm run bench:fps -- title --window`. Median, and range:

| | Battery: first visit | Battery: 100 modules | Plugged in: first visit | Plugged in: 100 modules |
|---|---|---|---|---|
| Can be used | 425 ms (384 to 475) | 367 ms (346 to 388) | 144 ms (143 to 153) | 177 ms (163 to 182) |
| The station shows | 1,399 ms (1,373 to 1,454) | 1,821 ms (1,744 to 1,932) | 641 ms (626 to 794) | 1,153 ms (1,132 to 1,197) |
| Earth is behind it | 2,539 ms (2,434 to 2,585) | 2,960 ms (2,867 to 3,086) | 1,171 ms (1,161 to 1,318) | 1,716 ms (1,685 to 1,788) |
| While it runs | 60 fps, p95 17.2 ms | 60 fps, p95 17.0 ms | 60 fps, p95 16.9 ms | 60 fps, p95 17.0 ms |
| The card, a frame | 3.0 ms | 2.9 ms | 3.2 ms | 2.4 ms |
| The page's script | 54 ms a second | 52 ms a second | 29 ms a second | 24 ms a second |

## #373: the panels in play, and sound

**On a laptop on battery everything still holds 60 fps while the processor runs at its usual speed.** Windows 11, Intel Core i7-1165G7, Intel Iris Xe graphics, 1440×900, 26 December 2026, "Balanced", battery 73 to 64%: `npm run bench:fps -- --window` before (a826b60) and after (dea826d), taking turns, two runs each, with the processor's speed read every 5 seconds. The first two runs match, at 62 and 63% of its base speed. The processor slowed down during the other two, for about two minutes before and four after, so those two can't be compared. The 100-module station at 10×, page script in ms a second, from the first two:

| | Before | After |
|---|---|---|
| The stations' own measure (Schematic) | 635, 59 fps | 586, 60 fps |
| Schematic: far, middle, near | 306, 301, 298 | 274, 297, 295 |
| Illustrated: far, middle, near | 432, 547, 490 | 557, 658, 604 |
| Paused, any look | 10 to 13 | 12 to 14 |
| Title, first visit: can be used, station shows, Earth behind it | 451, 1,404, 2,457 ms | 432, 1,403, 2,446 ms |

The Illustrated look's page script is 20 to 30% higher after, still at 60 fps. An earlier set that day, not a fair one (standby, and the charger in for a moment), leans the same way at far and near: 457, 583 and 544 before, 570, 572 and 602 after. No cause was found in the game. With the painting itself left out, in the container, the same station, look and zoom (far) took 302 and 319 ms/s before and 287 and 288 after, of which sound took about 2. The laptop also varies this much by itself: its runs for #341, at its usual speed on battery, took 523 to 579 at far. So it's noted, not explained.

Slowed down, the Illustrated look ran at 42, 37 and 42 fps after, where #341's runs of the game before had 45, 38 and 43. Only on battery so far, not plugged in.

## #378: sound, with music

**Once it has settled, sound costs a laptop on battery about one frame a second, and worked out 0.05 seconds ahead, nothing that shows.** The same laptop on "Balanced", 27 December 2026, battery 47 to 43%, built-in speakers with Windows' audio enhancements on: `npm run bench:fps -- sound --window` at a7ed82b, the 100-module station in the Illustrated look, zoomed in at 10×. Seven parts forwards, then back, two measurements each time; the processor averaged 55% of its base speed throughout.

| Heard | fps, the four | Average | Slow frames (p95 over 30 ms) |
|---|---|---|---|
| Nothing | 58, 57, 59, 57 | 57.8 | 0 of 4 |
| Sound running, with nothing in it | 56, 56, 58, 57 | 56.8 | 1 of 4 |
| The hum alone | 58, 57, 58, 57 | 57.5 | 0 of 4 |
| The music alone | 56, 56, 57, 58 | 56.8 | 1 of 4 |
| Both | 54, 57, 58, 56 | 56.3 | 2 of 4 |
| Both, 0.05 s ahead | 58, 58, 60, 58 | 58.5 | 0 of 4 |
| Both, 0.15 s ahead | 59, 55, 58, 59 | 57.8 | 0 of 4 |

What's in the sound hardly matters: the cost is the browser handing it over 100 times a second. The game now asks for 0.05 seconds at a time. The differences are small beside how much one measurement varies, so this is the likeliest reading, not proof.

An earlier run that evening (5f676fc) turned sound off and on in turn within one game, and measured 1.5 seconds after each change: 55, 50 and 50 fps with sound at far, middle and near against 59, 57 and 58 without. That includes sound starting up and the tense music being fetched and unpacked. So turning sound on, or a change of music, can cost a few frames for a moment; how much of each wasn't separated.

## #391: the crew, moving

**The game runs at the same frame rate as before the crew moved. At 1× it does more work for it, because something now always moves.** The same laptop, 27 December 2026, battery 100 to 98%: `npm run bench:fps -- crew --window` before any of the crew work (634d31d, with this `fps.ts`) and after all of it (192f9a7), in the order before, after, after, before, with the browser in front throughout. Averages of four measurements each, before → after:

| | fps | Drawn a second | Page script, ms a second | The card, ms a second |
|---|---|---|---|---|
| Ready-made station, 1× | 60 → 60 | 10 → 32 | 93 → 170 | 44 → 104 |
| Ready-made station, 10× | 60 → 60 | 60 → 60 | 304 → 348 | 212 → 217 |
| 100 modules, 1× | 60 → 60 | 10 → 32 | 184 → 301 | 96 → 217 |
| 100 modules, 10× | 54 → 55 | 54 → 55 | 571 → 651 | 518 → 515 |
| Spacewalk, 1× | 60 → 60 | 10 → 31 | 83 → 136 | 32 → 66 |

A quiet station at 1× used to be drawn only as each tick ran, 10 times a second; crew are drawn up to about 30 (`CREW_FRAME_MS`). That's still about half of what 10× asks of the card. At 10×, already drawn every frame, the card does the same as before and the page's script about 14% more. What it does to battery life wasn't measured: 2% over all four runs is too little to tell.
