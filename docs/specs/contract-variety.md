# Spec: contract variety

_Status: specced ([issue #74](https://github.com/rhysiboy-jpg/station/issues/74)). Follows the [docking playtest follow-ups](playtest-followups.md), from the docking playtest (2026-12-01). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The campaign has a fixed list of hand-written contracts (about a dozen across chapters 1 and 2). In the docking playtest the board felt thin and repetitive. The same few contracts come back, and before a lab there are too few to earn a module launch, so play turns into a grind. A longer hand-written list would still run out, and every new contract means writing and balancing it by hand. Players need a steady supply of different contracts that still read as real station work, with numbers that make sense for the station they've built.

## Solution

Contracts are generated from **Contract templates**. Each template describes one kind of real station work:
- the sort of sponsor who would ask for it;
- the demands it can make, as ranges;
- the length it runs;
- a one-sentence brief with blanks;
- how its reward and penalty scale with difficulty.

When the board is drawn or topped up, the game picks templates and fills them in for the station as it is now. The numbers are reachable with what the station has or can order, but a stretch beyond what it has already met. Numbers are rounded to values a person would ask for. Sponsors are fictional organisations of the right kind, and the brief reads as one plain sentence. The campaign's seed makes it all repeatable, and the hand-written starter contracts stay for the first board.

## User Stories

### Variety

1. As a player, I want the board to offer different contracts over a campaign, so that I don't keep seeing the same few.
2. As a player, I want no two offers on a board from the same template, so that each board has a spread of work.
3. As a player, I want a template I've just met to rest for a while, so that the same kind of work doesn't come straight back.
4. As a player, I want contracts of several kinds (crew presence, thermal stability, lab racks, data return, experiments), so that different parts of my station matter.
5. As a player, I want new templates to appear as chapters progress, so that later chapters bring new kinds of work.
6. As a player, I want a mix of short, easy contracts and longer, harder ones on most boards, so that I can choose between quick money and bigger rewards.

### Sized to the station

7. As a player, I want contracts sized to what my station can do now or could do with what I can order, so that every offer is reachable.
8. As a player, I want most offers to stretch a little beyond what I already meet, so that contracts push me to grow the station.
9. As a player, I want a contract the station already meets to pay little, so that easy money stays small (the existing rule: $5M at most).
10. As a player, I want harder contracts (more crew, more racks, colder, more data, longer) to pay more, so that the reward matches the effort.
11. As a player, I want a contract's penalty to scale with its reward, so that the risk matches too.
12. As a player, I want commercial contracts to pay more than they fine, so that taking them is usually worth it.

### Legible and realistic

13. As a player, I want each brief to be one plain sentence saying what's needed and why, so that I understand the work at a glance.
14. As a player, I want numbers that a person would ask for (2, 4 or 6 crew; whole degrees; round GB), so that contracts don't read as machine-made.
15. As a player, I want each template based on real station work (sleep and bone-loss studies, microgravity combustion, protein crystal growth, Earth imaging, materials tests, communications relays), so that the work feels grounded.
16. As a player, I want sponsors to be fictional agencies, companies and universities that fit the work, so that the world feels populated without naming real ones.
17. As a player, I want a sponsor to keep its name across a campaign, so that I can come to recognise who keeps asking.
18. As a player, I want a short title for each contract, so that the board and notices can name it.
19. As a player, I want research contracts to name the experiment and its temperature band, so that I know what the lab must hold.

### Repeatable and saved

20. As a player, I want the same seed to give the same contracts, so that a campaign can be replayed and bugs reproduced.
21. As a player, I want generated contracts saved with the campaign, so that a reload shows exactly the same offers and running contracts.
22. As a player with an older save, I want my running hand-written contracts to keep working, so that nothing breaks.

### Fits the board and its rules

23. As a player, I want generated contracts to obey the board's eligibility and top-up rules, so that the fuller board from the follow-ups spec stays full.
24. As a player, I want the starter contract to stay on the first board, so that chapter 1's guide still works.
25. As a player, I want chapter milestones that count commercial or research contracts to count generated ones, so that progress isn't tied to particular contracts.
26. As a player, I want the outcome notices and the news to name generated contracts the same way as written ones, so that the story reads the same.

### Content authors

27. As a content author, I want to add a template as data (sponsor kinds, demand ranges, length, brief with blanks, reward formula), so that adding variety is writing, not coding.
28. As a content author, I want a test to generate thousands of contracts from every template and check them against the contract rules, so that a bad template can't ship.
29. As a content author, I want a brief longer than 120 characters for any filled-in values to fail that test, so that briefs stay short.
30. As a content author, I want a template whose demands can't be reached with what can be ordered to fail that test, so that every offer is reachable.
31. As a content author, I want the content rules doc to say how to write a template, so that new ones follow the same style.

## Implementation Decisions

- **Still one seam: the simulation core.** Templates and the generator live in the core. The board, offers and running contracts carry the generated contract itself, not an id into a fixed list. The board's draw and top-up ask the generator for offers.
- **Contract template (data):**
  - an id, a kind (commercial or research) and the chapter it starts in;
  - sponsor kinds it draws from;
  - its demands as ranges over the existing holds and goals (crew at least, racks at least, cooler than, data sent) and, for research, an experiment's rack-hours and temperature band;
  - a length range in orbits;
  - a title list;
  - a brief with named blanks;
  - a reward formula: a base, a rate per unit of difficulty, and a rate per orbit of length;
  - a penalty as a share of the reward.

  New hold and goal kinds stay out of scope.
- **Sizing:**
  - The generator reads the station's capability: the crew cap, lab racks fitted and in the hold, labs joined or coming, the downlink, and the coolest temperature it holds.
  - From that it picks demands: at or a step beyond what the station meets, never beyond what it can reach by ordering what's unlocked.
  - Difficulty is how far the demands are beyond what it already meets, so a contract already met has difficulty 0 and pays at most $5M.
- **Rounding:** crew in steps of 2, racks in steps of 2, temperatures in whole °C, data in multiples of 5 GB, lengths in whole orbits, money to $0.5M.
- **Sponsors:**
  - Fictional names, built from per-kind word lists and kept as data, so a campaign has a stable cast.
  - A campaign generates its sponsors once from its seed, a few per kind, and templates pick among them.
  - No real organisation's names.
- **Variety rules:** no two offers on a board from the same template; a template rests after its contract is met (as contracts rest now); the hand-written starters stay as fixed contracts for the first board.
- **Determinism:** generation draws only from the campaign's seeded generator.
- **Saves:** format version 4. Offers and runs may carry a full contract. Older saves' contract ids resolve to the hand-written contracts, which stay available for that purpose.
- **Board rules from the follow-ups spec** (eligibility, the top-up, one lab teaser) apply to generated offers unchanged. The generator only proposes reachable contracts, and the lab teaser is a research template filled in as if a lab were there.
- **Content rule C2** extends to templates: it applies to every generated contract, and a new rule for writing templates goes in the content rules doc.

## Testing Decisions

- **What makes a good test:** it drives the public interface (commands, ticks, the campaign reader), never internals.
- **Core tests through the board:**
  - offers come from templates;
  - the same seed gives the same board;
  - offers are reachable for the station's capability;
  - no duplicate template on a board;
  - a met template rests;
  - the starter stays on the first board;
  - a running generated contract survives a save round-trip;
  - an older save's hand-written contract still runs;
  - milestones count generated contracts.
- **Property-style content test:** generate contracts from every template across many seeds and a range of station capabilities, and check that each:
  - has a one-sentence brief of 120 characters or less with no unfilled blanks;
  - has round numbers;
  - is reachable;
  - pays more for more difficulty;
  - pays at most $5M when already met;
  - is commercial and pays more than it fines, or is research with a valid experiment.
- **Browser test:** a generated offer shows its title, sponsor, brief and terms in Contracts, and can be accepted.
- **The winnable test** reruns on generated boards, with its autopilot accepting what it can meet, and its pace is recorded.
- **Prior art:**
  - the content rules tests (C2, C3);
  - the contracts and experiments tests;
  - the board tests;
  - the winnable test's autopilot.

## Out of Scope

- New hold or goal kinds (for example equipment on a hardpoint, or a module kept online). Each is its own decision.
- Controversial contracts and their effect on public interest.
- Partners, other orbits and their sponsors.
- Contract chains or storylines across contracts.
- Translating or localising briefs.

## Further Notes

- **Sources:** the docking playtest (2026-12-01): "Need more variety in contracts too, how would we create legible and realistic procedurally generated contracts that seem realistic?" It builds on the board rules in the [follow-ups spec](playtest-followups.md) (#65, especially #71).
- **Real references for templates:**
  - ISS sleep and bone-loss studies;
  - cool-flame combustion experiments;
  - protein crystal growth;
  - Earth imaging and data downlink campaigns;
  - materials exposure;
  - communications relay tests.
- **Glossary terms to add when built:** **Contract template**, **Sponsor**. **Contract** widens to cover generated ones.
- **Decisions made here, for review:**
  - templates use only today's holds and goals;
  - sponsors are generated once per campaign from word lists;
  - no duplicate template on a board;
  - the rounding steps;
  - the hand-written starters stay for the first board, and older saves keep their contracts.
