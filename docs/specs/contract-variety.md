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

Varying only the numbers makes contracts feel like a spreadsheet (as in *Kerbal Space Program* or *Elite Dangerous*), so this spec also varies the contracts themselves:
- **Story contracts:** about one board offer in four is hand-written, with its own brief, sponsor and sometimes its own chapter.
- **Complications:** about a third of contracts change partway through, with an extension, a tighter demand or an urgent add-on. The player can take the new terms or carry on with the old ones.
- **Reward choice:** about a quarter of contracts offer a choice of reward on accepting: money, public interest, or a discount on an unlock.
- **Sponsor standing:** sponsors remember you. Meeting their contracts raises your standing with them, which unlocks bigger offers; failing lowers it.
- **Varied text:** each template has several sentence shapes and word choices, so the same brief doesn't come back word for word.
- **Layout-based demands:** in a second phase, new hold kinds ask about how the station is built, not just what it holds: equipment on a hardpoint, a module kept online, docking ports kept free, and a module kept below a temperature on its own.

## User Stories

### Variety

1. As a player, I want the board to offer different contracts over a campaign, so that I don't keep seeing the same few.
2. As a player, I want no two offers on a board from the same template, so that each board has a spread of work.
3. As a player, I want a template I've just met to rest for a while, so that the same kind of work doesn't come straight back.
4. As a player, I want contracts of several kinds (crew presence, thermal stability, lab racks, data return, experiments), so that different parts of my station matter.
5. As a player, I want new templates to appear as chapters progress, so that later chapters bring new kinds of work.
6. As a player, I want a mix of short, easy contracts and longer, harder ones on most boards, so that I can choose between quick money and bigger rewards.

### Story contracts, complications, choices and sponsors

7. As a player, I want about one board offer in four to be a hand-written story contract, so that I keep meeting something written by a person.
8. As a player, I want story contracts that belong to a chapter, so that the story of the campaign shows up in its contracts.
9. As a player, I want some contracts to change partway through (an extension for more pay, a tighter demand, or an urgent add-on), so that a running contract can still surprise me.
10. As a player, I want a complication to come as a choice (take the new terms, or carry on with the old), so that it's a decision rather than a penalty.
11. As a player, I want at most one complication per contract, explained in a notice, so that contracts stay readable.
12. As a player, I want some contracts to offer a choice of reward when I accept them (money, public interest, or a discount on an unlock), so that accepting is a decision.
13. As a player, I want sponsors to remember me: meeting their contracts raises my standing with them, and failing lowers it, so that repeat business means something.
14. As a player, I want a higher standing to bring bigger, better-paid offers from that sponsor, so that loyalty pays.
15. As a player, I want to see each sponsor's standing (three levels) in Contracts, so that I know who I'm in favour with.

### Layout-based demands (second phase)

16. As a player, I want contracts that ask for equipment on a hardpoint (for example a materials test fitted outside), so that the station's outside matters.
17. As a player, I want contracts that ask for a module to stay online for their length, so that keeping one part running is the challenge.
18. As a player, I want contracts that ask for a number of docking ports kept free, so that I plan around visiting spacecraft.
19. As a player, I want contracts that ask for one module to stay below a temperature while the rest run warmer, so that its place in the layout matters.
20. As a content author, I want each new hold kind to follow the content rules and work in challenges too, so that holds stay one system.

### Sized to the station

21. As a player, I want contracts sized to what my station can do now or could do with what I can order, so that every offer is reachable.
22. As a player, I want most offers to stretch a little beyond what I already meet, so that contracts push me to grow the station.
23. As a player, I want a contract the station already meets to pay little, so that easy money stays small (the existing rule: $5M at most).
24. As a player, I want harder contracts (more crew, more racks, colder, more data, longer) to pay more, so that the reward matches the effort.
25. As a player, I want a contract's penalty to scale with its reward, so that the risk matches too.
26. As a player, I want commercial contracts to pay more than they fine, so that taking them is usually worth it.

### Legible and realistic

27. As a player, I want each brief to be one plain sentence saying what's needed and why, so that I understand the work at a glance.
28. As a player, I want numbers that a person would ask for (2, 4 or 6 crew; whole degrees; round GB), so that contracts don't read as machine-made.
29. As a player, I want each template based on real station work (sleep and bone-loss studies, microgravity combustion, protein crystal growth, Earth imaging, materials tests, communications relays), so that the work feels grounded.
30. As a player, I want sponsors to be fictional agencies, companies and universities that fit the work, so that the world feels populated without naming real ones.
31. As a player, I want a sponsor to keep its name across a campaign, so that I can come to recognise who keeps asking.
32. As a player, I want a short title for each contract, so that the board and notices can name it.
33. As a player, I want research contracts to name the experiment and its temperature band, so that I know what the lab must hold.

### Repeatable and saved

34. As a player, I want the same seed to give the same contracts, so that a campaign can be replayed and bugs reproduced.
35. As a player, I want generated contracts saved with the campaign, so that a reload shows exactly the same offers and running contracts.
36. As a player with an older save, I want my running hand-written contracts to keep working, so that nothing breaks.

### Fits the board and its rules

37. As a player, I want generated contracts to obey the board's eligibility and top-up rules, so that the fuller board from the follow-ups spec stays full.
38. As a player, I want the starter contract to stay on the first board, so that chapter 1's guide still works.
39. As a player, I want chapter milestones that count commercial or research contracts to count generated ones, so that progress isn't tied to particular contracts.
40. As a player, I want the outcome notices and the news to name generated contracts the same way as written ones, so that the story reads the same.

### Content authors

41. As a content author, I want to add a template as data (sponsor kinds, demand ranges, length, brief with blanks, reward formula), so that adding variety is writing, not coding.
42. As a content author, I want a test to generate thousands of contracts from every template and check them against the contract rules, so that a bad template can't ship.
43. As a content author, I want a brief longer than 120 characters for any filled-in values to fail that test, so that briefs stay short.
44. As a content author, I want every template to have at least three sentence shapes for its brief and several titles, checked by that test, so that text varies.
45. As a content author, I want a template whose demands can't be reached with what can be ordered to fail that test, so that every offer is reachable.
46. As a content author, I want the content rules doc to say how to write a template, so that new ones follow the same style.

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

  Templates also carry their text variants: at least three brief shapes and several titles, with word choices for some blanks (a small text grammar).
  In the first phase they use today's holds and goals; the second phase adds layout-based hold kinds (see below).
- **Sizing:**
  - The generator reads the station's capability: the crew cap, lab racks fitted and in the hold, labs joined or coming, the downlink, and the coolest temperature it holds.
  - From that it picks demands: at or a step beyond what the station meets, never beyond what it can reach by ordering what's unlocked.
  - Difficulty is how far the demands are beyond what it already meets, so a contract already met has difficulty 0 and pays at most $5M.
- **Rounding:** crew in steps of 2, racks in steps of 2, temperatures in whole °C, data in multiples of 5 GB, lengths in whole orbits, money to $0.5M.
- **Sponsors:**
  - Fictional names, built from per-kind word lists and kept as data, so a campaign has a stable cast.
  - A campaign generates its sponsors once from its seed, a few per kind, and templates pick among them.
  - No real organisation's names.
- **Story contracts:** the hand-written contracts become a pool of story contracts (the starters among them). A board draw makes about one offer in four a story contract when one is eligible and not resting. Story contracts may belong to a chapter, and they follow the same contract rules.
- **Complications** are data on a template: a kind (an extension, a tighter demand, or an urgent add-on), when it can happen (a share of the way through), the change to the demands and terms, and its notice text. About a third of generated contracts carry one, chosen at generation. When it fires, the contract waits for the player's choice (take the new terms, or carry on with the old), shown as an outcome-style notice; until then the old terms hold. At most one per contract.
- **Reward choice:** about a quarter of generated contracts offer two or three rewards (money, public interest, or a discount on an unlock), chosen when accepting. The choice is saved on the running contract.
- **Sponsor standing:** campaign state with three levels per sponsor (new, trusted, favoured), raised by meeting their contracts and lowered by failing one. A higher standing widens the demand range the generator may use for that sponsor and raises its reward rate. Contracts shows each sponsor's standing.
- **Layout-based hold kinds (second phase):** equipment fitted on a hardpoint; a named module kept online; a number of docking ports kept free; one module kept below a temperature. Each is a new kind of the shared hold model, so challenges can use it too, with content rules and tests to match.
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
  - is commercial and pays more than it fines, or is research with a valid experiment;
  - has a brief and title drawn from its text variants, with every template showing at least three distinct brief shapes across seeds.
- **Core tests for the shape of contracts:**
  - story contracts make up about a quarter of offers over many boards;
  - a complication fires at its point and waits for a choice, keeping the old terms until then;
  - taking or refusing a complication changes the terms as it should;
  - a reward choice is saved and paid as chosen;
  - sponsor standing rises and falls with outcomes and changes later offers;
  - each new hold kind (second phase) is met and broken as expected, in a contract and in a challenge.
- **Browser tests:**
  - a generated offer shows its title, sponsor, brief and terms in Contracts, and can be accepted;
  - a reward choice when accepting;
  - a complication's notice and its two choices;
  - sponsor standing shown in Contracts.
- **The winnable test** reruns on generated boards, with its autopilot accepting what it can meet, and its pace is recorded.
- **Prior art:**
  - the content rules tests (C2, C3);
  - the contracts and experiments tests;
  - the board tests;
  - the winnable test's autopilot.

## Out of Scope

- Hold kinds beyond the four layout-based ones listed above.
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
- **Glossary terms to add when built:**
  - **Contract template**;
  - **Sponsor**;
  - **Standing**;
  - **Story contract**;
  - **Complication**.

  **Contract** widens to cover generated ones.
- **How other games handle this:**
  - *KSP* and *Elite* show the risk of varying only numbers;
  - *RimWorld*'s quest parts (trigger, demand, complication, reward choice) and *FTL*/*Stellaris*'s mix of authored and slotted events are the models for this spec.
- **Decisions made here, for review:**
  - phase one uses today's holds and goals, and phase two adds four layout-based hold kinds;
  - about 1 in 4 offers is a story contract, 1 in 3 contracts has a complication, and 1 in 4 offers a reward choice;
  - three standing levels per sponsor;
  - sponsors are generated once per campaign from word lists;
  - no duplicate template on a board;
  - the rounding steps;
  - the hand-written starters stay for the first board, and older saves keep their contracts.
