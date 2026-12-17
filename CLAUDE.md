# Orbitwright

A browser game about designing a space station, where the layout is the puzzle. See [README.md](README.md) for commands and layout, and [docs/design.md](docs/design.md) for the game.

## Adding content

New modules, equipment, resources and challenges follow [docs/content-rules.md](docs/content-rules.md). The mechanical rules are enforced by `src/sim/content.test.ts`; if a new part needs to break one, change the rule in the doc first.

## Testing while working

Keep the loop quick and save the long checks for the end:

- While working on a ticket, run `npm test` (the quick tests, about 35 s) and `npm run typecheck`. Run `npx vitest run <file>` for just the tests you are changing.
- Run `npm run test:slow` (the full campaign playthrough on three seeds, about 2 minutes) only when a change could affect balance or pacing: content numbers, contracts, the board, money, interest, chapters, or the playthrough's autopilot.
- Run `npm run e2e` only when the change touches the UI.
- Before pushing a batch of tickets or opening a PR, run `npm run check` once: typecheck, every test with each file isolated, and the browser tests. CI runs the same tests.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for rhysiboy-jpg/station. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
