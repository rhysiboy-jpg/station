# Spec: contracts, take two

_Status: specced ([issue #142](https://github.com/rhysiboy-jpg/station/issues/142)). From the "Contracts, take two" design session (2026-12-03), which followed the contract variety playtest (2026-12-02): decisions in [design.md](../design.md#contracts-take-two-design-session-2026-12-03). Follows the [contract variety spec](contract-variety.md) and the [contract playtest follow-ups spec](contract-playtest-followups.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The contract variety playtest found that contracts start off engaging but turn repetitive. Five things make them so:

- **Every contract has the same shape.** It's either "keep something true for N orbits" or "send some data", and the starting station often already meets it. Accepting one means waiting, then getting paid.
- **The variety is only in the numbers.** Sponsors, titles and briefs change, but what a contract asks, how long it runs, what it pays and how it ends don't.
- **Experiments are easy.** Quality is just the share of time a rack is powered, tended and in its temperature band. With enough batteries and solar, that's nearly 100%.
- **Public interest seems to do little.** It sets funding, and nothing the player can see.
- **The contract limit is arbitrary.** It's a flat 3 (5 with Mission control), unrelated to the station.

A player also can't see how sponsors regard them. Standing is shown only as a word on each offer.

## Solution

Contracts differ in **kind**, in **who offers them** and in **how they run**. The board makes the difference visible at a glance, with the detail one step away.

- **Four kinds of contract:**
  - **Service** contracts keep something true.
  - **Build** contracts have something done by a deadline, and are met the moment it's done.
  - **Host** contracts look after a **Visiting payload** or **Visitors** while they're docked.
  - **Experiment** contracts run an experiment.

  Each is also commercial (pays money) or research (earns public interest), as now.
- **Sponsor tiers:** Local, National and Flagship. National sponsors offer from public interest 40, Flagship from 65. Bigger sponsors pay more and ask more. Public interest now visibly decides who offers.
- **Sponsors have a leaning:** the kinds they prefer, and whether they reward speed, quality or reliability. They write in their own voice: gentle satire of types of institution, never real ones.
- **New shapes:**
  - **Programmes** chain 2 to 4 contracts of different kinds.
  - **Rush offers** are short, well paid and gone in an orbit.
  - **Retainers** pay every orbit after a minimum term.
  - **Visitors** need beds, air and food, and pay well for it.
- **New rewards:** supplies, a free launch, a crew member, or keeping a hosted payload as a **Prototype**, a part that's hard to earn.
- **Controversial contracts** open in chapter 3. They're offered more often the higher public interest is, pay 2 to 3 times the usual, and cost public interest on accepting and standing with Flagship sponsors.
- **Experiments are disturbed** by docking, unloading and spacewalks next to the lab, and by a crowded lab. Flagship research asks for narrower bands and a higher pass mark.
- **The contract limit comes from the crew:** one, plus one for every 2 crew, plus 2 with Mission control.
- **The board prefers a kind it isn't showing.** Offer cards show a slim face (title, sponsor, pay, flags, one Needs verdict). The detail (Needs, payback, terms, leaning) opens on hover or tap.
- **A Sponsors tab** in the Contracts window shows each sponsor's tier, standing, progress, leaning and any cooling.

## User Stories

### Kinds of contract

1. As a player, I want contracts of different kinds (keep something running, build something, host a payload or visitors, run an experiment), so that the board isn't the same request in different words.
2. As a player, I want a Build contract to be met the moment I've done it, so that planning my launches well pays off early.
3. As a player, I want a Build contract to fail only if its deadline passes, and to keep what I built, so that building for a contract is never wasted.
4. As a player, I want a Host contract's payload to dock at a port I pick, so that hosting is a layout choice.
5. As a player, I want a hosted payload to need power, cooling and data, so that my station has to be built to host it.
6. As a player, I want a payload the sponsor launches at no cost to me, so that the contract is about hosting, not buying.
7. As a player, I want a payload that can't dock for lack of a port to count against its deadline, so that a full dock has a cost.
8. As a player, I want a payload to leave by itself when its stay ends, freeing its port, so that hosting is temporary.
9. As a player, I want each kind marked on its card, so that I can tell kinds apart at a glance.
10. As a player, I want Service and Build contracts from chapter 1, and Experiment and Host contracts from chapter 2, so that the campaign opens simply.

### Sponsors

11. As a player, I want sponsors in three tiers (Local, National, Flagship), so that I can tell a small job from a prestigious one.
12. As a player, I want National sponsors to offer once public interest reaches 40 and Flagship ones at 65, so that public interest visibly decides who works with me.
13. As a player, I want Local sponsors always to offer, so that low public interest still leaves me work.
14. As a player, I want bigger tiers to pay more and ask more, so that prestige is earned.
15. As a player, I want each sponsor to have a leaning (the kinds it offers most, and whether it rewards speed, quality or reliability), so that sponsors feel like characters.
16. As a player, I want a sponsor's leaning to pay a bonus when I meet it (finishing early, quality above 80%, no lapses), so that knowing a sponsor pays.
17. As a player, I want sponsors' briefs, news and complications written in their voice, with gentle humour about types of institution, so that the world has character.
18. As a player, I want controversial work never to come from a comic sponsor, nor to be joked about, so that its weight is taken seriously.

### The Sponsors tab

19. As a player, I want a Sponsors tab in the Contracts window, so that I can see how each sponsor regards me.
20. As a player, I want each sponsor's tier, standing and progress to the next level, so that I know who I'm close to winning over.
21. As a player, I want each sponsor's leaning and what it offers at my standing, so that I can choose whom to work for.
22. As a player, I want a sponsor that cooled on me after controversial work marked, so that I can see that cost.
23. As a player, I want to see the public interest each tier needs, so that I know what raising it would open.

### Programmes

24. As a player, I want some sponsors to offer a programme of 2 to 4 linked contracts of different kinds, so that a run of contracts tells a story with a goal.
25. As a player, I want each step offered once the last is met, marked with the programme's name, so that I know it's a step in something bigger.
26. As a player, I want a programme's next step to wait on the board for 4 orbits, not withdrawn as the oldest offer, so that I have time to free a slot.
27. As a player, I want letting a step expire to end the programme with no penalty but the lost bonus, so that walking away is a choice.
28. As a player, I want finishing a programme to pay a bonus and raise my standing, so that seeing it through is worth it.

### Rush offers

29. As a player, I want an occasional rush offer, flagged, short, well paid and withdrawn after one orbit, so that the board sometimes asks for a quick decision.
30. As a player, I want a rush offer to count against my contract limit like any other, so that taking it is a real choice.

### Retainers

31. As a player, I want some Service contracts to be retainers that pay a little every orbit while their holds are met, so that I can earn steady income for keeping something running.
32. As a player, I want a retainer to have a minimum term of 6 orbits, ending early costing 3 orbits' pay, so that signing one is a commitment.
33. As a player, I want ending a retainer after its minimum term to be free, and the card to say from when ("Free to end from orbit 41"), so that I can plan when to free the slot.
34. As a player, I want a sponsor to end a retainer after 2 lapses, charging the fee only within the minimum term, so that neglect has a cost.

### Visitors

35. As a player, I want some Host contracts to bring visitors (researchers, journalists, tourists) instead of a payload, so that hosting people is a different job.
36. As a player, I want visitors to need beds, air, food and water like crew, so that hosting them uses my station.
37. As a player, I want visitors to arrive in their own capsule, which docks as an escape vehicle with its own seats, so that seats aren't the problem but ports and beds are.
38. As a player, I want visitors to do no jobs and tend no racks, so that they're guests, not crew.
39. As a player, I want visitors to pay 2 to 3 times a Service contract of the same length, more for more visitors or longer stays, so that building room for them is worth it.
40. As a player, I want a visitor with a wish (a cupola view, a working lab) to pay 25% more when it's met, so that their wishes are layout requests.
41. As a player, I want an offer that needs something I don't have to show what it would cost and how soon it pays back (for example "a habitat: $28M · pays back in 2 visits"), so that I can see an investment rather than a cost.

### Rewards

42. As a player, I want some contracts to offer supplies, a free launch or a crew member as a reward choice, so that rewards meet my station's needs.
43. As a player, I want some Host contracts to let me keep the payload as a Prototype instead of the money, so that hosting can leave something valuable behind.
44. As a player, I want a Prototype to be a part I can't buy yet, or a better one than I can, delivered to the cargo hold, so that it's worth the trouble.
45. As a player, I want Prototypes offered only by National and Flagship sponsors who trust me, so that they're a mid-game prize, hard but possible early.
46. As a player, I want a Prototype kept only after a clean stay (no hold broken past its grace), with the money paid instead otherwise, so that it rewards a well-run station.
47. As a player, I want payloads that offer a Prototype to be demanding (more power, heat and data), so that the station has to be built for them.
48. As a player, I want one story contract to let me keep a whole module, as the ISS kept BEAM, so that there's a memorable reward to find.

### Controversial contracts

49. As a player, I want controversial contracts from chapter 3, once public interest reaches 40, so that the temptation arrives when I have something to lose.
50. As a player, I want them offered more often the higher my public interest (about 1 offer in 10 at 40, 1 in 4 at 80), so that a well-liked station is tempted most.
51. As a player, I want them to pay 2 to 3 times the usual money, so that they're a real temptation.
52. As a player, I want their public interest cost shown on the card and taken when I accept, covered by the news, so that the choice is the moment that matters.
53. As a player, I want accepting one to lower my standing with every Flagship sponsor by a level, so that prestige science keeps its distance.
54. As a player, I want them never required and always flagged, so that I can refuse them freely.

### Experiments

55. As a player, I want an experiment disturbed by a spacecraft docking or unloading at or next to its lab, so that where the lab sits matters.
56. As a player, I want a spacewalk from a module next to the lab to disturb it, so that the lab's neighbours matter.
57. As a player, I want a crowded lab (its crew room full) to disturb it, so that the lab isn't also the crew lounge.
58. As a player, I want disturbed time to count against quality like time without power, so that one rule explains quality.
59. As a player, I want an experiment card to name the disturbance ("✗ Disturbed: cargo ship unloading next door"), so that I know what to fix.
60. As a player, I want Flagship research to ask for narrower temperature bands (about 2 °C wide) and a 70% pass mark, paying more, so that experiments get harder as I climb.

### The contract limit

61. As a player, I want the contract limit to be one, plus one for every 2 crew aboard, so that growing the crew lets me take on more.
62. As a player, I want Mission control to add 2 to the limit, so that the unlock still matters.
63. As a player, I want everything (rush offers, programme steps, retainers, visitors) to count against the limit, so that the limit is what makes choices.
64. As a player, I want contracts already running over a new, lower limit to carry on, so that an older save isn't broken.

### The board and offer cards

65. As a player, I want a new offer to prefer a kind the board isn't showing, so that a board of 4 seldom holds one kind only.
66. As a player, I want an offer card's face to show only its title, sponsor (tier and standing), what it pays, its flags (rush, controversial, retainer, programme) and one Needs verdict ("✓ Ready", or "✗ 2 to sort" naming the first), so that a quick choice stays quick.
67. As a player, I want an offer's detail (every Need ticked or crossed, payback, length, fee or interest at risk, reward choices and leaning) one step away, so that I can dig in when I want.
68. As a player on a desktop, I want hovering a card to show its detail beside it, and a click to pin it, so that detail is quick to reach.
69. As a player on a touchscreen, I want a tap to open a card's detail, with Accept inside it, so that nothing is hover-only and accepting is deliberate.
70. As a player, I want running contract cards to stay as they are (lights and bars on the face), so that what I'm watching is visible.

## Implementation Decisions

- **The simulation core stays the seam for game rules** ([ADR 0001](../adr/0001-typescript-sim-core-separate-from-rendering.md)). Each rule below is in the core, read through campaign and contract readers. Randomness stays seeded ([ADR 0002](../adr/0002-deterministic-fixed-tick.md)).
- **Prefactor first:** the contracts module is split into board, running contracts, experiments, and complications and standing ([issue #140](https://github.com/rhysiboy-jpg/station/issues/140)). Most of what follows lands in one of those.
- **A contract's kind:**
  - A contract gains a kind of work (service, build, host or experiment), alongside its existing commercial or research payment.
  - Hand-written contracts and templates declare it.
  - It is saved; older saves infer it (an experiment makes it Experiment, otherwise Service).
- **Build contracts:** goals that are met the moment they hold, ending the contract met. They use the hold kinds table's readings (equipment fitted, crew, docking ports and the like). The deadline only decides failure.
- **Host contracts and visiting payloads:**
  - **Arrival:** a payload is a spacecraft-like module type, launched by the sponsor at the first window after acceptance, free. It arrives through the existing arrivals and dock queue, docking at a port the player picks.
  - **Judging:** new hold kinds about the payload (it's powered; it's below a temperature; its data is sent, needing an antenna link) join the hold kinds table, with their Needs, values and labels.
  - **Missing port:** a payload that can't dock lets time run, like any other wait.
  - **Leaving:** at the end it undocks and leaves, freeing the port.
- **Visitors:**
  - **Arrival:** visitors arrive on a sponsor-paid crew launch whose capsule docks as an escape vehicle.
  - **Counting:** they count as people aboard for beds, air, food and water, but not as crew for jobs, racks or the contract limit.
  - **Leaving:** they leave in their capsule at the end.
  - **Wishes:** a wish is a hold (a cupola fitted, a lab online) worth a 25% bonus.
  - **Pay:** sized so housing them pays back within a couple of visits.
- **Sponsor tiers and leanings:**
  - **The cast:** each sponsor in a campaign's cast is drawn with a tier (Local, National, Flagship) and a leaning (kinds preferred; speed, quality or reliability), from the seed.
  - **Who offers:** the board draws only from tiers that public interest has opened (`SPONSOR_TIERS` thresholds 40 and 65, in content).
  - **Scaling:** pay and demands scale by tier.
  - **Leaning bonuses:** finished early (speed); quality at least 80% (quality); no lapses (reliability). Each is a small multiplier paid at the end.
  - **Voice:** briefs are worded from per-tier, per-voice word lists, in data.
- **Programmes:**
  - **As data:** a programme is a list of contract templates or story contracts for one sponsor.
  - **Steps:** a met step adds the next to the board, flagged with the programme and its expiry (4 orbits). It's exempt from withdrawal as the oldest.
  - **Ending:** expiry ends the programme. The last step met pays the programme bonus and raises standing.
  - **Saved:** the campaign saves which programmes are under way.
- **Rush offers:** an orbit's new offer is, at a seeded chance of about 1 in 8, a rush offer: short, about 1.5 times the pay, and withdrawn after 1 orbit.
- **Retainers:**
  - **Terms:** a Service contract with a retainer flag has no end date, a per-orbit payment while its holds are met, and a minimum term (6 orbits).
  - **Fees:** ending it within the term costs 3 orbits' pay; after that, it's free.
  - **Lapses:** 2 lapses end it, with the fee charged within the term.
  - **Ledger:** payments enter the money breakdown as contract payouts.
- **Reward choices widen:**
  - **New choices:** supplies (food and water to the cargo hold), a free launch (a credit spent on the next launch's vehicle price), a crew member (arriving on the next crew launch at no seat price), and keep the payload.
  - **Keep the payload:** offered only by National and Flagship sponsors at trusted or better, on demanding payloads. It's kept only after a clean stay (no hold broken past its grace), otherwise the money is paid.
  - **Prototypes:** they are equipment types marked prototype, not orderable, and delivered to the cargo hold.
  - **The BEAM story contract** keeps its module, which then needs re-berthing to a module port (as a job for the robotic arm).
- **Controversial contracts:**
  - **Flag and sponsors:** templates flagged controversial, offered from chapter 3 by their own National sponsors (defence, surveillance).
  - **Frequency:** they appear at a share that rises with public interest: none below 40, about 0.1 at 40, rising to 0.25 at 80.
  - **Pay:** 2 to 3 times the money.
  - **Costs on accepting:** the public interest cost, with news, and every Flagship sponsor's standing down a level.
- **Disturbance:**
  - **Reader:** a reader says whether a lab module is disturbed this tick, and why:
    - a docking, undocking or unloading spacecraft at a port on it or on an attached module;
    - a spacewalk job from an attached module;
    - its crew at its crew room.
  - **Quality:** a disturbed tick is a bad tick.
  - **Experiment progress** carries the reason.
- **Tier-set experiment difficulty:** Flagship research has a 2 °C band and a 0.7 pass mark; the others stay at 4 °C and 0.6. The pass mark becomes the contract's, not a constant.
- **The contract limit:**
  - **Formula:** `1 + floor(crew / 2)`, plus 2 with Mission control.
  - **Description:** Mission control's description changes to match.
  - **Older saves:** they carry on with what's running.
- **The board:**
  - **Mixing kinds:** when adding an offer, the board weights kinds it isn't showing above those it is.
  - **The rest stays:** BOARD sizes, the teaser and resting are unchanged.
  - **Content rule C2** gains the kinds, tiers, rush offers, programmes and the controversial share, in the doc first.
- **UI modules worked out without a browser:**
  - **Offer cards:**
    - Contract cards gain a face and a detail. The face holds the title, sponsor, tier and standing, pay, flags, and a Needs verdict naming the first unmet need.
    - The detail holds the full Needs, payback, terms, reward choices and leaning.
    - **Payback:** for a need that a known purchase would meet (a bed by a habitat, a port by a docking node), it shows the purchase's price and how many such contracts pay it back.
  - **Sponsors tab:** a pure module lists sponsors met, with tier, standing, progress to the next level, leaning, what they offer at this standing, and any cooling.
  - **Interaction:** hover shows the detail panel on desktop, a click pins it, and a tap opens it on touch, with Accept inside.

## Testing Decisions

- **Good tests check behaviour through the core's public interface:** commands in, readers out. UI modules are tested as plain functions, and only the interaction is tested in a browser.
- **Core tests** (vitest):
  - **Kinds:** a Build contract met early pays at once and keeps what was built, and fails only at its deadline.
  - **Host contracts:**
    - a payload is free, arrives, docks at the port picked, is judged by its holds and leaves;
    - a payload with no port lets time run.
  - **Visitors:** visitors count for beds, air and food but not jobs or the limit; they leave in their capsule; a wish pays a bonus.
  - **Tiers:**
    - no National offer below 40, no Flagship offer below 65;
    - pay scales by tier;
    - leaning bonuses pay when met.
  - **Programmes:** a met step brings the next; the next waits 4 orbits and isn't withdrawn as oldest; expiry ends it; finishing pays the bonus and raises standing.
  - **Rush offers:** about 1 in 8 orbits, withdrawn after 1 orbit, counted against the limit.
  - **Retainers:** paid per orbit; ending early costs the fee, later is free; 2 lapses end it.
  - **Rewards:**
    - supplies arrive in the hold, a launch credit is spent, and a crew member joins the next crew launch;
    - a Prototype is kept only after a clean stay, and only from trusted National or Flagship sponsors.
  - **Controversial contracts:** none before chapter 3 or below 40; the share rises with interest; accepting takes the interest and lowers Flagship standing.
  - **Disturbance:** each cause disturbs a lab and counts as a bad tick, with its reason; a lab away from them isn't disturbed.
  - **Flagship experiments** have the narrower band and higher pass mark.
  - **The limit:** 1 + crew/2, +2 with Mission control; an older save over it carries on.
  - **The board** prefers missing kinds.
  - **Saves:** a campaign saved mid-programme, mid-retainer and mid-visit loads and carries on; an older save loads, with kinds inferred.
- **The variety test**, on the campaign autopilot, over 100 orbits:
  - at least 3 kinds of contract offered in every 10 orbits;
  - no template repeating within its rest;
  - at least 12 distinct sponsors.
- **The campaign winnable test** still finishes chapters 1 and 2. Expect its orbit count to move. Retune toward the same target pace rather than the same number.
- **UI module tests** (vitest, no browser):
  - **Offer card face:** each flag, and the Needs verdict ("✓ Ready"; "✗ 2 to sort" naming the first).
  - **Offer card detail:** full Needs, payback for a visitor needing beds, retainer terms ("Free to end from orbit N"), reward choices including keeping the payload, and the leaning.
  - **The Sponsors tab:** tier, standing, progress, leaning, cooling.
- **Browser tests** (Playwright):
  - hovering an offer shows its detail, and a click pins it;
  - on a touch viewport, a tap opens it and Accept inside works;
  - the Sponsors tab lists a sponsor with its standing;
  - a disturbed experiment names its cause.
- **Prior art:**
  - contract cards (`contractCards.test.ts`), Needs (`needs.test.ts`), the contract limit (`contractLimit.test.ts`), complications and standing (`complications.test.ts`, `standing.test.ts`), the generator (`generator.test.ts`);
  - the campaign winnable autopilot;
  - the e2e scenarios in `e2e/scenarios.ts`.

## Out of Scope

- **Chapter 3's damage** (hatches, leaks, debris, fires, wear, spare parts, shielding), the Control centre and crew roles: chapter 3's own design session, which picks up after this.
- **Partners and rival stations,** which reuse standing later.
- **Long-stay crew effects** (which would bring crew rotation back).
- **Real institutions or companies, or parodies thin enough to name one.**
- **Re-balancing money beyond the new parts:** retune pace only to keep the campaign winnable test on target.
- **Easy and Hard** (after chapter 3).

## Further Notes

- **Sources:** the "Contracts, take two" design session (2026-12-03), questions Q1 to Q36, recorded in the design doc.
- **Glossary terms added in the session:** Service, Build, Host and Experiment contract; Sponsor tier; Visiting payload; Visitor; Prototype; Disturbance; Programme; Rush offer; Retainer; Leaning. Contract limit, Mission control, Reward choice, Experiment and Controversial contract were updated.
- **Real precedents:**
  - BEAM, a NASA-hosted inflatable module kept on as storage;
  - the ISS's commercial payload racks and cubesat deployers;
  - paying visitors to the ISS.
- **Tone:** like Kerbal Space Program's warmth with a serious undertone. Satire of types (the billionaire's rocket company, the energy-drink brand, the agency that wants everything in triplicate, the university on one grant), never of named organisations, and never on controversial work.
- **Decisions made here, for review at the next playtest:**
  - **Thresholds:** 40 and 65.
  - **Retainers:** a 6-orbit term with a 3-orbit fee.
  - **Rush offers:** 1 in 8.
  - **Controversial share:** 0.1 to 0.25.
  - **Visitors:** 2 to 3 times the pay.
  - **Flagship experiments:** a 2 °C band and a 70% pass mark.
