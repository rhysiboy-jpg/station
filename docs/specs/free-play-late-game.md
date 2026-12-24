# Spec: Free play's late game

_Status: built (#252 to #258). From the Free play design session (2026-12-18): decisions in [design.md](../design.md#free-plays-late-game-design-session-2026-12-18). Follows [chapter 6](chapter-6-self-sufficient.md) and [geostationary and tuning](geostationary-and-tuning.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

After **Campaign complete**, **Free play** carries on with the same station: the board, wear, damage and **Fatigue** keep running. But there are no **Milestones** and nothing to aim for, and money piles up with nothing worth spending it on. A player who loved the station they built has no reason to keep playing it. In similar games this is the most common late-game complaint: past the early stakes, the loop is just keeping the balance as things grow.

## Solution

Free play gains a late game of its own. **Ambitions** are eight long-term goals, all visible and met in any order. **Eras** are stretches of 50 orbits that each change one thing about the world, announced in advance, so the station never settles into a steady state. Three **capstone projects** and a small **Exercise kit** give the money something to go to. Each is a layout puzzle in its own right:
- the **Centrifuge**, a **Spin hub** and a spinning **Centrifuge ring** that need a clear space at an end of the station;
- the **Deep-space dish**, on a flank face;
- the **Spaceport**, with **Tourism contracts**.

The Campaign complete record keeps what was met.

## User Stories

### Ambitions

1. As a player who has finished the campaign, I want long-term goals to aim for in Free play, so that the station I built still has somewhere to go.
2. As a player, I want to see every Ambition at once in Mission, so that I can plan towards the ones I want.
3. As a player, I want to meet Ambitions in any order, with no deadline, so that Free play stays calm and mine.
4. As a player, I want each Ambition to show its progress (for example "9 of 12 crew aboard"), so that I know how close I am.
5. As a player, I want news and a public interest boost when I meet an Ambition, so that it feels like an event.
6. As a player, I want Ambitions to pay no money, so that they don't add to money I already have plenty of.
7. As a player, I want "Full house": 12 crew aboard at once.
8. As a player, I want "Research campus": lab racks working in 3 labs at once.
9. As a player, I want "Cut the cord": 100 orbits in a row with no supplies from Earth. It should count the same way as chapter 6's self-sufficient run.
10. As a player, I want "Even hand": both blocs at trusted or better at once, held for 20 orbits, so that rivalry becomes a balancing puzzle.
11. As a player, I want "Well rested": 50 orbits with no crew fatigued.
12. As a player, I want "Firehose": 200 GB sent to Earth within 10 orbits.
13. As a player, I want "Grand hotel": 8 visitors hosted at once.
14. As a player, I want "Weathered it": a whole debris season era with no module going offline.
15. As a player on any difficulty or in either orbit, I want the same eight Ambitions with the same targets, so that a record means the same everywhere. (Except **Weathered it** on Easy: Easy has no debris season, so it can't be met there, and Mission says so.)
16. As a player, I want a met Ambition to stay met, even if the station later falls below it.

### Eras

17. As a player in Free play, I want the world to change every 50 orbits, so that my station never settles into a steady state.
18. As a player, I want each era announced 10 orbits ahead in news and Mission, so that I can prepare, as for the crossing.
19. As a player, I want Mission to show the current era, what it changes and how many orbits it has left, and the next era once it's announced.
20. As a player, I want a launch boom, when launches cost 0.7×.
21. As a player, I want a launch slump, when launches cost 1.4×.
22. As a player, I want a bloc in the ascendant, when one bloc's contracts pay 1.5×.
23. As a player, I want a debris season, when paced strikes come twice as often.
24. As a player, I want a science rush, when experiments pay 2× and other contracts 0.8×.
25. As a player, I want a supply strike, when no cargo launches fly for 8 orbits in the middle of the era, with the planner saying so before I book.
26. As a player, I want eras that rotate and never stack, so that Free play is varied rather than a slow decline.
27. As a player, I want quiet gaps of 0 to 20 orbits between eras.
28. As an Easy player, I want no debris season and no supply strike, since Easy has no paced debris.
29. As a geostationary player, I want the same eras, applied on top of the orbit's own multipliers.
30. As a player, I want the era order seeded, so that the same seed gives the same eras.

### Exercise kit

31. As a player in Free play, I want to develop an Exercise kit in Research ($20M, 3 orbits), so that I can hold Fatigue off.
32. As a player, I want a kit to take one internal slot, draw 0.6 kW and warm its module, like other equipment.
33. As a player, I want crew to gain Fatigue at 0.75× once there are enough kits for everyone aboard (one per 3 crew), with the inspector showing it.
34. As a player, I want a kit in use to disturb the lab it's fitted in, or labs joined to its module, with the experiment card saying "exercise", so that the gym belongs away from the labs.
35. As a player, I want kits to wear and be serviced like other equipment.

### Centrifuge

36. As a player in Free play, I want to develop the Centrifuge in Research ($250M, 12 orbits), with the Talon Compact halving it while Favoured.
37. As a player, I want the Centrifuge in two parts, a Spin hub and a Centrifuge ring, each launched on its own module carrier.
38. As a player, I want the Spin hub (1×2, zero g, not rotating) to join the station on its spin axis and carry crew, power, heat, air and water through to the ring.
39. As a player, I want the hub's spin motor to draw 3 kW.
40. As a player, I want the ring drawn edge-on as a 1×7 bar across the hub's far end, with 8 beds and no slots or external equipment.
41. As a player, I want the placement preview to show the ring's 3×9 envelope and refuse anything inside it, or beyond the ring along the axis, saying why.
42. As a player, I want the ring to dock only to a Spin hub.
43. As a player, I want the ring to spin up over 4 orbits after joining, shown with a progress meter and offline but not red, before its beds can be used.
44. As a player, I want crew sleeping in the ring to gain Fatigue at half the rate, and fatigued crew there to recover over 10 orbits instead of going home.
45. As a player, I want the ring and the Exercise kit to stack (about 0.4×), so that both are worth building.
46. As a player, I want the spin to disturb any lab joined to the hub, or one module further away, with the card saying "spin", so that labs belong at the far end.

### Deep-space dish

47. As a player in Free play, I want to develop the Deep-space dish in Research, with the Aster Accord halving it while Favoured.
48. As a player, I want the dish to take two hardpoints on a flank face only, never the front, with the preview saying why elsewhere is refused.
49. As a player, I want the dish to add 20 GB/h of downlink to its data network.
50. As a player, I want the dish to draw 3 kW and need a radiator on the same module, with the inspector saying so when there isn't one.
51. As a player, I want the dish to be at risk outside, like other external equipment.

### Spaceport and Tourism

52. As a player in Free play, I want to develop the Spaceport in Research, with no bloc discount.
53. As a player, I want the Spaceport to be a module with 4 docking ports and no beds or slots.
54. As a player, I want visitors docked at the Spaceport to need beds on the modules joined to it.
55. As a player in Free play, I want Tourism contracts on the board: Host contracts for 4 to 8 visitors that pay well.
56. As a player, I want a Tourism contract to cost public interest if its visitors are caught in an evacuation, with news saying so.

### Record and saves

57. As a player, I want the Campaign complete record to gain the Ambitions met, each with its orbit, and the orbits spent in Free play.
58. As a player, I want no separate personal best for Ambitions, since they aren't a race.
59. As a player with a station already in Free play, I want the late game to start when I load it: Ambitions counting from then, none met in hindsight, and the first era announced 10 orbits ahead.
60. As a Hard player, I want my single save to keep all of it.

### Proof

61. As the developer, I want the three-seed playthrough to carry on into Free play, meet at least one Ambition and live through one era change on each seed, so that the late game is proven playable.

## Implementation Decisions

- **In data, never in code.** These go in content data with rules in docs/content-rules.md:
  - the Ambitions list (id, name, target, the reading it's judged on, public interest reward);
  - the era deck (id, name, length, warning, multipliers, which difficulties leave it out);
  - the capstones' prices, orbits, sizes, draws and effects;
  - the Exercise kit's numbers.

  Each ticket writes its rule before code. The rules: Ambitions, Eras, the Exercise kit, the Centrifuge and its envelope, the Deep-space dish's flank-only mount, and the Spaceport with Tourism contracts.
- **Ambitions are readings.** Each is judged on a reading the sim already has, or adds once: crew aboard, labs with a working rack, the self-sufficient count, bloc standings, crew fatigued, GB sent per 10-orbit window, visitors hosted, offline modules during an era.
  - The campaign keeps what's met: an Ambition id and the tick it was met.
  - Held Ambitions ("held for 10 orbits", "50 orbits with none fatigued") keep a running count that resets when the condition breaks, like the self-sufficient run.
- **Eras are a campaign stage.** The campaign stores the current era, when it ends, the next era once announced, and the seeded deck position. An era's multipliers apply where the difficulty and orbit multipliers already apply:
  - launch price;
  - contract pay;
  - the debris pace;
  - the launch planner, which refuses a cargo launch during a supply strike and says why.

  Contract pay is multiplied when offers are drawn, so a running contract keeps the pay it was accepted at.
- **Capstones and the kit are Unlocks,** in Research from Free play only, using the existing unlock and develop flow. Partner halving (R24) is extended so each Bloc names its Free play capstone as well as its chapter 6 unlock.
- **The Centrifuge** is two module types.
  - **Envelope:** the Spin hub's placement rule marks the ring's swept area and the space beyond it along the axis. Placement refuses modules, trusses and equipment there, with a refusal reason in the existing style.
  - **Ring:** it docks only to a hub's axis port. It carries a spin-up stage, like a docking stage, before its beds count.
  - **Fatigue:** crew sleeping in it have a Fatigue rate multiplier, and recover if already fatigued.
  - **Disturbance:** a new cause, "spin", in the disturbance check.
- **The Exercise kit** is equipment with a Fatigue multiplier applied station-wide when kits cover the crew. Disturbance gains a new cause, "exercise".
- **The Deep-space dish** is equipment that takes two hardpoints on one face. Its mount rule allows flank faces only, from the station's attitude: until an attitude is set, any face but the front set at chapter 3. Its heat must be rejected on its own module.
- **Tourism** is a Host contract template, from Free play only. Visitors arrive at a Spaceport port when one is free. An evacuation during the stay applies a public interest penalty through the existing outcome news.
- **Record:** the complete record gains `ambitions: {id, orbit}[]` and `freePlayOrbits`, saved and shown on Campaign complete. Saves gain only optional fields, and older saves load unchanged.
- **Stations already in Free play:** on load, a station in Free play with no era state gets one, with the first era announced 10 orbits on.
- **The autopilot** carries on into Free play. It picks the Ambition most within reach on each seed (likely Full house or Cut the cord). It develops the Exercise kit, and plays on until one era has ended and another begun.

## Testing Decisions

- **Test through the highest seam.** As in earlier specs, that's the sim: start or load a campaign, run commands and advance it, then read its readings and news. No test reaches into a module's internals.
- **Sim tests:**
  - each Ambition met at its target and not before, kept once met, and never met in hindsight on a loaded Free play station;
  - each era's effect on its lever and only while it runs;
  - the warning 10 orbits ahead, the seeded order, no stacking, and Easy's deck;
  - the Exercise kit's Fatigue multiplier and its "exercise" disturbance;
  - the Centrifuge's envelope refusals, ring-to-hub only, spin-up, Fatigue halving and recovery, and "spin" disturbance;
  - the dish's flank-only mount, its downlink, and its radiator need;
  - the Spaceport's ports and bed need;
  - Tourism drawn only in Free play, with its evacuation penalty;
  - the record and the save.
- **Content tests (R-rules):** every Ambition and era is in data with its numbers; eras' multipliers never stack; Easy's deck leaves out the two eras.
- **UI unit tests** for the text: Ambition progress lines, era lines, refusal reasons.
- **One browser test per ticket,** loading a crafted Free play save, as the chapter 6 tickets did.
- **Prior art:**
  - selfSufficient.test.ts for held counts;
  - fatigue.test.ts and greenhouse.test.ts for chapter 6 systems;
  - geostationary.test.ts for multipliers;
  - campaignComplete.test.ts for the record;
  - the campaignWinnable testkit for the playthrough.

## Out of Scope

- The Orbital fuel depot, reboost and fuel.
- A real 3D ring: the ring is drawn edge-on until decks or 3D.
- A Free play start without Campaign complete.
- An endurance score or a Free play personal best.
- Eras before Free play, or new eras for the campaign's chapters.
- Exercise kits in chapter 6, which stays as tuned.

## Further Notes

The ring's size follows real partial-gravity concepts: Nautilus-X's ring is about 12 to 15 m across, 5 to 7 cells. ISS exercise machines (T2, CEVIS, ARED) need vibration isolation for microgravity science, which is where "exercise" disturbance comes from. The design was informed by what players of a similar colony builder praise and criticise, recorded in design.md's Inspirations section.
