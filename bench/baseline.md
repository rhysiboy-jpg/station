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
