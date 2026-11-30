# Spec: first campaign build

_Status: built (tickets #28 to #40, sub-issues of [#26](https://github.com/rhysiboy-jpg/station/issues/26)). Next: playtest ([checklist](../playtest.md#7-campaign-is-the-economy-loop-fun-45-to-60-minutes)). Chapters 1 and 2 in low Earth orbit, on Standard. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md); the design is in [design.md](../design.md#campaign), with the economy in [ADR 0007](../adr/0007-campaign-economy-money-and-public-interest.md), crew time in [ADR 0008](../adr/0008-crew-time-is-a-job-queue.md) and difficulty in [ADR 0006](../adr/0006-difficulty-decides-what-offline-modules-cut.md)._

## Problem Statement

The sandbox proved the layout puzzle is fun, but it has no stakes. Building is free and instant, resources never run out, and Standard feels easy. A **Challenge** gives a goal, but nothing carries from one session to the next, and there's no reason to build one thing rather than another beyond the puzzle itself. I want to grow one station over hours, with every part paid for, flown up and installed by my crew, and with my choices of layout feeding back into money, science and reputation. Before designing five chapters in three orbits, I need to know whether that economy loop is fun.

## Solution

A **Campaign** mode alongside the **Sandbox**, covering the first two **Chapters** in low Earth orbit on Standard. I start with a small working station, 2 crew and some **Money**, and a briefing from mission control. I take **Contracts** from a board, buy parts and **Supplies**, order **Launches** for the next **Launch window**, and wait for them to arrive. Then my crew **Dock** modules, **Hook** them **up**, **Install** equipment and go on **Spacewalks**, all from a **Job** queue that competes with tending lab racks. **Funding** arrives every orbit, set by **Public interest**, and **Operating cost** goes out. **Experiments** earn more when the lab is well powered, cooled and tended, so layout becomes income. **News** explains every change in public interest. Chapter 1 ends when the station is supplied, extended and has finished a first commercial contract. Chapter 2 ends when a lab is running quality science and the crew has grown to 4. The simulation is the sandbox's, with campaign systems switched on.

## User Stories

### Starting a campaign

1. As a player, I want to choose between **Sandbox** and **Campaign** from the start screen, so that free building stays available alongside the campaign.
2. As a player, I want a new campaign to start from a small working station (core node, habitat, life support module with an oxygen generator / CO2 scrubber and water recycler, truss with 2 solar panels, a battery and a radiator, and a docked **Escape vehicle**), so that I start by running a station rather than building from nothing.
3. As a player, I want to start with 2 crew, some **Money**, first **Supplies** of food and water, and a first contract on offer, so that I have something to do straight away.
4. As a player, I want the starting station to hold its 2 crew safely through eclipse with no action from me, so that the first minutes are about learning the new systems, not fire-fighting.
5. As a player, I want a **Briefing** from mission control when a chapter opens, saying its goal, why it matters and its **Milestones**, so that I know what I'm working towards.
6. As a player, I want to reopen the current chapter's briefing and see its milestones ticked off as I meet them, so that I can check progress at any time.
7. As a player, I want the first steps of each chapter guided like the first-play tour, and switchable off with the existing hints setting, so that new systems are introduced without a manual.

### Money, funding and costs

8. As a player, I want to see my **Money**, the **Funding** I get each orbit and the **Operating cost** I pay each orbit, so that I can plan spending.
9. As a player, I want funding paid every orbit as a base plus an amount per point of **Public interest**, so that public interest is worth building.
10. As a player, I want operating cost set by my crew and modules, so that growing the station has an ongoing price.
11. As a player, I want every part, supply and launch to have a price shown before I commit, so that I never spend by surprise.
12. As a player, I want purchases blocked while I'm in debt, without the game ending, so that a bad run is recoverable.
13. As a player, I want a short ledger of the last few orbits' income and spending, so that I can see where money goes.

### Public interest and news

14. As a player, I want to see **Public interest** from 0 to 100, starting near 30, so that I know how the public sees the station.
15. As a player, I want public interest to rise with passed research (more for higher quality), finished milestones and finished chapters, so that good work is rewarded.
16. As a player, I want public interest to fade slowly on its own, so that I need fresh results rather than coasting.
17. As a player, I want public interest to drop sharply when a module goes **Offline**, crew are evacuated, or a research contract fails, so that failures matter beyond the station.
18. As a player, I want a **News** feed that reacts to what happens and explains every change in public interest with its amount, so that I'm never left wondering why it moved.

### Contracts

19. As a player, I want a contract board of 3 to 5 offers, each saying who is asking, why, what's needed, the deadline and the reward, so that I can choose work that suits my station.
20. As a player, I want the board to refresh every few orbits and at each chapter, with some offers tied to the chapter, so that there's always something relevant.
21. As a player, I want to accept several contracts at once and see each one's progress and time left, so that I can juggle work.
22. As a player, I want **Commercial contracts** to pay money on delivery, so that I can fund the station.
23. As a player, I want **Research contracts** to pay little but earn public interest, so that I choose between cash now and steadier funding later.
24. As a player, I want missing a deadline to cost a fee (commercial) or public interest (research), and to be told why, so that accepting has a cost.
25. As a player, I want to abandon an accepted contract on the same terms as missing it, so that I can cut my losses.
26. As a player, I want contract requirements that use what the station already does (keep crew aboard, keep racks running, downlink data, keep modules cool, run an experiment), so that contracts are about the station I've built.
27. As a player, I want each contract to name a fictional sponsor, so that the world feels populated.

### Science and experiments

28. As a player, I want a research contract's **Experiment** to need a number of rack-hours in a lab I choose, so that labs have a concrete job.
29. As a player, I want to see each experiment's conditions (power never shed, lab temperature in a band, the rack tended by crew), so that I know what the lab needs.
30. As a player, I want an experiment's quality to be the share of its run time in which every condition held, shown live, so that I can see layout problems costing me.
31. As a player, I want an experiment to pass at 60% quality or better, so that a poor run fails rather than half-succeeding.
32. As a player, I want a passed experiment to be delivered only when its data reaches Earth, so that **Downlink** still matters.
33. As a player, I want the reward (money and public interest) to scale with quality, so that a quiet, cool, well-powered lab earns more than a big one.
34. As a player, I want to pause or move an experiment to another rack without losing its progress, so that a layout change doesn't waste the run.

### Buying and launching

35. As a player, I want to see the coming **Launch windows**, about every 5 orbits, so that I can plan orders around them.
36. As a player, I want to choose a launch vehicle by mass limit and price, so that bigger orders cost more.
37. As a player, I want to fill a launch's manifest with modules, equipment and supplies, seeing the mass used against the limit, so that I make choices about what goes up first.
38. As a player, I want a launch to arrive about 2 orbits after its window, so that ordering means planning ahead.
39. As a player, I want to change or cancel an order until its window opens, so that a change of plan doesn't waste money.
40. As a player, I want a module to need a vehicle that can carry it, so that big parts are a bigger commitment.
41. As a player, I want a launch to be able to carry new crew, whose spacecraft stays docked as an **Escape vehicle** on a port I pick, so that growing the crew means planning a port for their ride home.
42. As a player, I want to be stopped from bringing up more crew than escape seats or beds allow, so that the station is always evacuable.

### Cargo, docking and installing

43. As a player, I want arriving equipment and supplies to go into the **Cargo hold**, and to see what's in it, so that I know what I have to work with.
44. As a player, I want to pick a free port for an arriving module and see a preview of where it will sit, so that layout stays my decision.
45. As a player, I want a module to **Dock** itself over about a quarter orbit, so that arrival takes time but no crew.
46. As a player, I want modules with equipment slots (habitat, lab, life support module) to need a **Hook-up** spacewalk after docking, during which air passes through the hatch but nothing else, so that a new module isn't instantly useful.
47. As a player, I want to fit internal equipment from the cargo hold as an **Install** job needing crew time inside, so that equipment costs crew time to fit.
48. As a player, I want external equipment to need a **Spacewalk** from an **Airlock**, taking longer the further the hardpoint is from it, so that where I put external parts and airlocks matters.
49. As a player, I want the core node to act as a basic airlock, so that spacewalks are possible from the start.
50. As a player, I want to see the time a spacewalk will take before I queue it, so that I can choose a closer hardpoint.
51. As a player, I want removing a piece of equipment to be a job too, returning it to the cargo hold, so that rearranging costs time but not money.
52. As a player, I want to put a module in a dock queue if no suitable port is free, so that an arrival never blocks me.

### Jobs and crew time

53. As a player, I want every install, hook-up and spacewalk to wait in a visible **Job** queue, so that I can see what my crew will do next.
54. As a player, I want crew to take jobs in turn automatically, so that I don't micromanage people.
55. As a player, I want to reorder or cancel queued jobs, so that urgent work comes first.
56. As a player, I want crew on a job not to tend lab racks meanwhile, so that building costs science time.
57. As a player, I want a job to pause if its module goes **Offline** or its crew are evacuated, and resume after, so that failures don't lose work.
58. As a player, I want each crew member's current job or tending shown in the module inspector, so that I can see where time goes.

### Supplies

59. As a player, I want crew to eat about 1.8 kg of **Food** per person per day from the cargo hold, so that resupply is a real need.
60. As a player, I want food and water to warn when low and fail like water does today, so that running out is a slow, visible crisis.
61. As a player, I want water I buy to fill the station's tanks from the cargo hold as space allows, so that water stays one resource.
62. As a player, I want to see how many orbits of food and water I have left at current use, so that I order supplies in time.

### Unlocks

63. As a player, I want some parts to be available from the start (habitat, corridor, truss, life support module and the equipment I already know), so that I can grow straight away.
64. As a player, I want chapter 2 to make the lab available, so that science arrives with the chapter about it.
65. As a player, I want **Unlocks** made available by chapters and contracts, then developed for money over some orbits, so that new parts are earned and paid for.
66. As a player, I want to develop the **Airlock** module, so that I can put spacewalks closer to my external equipment.
67. As a player, I want to develop the robotic arm, which fits external equipment without spacewalks, slowly, so that I can trade speed for crew time.

### Chapters and milestones

68. As a player, I want chapter 1 (Seed) to ask me to keep the 2 starting crew safe for a few orbits, order a first launch and install what arrives, and finish a first commercial contract, so that I learn the loop in order.
69. As a player, I want chapter 2 (Science station) to ask me to dock a lab and hook it up, pass two experiments at 60% or better, and grow to 4 crew with a second escape vehicle, so that I learn science and growth.
70. As a player, I want finishing a chapter to raise public interest and bring the next briefing, so that progress feels marked.
71. As a player, I want to carry on playing after chapter 2, with contracts still offered, so that the build has no hard stop.

### Failure and saves

72. As a player, I want the station's existing **Warnings**, offline and evacuation rules to apply in the campaign, so that the layout puzzle is the same game.
73. As a player, I want **Abandonment** to mean the crew leave in their escape vehicles and the campaign ends, so that the stakes are real.
74. As a player, I want to load an earlier campaign save after abandonment, so that a loss on Standard isn't the end of hours of play.
75. As a player, I want the campaign to autosave, and to keep a save from the start of each chapter, so that I always have somewhere to go back to.
76. As a player, I want to export and import a campaign like a sandbox station, so that I can share or back up a run.
77. As a player, I want older sandbox saves to keep loading, so that nothing I've built is lost.

### Readability

78. As a player, I want the campaign's panels (money, contracts, launches, cargo, jobs, news) to sit beside the station without covering it, so that the layout stays the focus.
79. As a player, I want docking, hook-up, installs and spacewalks shown on the station itself (a docking module, a crew member outside), so that I can see work happening.
80. As a player, I want 3x and 10x to remain the normal way to wait for launches and jobs, so that waiting is short.

## Implementation Decisions

- **Still one seam: the simulation core** ([ADR 0001](../adr/0001-typescript-sim-core-separate-from-rendering.md)). Campaign systems are simulation features that the sandbox leaves switched off. The public interface grows rather than splitting:
  - create a new campaign (a seed, the starting station, money, supplies, the first board and briefing), alongside creating a sandbox station;
  - apply **commands**, with new ones: accept, abandon a contract; order, change, cancel a launch (vehicle, window, manifest); choose a port for an arriving module; queue an install, removal or spacewalk; reorder, cancel a job; develop an unlock; assign an experiment to a rack;
  - advance by N **Ticks**, as now;
  - a new campaign reader beside the existing ones: money, funding, operating cost and ledger; public interest; the board and accepted contracts with progress; experiments with live quality; launches ordered and in flight; the cargo hold; arrivals waiting for a port; the job queue and what each crew member is doing; unlocks; chapter and milestones; news; supply orbits left.
- **The station carries campaign state, or none.** A station gains a campaign part that is absent in the sandbox. Every system checks whether it's present (building is instant in the sandbox, ordered and installed in the campaign). Challenges stay sandbox only.
- **Building in the campaign is ordering, not placing.** The sandbox's place and fit commands are refused in the campaign. Modules come from arrivals docked at a chosen port. Equipment comes from the cargo hold through jobs. Undo is off in the campaign, because money and time are spent. Removing whole modules isn't in this build.
- **Determinism** ([ADR 0002](../adr/0002-deterministic-fixed-tick.md)): the board's offers are drawn by a seeded generator whose state is saved, so the same seed and commands give the same campaign.
- **Contract requirements reuse the challenge conditions.** A contract is data: sponsor, text, kind (commercial, research), requirement, deadline in orbits, reward (money, public interest), and penalty. Requirements are the existing **Hold** and **Goal** kinds (crew, racks, cooler than, downlinked), plus "pass an experiment". Contract progress uses the same grace for holds as challenges.
- **Experiments** are data too: rack-hours, conditions (no shedding, a temperature band, tending), data size, pass mark (60%). Quality counts ticks where every condition held over ticks run. A passed experiment's data goes in front of ordinary data for downlink, and the contract completes when it's all sent.
- **Jobs** follow [ADR 0008](../adr/0008-crew-time-is-a-job-queue.md): a single ordered queue. Each crew member takes the next job they can do: inside work in a pressurised module they can reach, a spacewalk from an airlock, by two crew as on the ISS. Durations are data. A spacewalk's length grows with the grid distance from the airlock to the hardpoint, starting at about a third of an orbit. Crew on a job don't count for tending.
- **Docking** takes about a quarter orbit and claims the chosen port while it runs. Hook-up is a spacewalk job. Until it's done, the module joins only the air network.
- **Escape vehicles** occupy a port like a module end. They have seats (about 3 each) and count towards a crew cap: the lower of beds and seats.
- **Launches**: vehicle types are data (mass limit, price, seats, whether it can carry a module). Windows come every few orbits in LEO, about 5, with transit about 2 orbits. Modules, equipment and supplies gain mass and price fields in the content tables, and content rules extend to cover them.
- **Food** is a new supply held in the cargo hold, not a networked **Resource**. It is consumed per crew per day, and has yellow and red levels and an abandonment reason like water. Water bought fills tanks from the cargo hold.
- **Economy** follows [ADR 0007](../adr/0007-campaign-economy-money-and-public-interest.md): funding each orbit is base plus per point of public interest. Operating cost is per crew plus per module. Public interest fades a little each orbit and moves on events through a table of reasons in data. Debt blocks purchases and developing.
- **Story is data**: briefings, chapter milestones, news templates and contract text live in content tables, so writing is editing data.
- **Unlocks** are data: what makes each one available (a chapter or contract), its development price and time. This build has the lab (made available by chapter 2, no development), the airlock module, and the robotic arm (a new kind of job: external fitting without a spacewalk, slower, needing no crew).
- **Saves**: the save version goes up. Sandbox saves from older versions load with no campaign state. Campaign autosaves keep a save from each chapter start. Hard's single save is out of this build.
- **Difficulty**: Standard only. Values sit in the difficulty table so Easy and Hard can be added as data later.
- **Ready for damage** (designed for chapter 3, see [design.md](../design.md#damage)), so it can be added without reworking this build:
  - the air **Network** is built from **Connections** that can each be cut, so **Hatches** only add an open or closed state to each one;
  - the campaign's seeded generator is the one **Leaks**, **Fires** and **Bursts** will draw from, so the generator's state is saved from the start;
  - **Jobs** are data (what they need, where crew must be, how long, what they use from the cargo hold), so finding and patching a leak, fighting a fire, and repairing a burnt-out module are new job types, not a new system;
  - **Offline** keeps one place for its reason, so "burnt out until repaired" is a new reason, not a new state machine;
  - the station's front edge (the direction of travel) is part of the campaign's orbit data from the start, though nothing uses it until **Debris strikes**.
- **UI**: a start screen (Sandbox or Campaign), and campaign panels for money and public interest, the board, launches with a manifest builder, the cargo hold, the job queue, the briefing and milestones, and news. Port picking for arrivals reuses the placement preview. Guided first steps reuse the tour and hints.

## Testing Decisions

- Good tests drive the simulation core's public interface (commands in, ticks, campaign state out), never its internals. Example: "a lab rack whose module is above the experiment's temperature band for half its run gives 50% quality and fails the contract".
- Tested in the core, test-first: starting campaign contents and its safety through eclipse; funding, operating cost and debt blocking purchases; public interest rising, fading and dropping with each reason in news; the board refreshing deterministically from a seed; contracts accepted, met, missed and abandoned; experiment quality for each condition, the pass mark, and delivery on downlink; launches ordered, changed, cancelled, flying in windows and arriving after transit, with mass and seat limits; docking at a chosen port and the air-only state before hook-up; install, removal and spacewalk jobs, their durations by distance, the queue order, and crew on jobs not tending; food use, warnings and abandonment; the crew cap from seats; unlocks made available and developed; chapter milestones and chapter changes; save round-trips of campaign state and loading older sandbox saves; determinism (same seed and commands give identical state).
- Content rules extend to cover contracts, experiments, launch vehicles, unlocks, briefings and news, and mass and price on every part, following the content rules doc and its test.
- A winnable test plays chapters 1 and 2 through on Standard from a fresh campaign, the way each challenge has a winnable test. A second test shows chapter 1 can't be finished without ordering a launch.
- The UI gets a few more browser smoke tests: start a campaign, accept a contract, order a launch, advance until it arrives, and dock it.
- Prior art: challenge tests for holds, goals and grace; life support tests for supplies running down; the save guard test that every station field is saved; the winnable tests; the content rules test; the e2e smoke spec.

## Out of Scope

Chapters 3 to 5. **Wear**, **Debris strikes**, **Spare parts** and **Shielding**. Damage: **Leaks**, **Fires**, **Bursts** and closing **Hatches** (chapter 3). **Controversial contracts** and **Breakthroughs**. The **Greenhouse**, **Harvester** and **Workshop**, and self-sufficiency. Orbits other than LEO, reboosts and fuel. **Partners** and **Standing** (sponsors are names only). Easy, Hard and ironman saves. Crew rotation. Removing or moving whole modules, and the arm moving modules. Experiments with vibration conditions or special lab equipment. Heavy lifters beyond what chapter 2 needs. Sound, mobile layout, multiplayer.

## Further Notes

- The aim of this build is a judgement, as with the sandbox: **is the economy loop fun?** After playtesting, update the design doc and the balance changes list before designing chapter 3.
- Every number here (prices, masses, funding rates, fade, deadlines, durations) is a starting point to tune. Real-world figures come first where they exist (food per person, launch prices per kg), and every bend goes in the balance changes list.
- Operating cost is one setting to turn off if the playtest finds it adds nothing ([ADR 0007](../adr/0007-campaign-economy-money-and-public-interest.md)).
- Damage (**Leaks**, **Fires**, **Hatches**, **Bursts**) was designed after this spec was first written. It stays in chapter 3; this build only keeps the door open for it (see Ready for damage above). No one dies to damage: crew leave through an open hatch, or the station is **Abandoned**.
- Decisions made here that the design session didn't settle, for review: spacewalks take two crew; escape vehicles seat about 3; undo is off in the campaign; whole modules can't be removed in this build; contract requirements reuse challenge conditions.
