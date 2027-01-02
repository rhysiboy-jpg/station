# Earthstar

A browser game about designing a space station, where the layout of connected components is the puzzle. The repository is `station`.

**Play:** https://rhysiboy-jpg.github.io/station/

- [Game design](docs/design.md)
- [Glossary](GLOSSARY.md)
- [Prototype spec](docs/specs/prototype-sandbox.md)
- [Playtest checklist](docs/playtest.md)
- [Content rules](docs/content-rules.md): units, resources and the rules every new part follows
- [Decision records](docs/adr/)

## Development

Needs Node 22.

```sh
npm install
npm run dev        # dev server at http://localhost:5173
npm test           # the quick tests (about 35 s): everything but the campaign playthrough
npm run test:slow  # the campaign playthrough alone, on seeds 1 to 3 (about 2 minutes)
npm run test:slow:compare   # the same, compared with main's results in bench/slow-baseline.txt
npm run test:slow:baseline  # keep this run's results as the new baseline, committed with a balance change
npm run test:all   # every test, as CI runs them
npm run check      # typecheck, every test, browser tests: what CI runs on every PR
npm run test:watch # re-run tests on change
npm run typecheck  # type-check the core (no browser APIs) and the app
npm run build      # static build into dist/
npm run e2e        # browser smoke tests with Playwright (builds first)
npm run desktop:build  # the Windows version, into dist-desktop/, from the last build; add `-- linux` for Linux
npm run build:demo     # the free demo, into dist-demo/; `npm run desktop:build -- demo` then makes its Windows version, into dist-desktop-demo/
npm run licences       # write the licences the game shows, after adding or updating something it ships
npm run desktop:check  # play through the desktop version made for this computer
npm run bench      # sim speed: ms per tick on the bench stations
npm run bench:fps  # frames per second, paused and at 10× (builds first)
```

The benchmark's stations and its recorded results are in [`bench/`](bench/baseline.md). It isn't part of the test run.

## Layout

- `src/sim/`: the simulation core. Plain TypeScript with no rendering or browser dependencies ([ADR 0001](docs/adr/0001-typescript-sim-core-separate-from-rendering.md)). Its public interface is `src/sim/index.ts`; the view imports only from there. This is enforced twice: `tsconfig.sim.json` type-checks the core without DOM types, and `src/sim/boundary.test.ts` fails if the core imports any package.
- `src/sim/content.ts`: module types as data, so balancing is editing numbers.
- `src/view/`: the PixiJS 2D view, and Camera mode's 3D one in Three.js (`camera*.ts`). They read simulation state and draw it.
- `src/ui/`: HTML panels (status, alerts, inspector, challenge); the screens over the game, from the Title screen on (`screens.ts` decides which shows and where Back goes, `menus.ts` puts it on the page, styled by `src/screens.css`); and saves: the saved games kept in the browser (`savedGames.ts`), and files exported and imported (`saves.ts`).
- `bench/`: the performance benchmark, its stations and [results](bench/baseline.md).
- `e2e/`: browser tests (Playwright), one file per area, run in CI after the unit tests. Each test chooses its start with `test.use` (see `e2e/helpers.ts`) and its game state by name from `e2e/scenarios.ts`; the way through the screens is in `e2e/screens.ts`, for the benchmark too.
- `desktop/`: the desktop version ([ADR 0010](docs/adr/0010-stay-on-the-web-stack-for-steam.md)): an Electron window round the same build. `game.ts` has the rules for what it may open, `main.ts` is the window, `build.mjs` packages it, and `check.spec.ts` plays the finished program. CI makes the Windows one on every PR and keeps it for 14 days: open the run's page and download `earthstar-windows`. `check-speed.bat` in it measures how smoothly the game draws on that computer with different graphics settings (the game's own Speed test, in Settings, is the one for anyone to run), and `try-steam.bat` tries it with Steam. `keeper.ts` keeps saved games and settings as files, in `%APPDATA%\Earthstar` (`saves` and `settings`); `preload.ts` is all the page is given beyond what a browser has. `steam.ts` is the only way to Steam: it calls Valve's library itself, and the game runs the same without it. The demo is a program of its own, `earthstar-demo-windows` on the run's page, and keeps its files in the same folder as the full game, which is how a station carries on there.
- The free demo ([design](docs/design.md#demo)) is the same code built with `--mode demo`. `src/sim/demo.ts` says what it plays and `src/ui/demo.ts` holds it to that. Put the Steam page's address in `STORE_PAGE` there once there is one.
- `src/sound/`: what's heard. `heard.ts` decides from the station before and after, the view and the settings; `make.ts` makes each sound in code, on a thread of its own; `player.ts` plays them. `music.ts` decides which piece of music plays and how loud, and `jukebox.ts` fetches and plays it. `ui/sound.ts` ties it to the page.
- `src/main.ts`: owns the current station and what the player is doing (tool, selection, overlay), draws each frame and applies every command. The fixed-tick loop runs on a Web Worker (`ui/sim.worker.ts`, with the clock itself in `ui/simCore.ts`), which hands the station back as ticks run; `ui/simThread.ts` falls back to running it on the page. The camera (`ui/camera.ts`) and speed, pause and Skip to next (`ui/timeControls.ts`) are its own modules. Panels, banners, keyboard shortcuts and saves live in `src/ui/`, one file per campaign window. The UI asks the sim for every number and rule; `ui/simRules.test.ts` stops it restating them.

Pushes to `main` deploy to GitHub Pages through `.github/workflows/pages.yml`. CI runs on every pull request.

## Credits

Earth behind the station in the Illustrated look is NASA's Blue Marble and Black Marble imagery (public domain). Its clouds are Solar System Scope's 8K cloud map ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via Wikimedia Commons), made greyscale, compressed and, for Low Earth detail, halved in size. The stars beyond it are the Yale Bright Star Catalogue's. Its sources are listed in [src/assets/earth](src/assets/earth/README.md).

The music is from [Indie Meditations](https://yannz41.itch.io/indie-meditations-free-music-pack) by YannZ ([yannz.itch.io](https://yannz.itch.io), [Spotify](https://open.spotify.com/intl-it/artist/76CUcHd0t0XViSm9YBbHBw)), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), faded and evened in loudness, and in a crisis [Insistent](https://opengameart.org/content/insistent-background-loop) by yd (CC0). The pieces are listed in [src/assets/music](src/assets/music/README.md).

The logo and the menus are lettered in [Chakra Petch](src/assets/fonts/README.md), under the [SIL Open Font License](src/assets/fonts/OFL.txt).

Everything the game ships that other people made is listed in [licences/list.ts](licences/list.ts), and Credits opens it with every licence in full. A build stops if something in it isn't on the list.
