# Spec: chapter 3b, "Wear and fire" (chapter 4, "Keep it running")

_Status: specced ([issue #163](https://github.com/rhysiboy-jpg/station/issues/163)). From the chapter 3b design session (2026-12-03): decisions in [design.md](../design.md#chapter-3b-design-session-2026-12-03). Follows [chapter 3a](chapter-3a-seal-it-off.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Once the station is through the **Debris crossing**, chapter 3 is complete and nothing comes next. Equipment never ages: a radiator fitted in chapter 1 works for ever, so there's no reason to look after the station, only to grow it. Fires and **Bursts** are named in the plan but not designed. And nothing tests whether the station could cope on its own: a launch is always two orbits away, so the player never needs to keep anything in hand.

A player who has come through the crossing has a working, shielded station and no reason to look after it.

## Solution

A new chapter 4, "Keep it running", is about looking after the station.

When it opens:
- every piece of **Equipment** has some **Wear**, a seeded 20–50%, from the orbits it has already run;
- the briefing says plainly that launchers fail, and the station must always hold a **Reserve**;
- a **Reserve** row on the HUD shows how many orbits the station could last with no launches at all;
- a first small **Fire** breaks out a few orbits in, from a worn piece of equipment, with guided steps.

Through the fire, the player learns the chapter's core loop:
- **Put it out** with **Extinguishers**, sending crew into the smoke.
- Or **seal it off** behind its **Hatches**: the fire starves, but the module is **Burnt out** until a **Refit**.
- Then **Service** worn equipment before it fails.

From then on, worn equipment fails at a rate set by its wear. External equipment just becomes **Damaged**. Internal equipment that draws power can also catch fire, and batteries can **Burst**.

The player keeps the station running:
- servicing equipment as it wears, spending crew time and **Spare parts** before something fails;
- keeping extinguishers, spares, food and water stocked, watching the Reserve.

Then, without warning, a launch fails. A **Launch stand-down** grounds every launch for about 12 orbits, and the station must get by on its Reserve. Coming through it without being **Abandoned** completes the chapter.

## User Stories

### Wear

1. As a player, I want each piece of **Equipment** to wear as it runs, so that the station needs looking after as well as building.
2. As a player, I want equipment that's switched off or shed to stop wearing, so that what I run is what I pay for.
3. As a player, I want worn equipment to keep working at full output until it fails, so that readings stay easy to trust.
4. As a player, I want nothing to fail below half worn, so that a well-kept station is safe.
5. As a player, I want the chance of failure to climb past half worn, to about 1 in 4 an orbit when fully worn, so that leaving it is a gamble that gets worse.
6. As a player, I want a piece that fails from wear to become **Damaged**, fixed by the Repair I already know, so that there's one way to fix broken equipment.
7. As a player, I want new equipment to arrive with no wear, so that replacing a worn piece is an option.
8. As a player, I want equipment to take about 60 orbits of running to wear out, so that servicing is a steady task, not a constant one.
9. As a player, I want modules not to wear, so that there are fewer numbers to watch.
10. As a player, I want each piece's wear in the inspector, so that I can see how close it is to trouble.
11. As a player, I want a Wear overlay that shades the station by its most worn equipment, so that I can see at a glance where to look.
12. As a player, I want a "Due for service" list in the Jobs window of everything past half worn, so that I can queue services without hunting.
13. As a player, I want the station's existing equipment to start chapter 4 with some wear, so that servicing matters within a few orbits.
14. As a player, I want no wear before chapter 4, or in the sandbox and challenges, so that earlier play and puzzles stay as they were.

### Service

15. As a player, I want to **Service** a piece of equipment, so that I can clear its wear before it fails.
16. As a player, I want a service to take a little crew time and 5 kg of spare parts, so that it's cheaper than a Repair but not free.
17. As a player, I want external equipment serviced on a **Spacewalk**, like its Repair, so that outside work stays outside work.
18. As a player, I want a Repair to clear wear as well, so that fixing a failed piece leaves it as good as new.
19. As a player, I want a service refused with a reason when there are no spares, so that I know to order more.
20. As a player, I want a service's spares taken when it's queued and given back if it's cancelled, as with a patch.
21. As a player, I want a piece I take off to keep its wear in the hold, and bring it back when it's refitted, so that removing and refitting isn't a free service (#230).
22. As a player, I want to service a worn piece in the hold, inside, for the usual spares, so that I can refit it as good as new; installing takes the least worn piece first, and the hold shows each one's wear (#230).

### Fire

21. As a player, I want a **Fire** to start when internal equipment that draws power fails from wear, about one time in three, so that wear is dangerous inside as well as out.
22. As a player, I want external equipment never to catch fire, so that I know where fire can come from: there's no air outside.
23. As a player, I want a fire to belong to its module, so that I can see where it is and deal with it.
24. As a player, I want a fire to start small and grow large in about a quarter orbit while it has oxygen, so that acting quickly pays.
25. As a player, I want a fire to burn oxygen and add heat to its module, so that it hurts the station in ways I already watch.
26. As a player, I want a fire to make **Smoke**, an air reading that spreads like CO2, so that the danger reaches the rest of the open air network.
27. As a player, I want smoke to have yellow and red limits that count towards **Offline**, crew or not, so that smoke empties modules as CO2 does.
28. As a player, I want the life support module's scrubber to clear smoke slowly, so that the air recovers once the fire is out.
29. As a player, I want a large fire to spread to its neighbours through open hatches after a further quarter orbit, so that closing hatches protects the rest of the station.
30. As a player, I want the game to pause when a fire starts, so that I never miss one.
31. As a player, I want a fire alert saying where it is and how big, so that I know what I'm facing.

### Putting it out

32. As a player, I want **Extinguishers** as a supply launched by the unit, so that fire-fighting needs planning.
33. As a player, I want a **Fight fire** job that uses 1 extinguisher on a small fire and 2 on a large one, so that early action is cheaper.
34. As a player, I want fighting a fire to be quick, about a twentieth of an orbit, so that it's a real answer.
35. As a player, I want crew to go into a smoky or burning module to fight its fire, even sealed off, as they do for a leak, so that sealing it doesn't stop me fighting it.
36. As a player, I want Fight fire refused with a reason without extinguishers, so that I know to seal it off or order more.
37. As a player, I want sealing a burning module off to starve its fire within about a quarter orbit, so that I have an answer even with no extinguishers.
38. As a player, I want a starved fire to leave its module **Burnt out**, offline with the equipment inside damaged, so that sealing it off has a cost.
39. As a player, I want a **Refit**, a long job using 40 kg of spares, to bring a burnt-out module back and repair what's inside, so that a burnt-out module isn't lost.
40. As a player, I want chapter 4 to start with 4 extinguishers in the hold, so that I can fight the first fires.
41. As a player, I want extinguishers to cost $0.5M and weigh 10 kg each on a launch, so that they compete for room like spares.

### Bursts

42. As a player, I want a battery to **Burst** now and then, more often when worn or hot, so that batteries need looking after too.
43. As a player, I want a burst to leave the battery damaged and start a fire in its module, so that it's a real emergency.

### When something goes wrong

44. As a player, I want the game to drop to 1× when equipment fails, a battery bursts, a leak opens or debris damages something, so that I can act quickly.
45. As a player, I want that only ever to slow the game, never to unpause or speed it up, so that it never takes control away from me.
46. As a player, I want fires to pause the game whether or not 1× would do, so that the worst emergency always stops me.

### Pacing

47. As a player, I want failures and bursts rolled from wear on a seeded generator of their own, so that a campaign stays deterministic and careful servicing really prevents them.
48. As a player, I want failures not to shift when I take a contract or the debris changes, so that each system is fair on its own.
49. As a player, I want a first small fire 3 orbits into chapter 4, in a crewed module I can reach, from a worn piece that isn't the battery, so that I learn to fight fire with guidance.
50. As a player, I want the guide's steps to be "Put it out", then "Service something", so that I learn both halves of the loop.
51. As a player, I want paced failures to wait until the first fire is out, so that I'm not swamped while learning.

### The Reserve

52. As a player, I want a Reserve row on the HUD from chapter 4, so that I can see how many orbits the station could last with no launches.
53. As a player, I want it to be the shortest of food, water, spares and extinguishers, so that it shows what would run out first.
54. As a player, I want the spares and extinguisher figures to allow for the wear I can expect, so that it's honest about a worn station.
55. As a player, I want it to turn yellow under 12 orbits and red under 6, so that I know when to restock.

### The Launch stand-down

56. As a player, I want a launch to fail without warning between about 20 and 35 orbits into chapter 4, so that the stand-down feels real, as stand-downs are.
57. As a player, I want it to be my cargo launch if I have one booked, losing its cargo but returning half its price from insurance, so that it hurts but isn't ruin.
58. As a player, I want every launch grounded at once for a seeded 10 to 14 orbits, so that the station must cope alone.
59. As a player, I want mission control to estimate "about 12 orbits" and the countdown to show the real remainder as it goes, so that I can plan.
60. As a player, I want launches booked inside the stand-down cancelled with a full refund, so that I don't pay for what can't fly.
61. As a player, I want anything already in flight to still arrive, so that what's on its way isn't lost.
62. As a player, I want the briefing to tell me launchers fail and a reserve must always be kept, so that the stand-down is fair.
63. As a player, I want the news to cover the failure, the grounding and the return to flight, so that it feels like an event.

### The chapter

64. As a player, I want chapter 4, "Keep it running", to open with a briefing after chapter 3, so that I know what it's about.
65. As a player, I want four milestones: service a first piece of equipment, put out a first fire with extinguishers, hold public interest at 70, and come through the stand-down without being Abandoned, so that I know what to aim for.
66. As a player with a save already past chapter 3, I want it to get chapter 4's opening (wear, extinguishers, the first fire) when it loads, so that I can play the new chapter.
67. As a player, I want the campaign shown winnable through chapter 4, so that I know it can be done.

### Saves

68. As a player, I want wear, fires, smoke, burnt-out modules, extinguishers, the failure generator and the stand-down all saved, so that a loaded game carries on identically.
69. As a player with an older save, I want it to load with no wear, no fires, no smoke and no extinguishers, so that it still works.

## Implementation Decisions

- **Chapter 4 is new data**, "Keep it running": its briefing, four milestones, guided first steps and opening. The design doc's chapter table moves Breakthroughs to 5 and Self-sufficient to 6.
- **New milestone kinds:** first service done; first fire put out with extinguishers; public interest at or above a threshold (held, so met when reached, as milestones stay met); through the stand-down.
- **Content (data only, never code):**
  - a **wear** block: orbits to wear out (60), the threshold below which nothing fails (0.5), the failure chance per orbit at full wear (0.25), the chance a failing internal powered piece starts a fire (1/3), and the starting wear range (0.2–0.5);
  - **service spares** (5 kg) and **refit spares** (40 kg);
  - **extinguishers** as a supply by the unit: $0.5M and 10 kg each, 4 at the chapter's opening, used 1 or 2 by fire size;
  - a **fire** block: small to large time (¼ orbit), spread time (a further ¼ orbit), oxygen burned and heat and smoke made by size, starve time when sealed (¼ orbit);
  - **smoke** limits beside CO2 in the air limits, and its scrub rate;
  - **burst** chances for batteries, rising with wear and with module temperature;
  - a **stand-down** block: the failure window (20–35 orbits in), its length (10–14 orbits), the insurance share (0.5);
  - the **Reserve** limits (yellow 12, red 6 orbits).
- **Content rules change before code:** a new supply rule for **Extinguishers** beside R6, and a rule for **Wear** and failures (paced from data, internal powered equipment can burn, external can't), with tests in the content test.
- **Station state gains:** wear per piece of equipment (by module and mount), fires per module (size and age), smoke per module, and burnt-out modules. Damaged equipment reuses 3a's damaged list.
- **Campaign state gains:** extinguishers in the cargo hold, the failure generator's state (with the first fire's due time and whether it's out), and the stand-down state (when the failure comes, when it ends, whether it's over).
- **A tick stage for wear and failures** after jobs: running equipment gains wear; past the threshold, failures are rolled from the failure generator; failures make Damaged equipment, fires or bursts; the first fire comes when due.
- **A tick stage for fire:** fires grow, burn oxygen, add heat and make smoke; large fires spread through open hatches; a fire with no oxygen left starves, leaving its module burnt out. Only a pressurised neighbour feeds a fire air: a truss joint has no hatch but carries none, so a module joined to the rest only through truss and closed hatches is sealed (#214). A large fire that has spread waits its spread time again before spreading on, and a burnt-out module never burns again. Smoke spreads and is scrubbed with the air network, as CO2 is, and counts towards Offline through the failure state machine.
- **Jobs:** **Service** (inside, or a spacewalk for external equipment), **Fight fire** (quick, inside, uses extinguishers) and **Refit** (long, inside, uses spares). Fight fire reaches a sealed-off module through its own hatches, as leak work does. Spares and extinguishers are taken when queued and given back if cancelled.
- **Commands:** queue a service, queue a fight-fire, queue a refit. Each refuses with a reason (nothing to service, no fire, not burnt out, no spares, no extinguishers).
- **Launches:** during the stand-down, ordering a launch is refused with a reason; at its start, booked launches inside it are cancelled and refunded, and the failing launch, if it's the player's, is lost with the insurance share paid back. Arrivals already in flight are untouched.
- **Readers:** wear per piece and per module, the "Due for service" list, fires and smoke per module, the Reserve (orbits, and which supply limits it), and the stand-down's status (estimate and remainder).
- **Speed control:** the game shell watches the station's news or a new "events" reader for failures, bursts, leaks and debris damage and drops the speed to 1× if it's faster; a new fire pauses it, like the shelter prompt.
- **UI:**
  - inspector: wear per piece with a Service button, the module's fire with a Fight fire button, Refit on a burnt-out module, and smoke beside the air readings;
  - a Wear overlay shading modules by their most worn equipment;
  - the Jobs window's "Due for service" list, each with a Service button;
  - a fire alert in the alerts list, and a fire drawn on its module;
  - the Reserve HUD row and the stand-down's countdown;
  - extinguishers in the launch planner and the cargo hold.
- **Saves** read each new piece of state with the shape readers, older saves defaulting to none. A save past chapter 3 without chapter 4's opening gets it when it loads, as 3a's opening did.

## Testing Decisions

- **Good tests check behaviour through the core's public interface:** commands in, readers out. UI modules are tested as plain functions, and only the interaction is tested in a browser.
- **Core tests** (vitest):
  - **Wear:**
    - running equipment wears in about 60 orbits; switched-off or shed equipment doesn't;
    - nothing fails below half worn; failures past it come at about the configured rate over many seeds;
    - a failure makes the piece Damaged; a Repair or Service clears wear;
    - no wear before chapter 4, in the sandbox or in challenges;
    - the same seed gives the same failures.
  - **Service:** takes its spares when queued, gives them back if cancelled, refuses without them, and is a spacewalk for external equipment.
  - **Fire:**
    - starts from failing internal powered equipment at about one in three, never external;
    - grows from small to large in about a quarter orbit; burns oxygen, adds heat and makes smoke;
    - smoke spreads across the open air network, is scrubbed slowly, and red smoke takes modules offline;
    - a large fire spreads through open hatches, not closed ones;
    - sealed off, it starves within about a quarter orbit and leaves the module burnt out.
  - **Fight fire:** uses 1 or 2 extinguishers by size, puts the fire out, refuses without extinguishers, and reaches a sealed-off module.
  - **Refit:** brings a burnt-out module online and repairs its equipment, using 40 kg of spares.
  - **Bursts:** likelier when worn or hot; damage the battery and start a fire.
  - **Reserve:** the shortest of food, water, spares and extinguishers, allowing for expected wear; its yellow and red limits.
  - **Stand-down:**
    - comes 20–35 orbits into chapter 4, lasting 10–14;
    - a booked cargo launch fails with half its price back; other booked launches are refunded; in-flight arrivals still come;
    - launches can't be ordered during it.
  - **Chapter 4:** opens after chapter 3 with wear, 4 extinguishers and a first fire 3 orbits in; failures wait for the first fire to be out; each milestone is met by its event; a save past chapter 3 gets the opening once.
  - **Saves:** every new piece of state round-trips and carries on identically; an older save loads with none of it.
- **The campaign winnable test** extends to chapter 4: the autopilot services anything past half worn, keeps extinguishers and spares stocked, fights fires, keeps the Reserve up and comes through the stand-down. Record the pace in design.md.
- **Content tests** cover extinguishers and the wear rule.
- **UI module tests:** the Reserve row, the Wear overlay's shading, the "Due for service" list, the fire alert, and the speed rule (which events slow to 1×, which pause).
- **Browser tests** (Playwright):
  - a fire pauses the game, and the inspector offers Fight fire;
  - a failure at 10× drops the speed to 1×, and the inspector offers Service;
  - the chapter 4 opening shows its briefing and the Reserve row.
- **Prior art:**
  - leaks and leak jobs (`leaks.test.ts`, `leakJobs.test.ts`), debris (`debris.test.ts`), the crossing (`crossing.test.ts`), the chapter 3 opening (`chapterThree.test.ts`), failure and recovery (`failure.test.ts`), life support (`lifeSupport.test.ts`), saves (`save.test.ts`);
  - the campaign winnable autopilot;
  - the shelter prompt and status lines' UI tests;
  - the chapter 3 browser tests.

## Out of Scope

- **Pressure tanks** and their bursts: nothing in the game needs one yet.
- **Docking mishaps** as a cause of damage.
- **Module wear:** only equipment wears.
- **The Control centre** and crew roles (Boost wearing faster, engineers servicing better): chapter 3c.
- **Easy and Hard** tuning of wear, fire and the stand-down.
- **Wear or fire in the sandbox** and challenges.
- **Losing crew to fire:** no one dies; crew leave as they do today, or the station is Abandoned.

## Further Notes

- Real precedents: the Mir fire (1997, an oxygen candle); the ISS's portable fire extinguishers; the stand-downs after CRS-7 (2015) and Soyuz MS-10 (2018), and the reduced crew and resupply after Columbia (2003). Station operators keep months of supplies aboard for exactly this.
- The stand-down comes without warning on purpose: the chapter tests whether the player kept a Reserve, not whether they saw it coming. The briefing and the Reserve row keep that fair.
- Wear's 60-orbit life was chosen over 30 so servicing is a steady task rather than a job every orbit; with the seeded starting wear, the first pieces need service within about 18 orbits.
- A fire pauses the game; other emergencies only drop it to 1×. That's the user's call: fire is the one that can't wait.
