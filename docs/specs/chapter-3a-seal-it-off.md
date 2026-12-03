# Spec: chapter 3a, "Seal it off"

_Status: specced ([issue #153](https://github.com/rhysiboy-jpg/station/issues/153)). From the chapter 3 design session (2026-12-03): decisions in [design.md](../design.md#chapter-3-design-session-2026-12-03). Follows [contracts, take two](contracts-take-two.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Chapter 3, "Open for business", has no spine. Its planned milestone, hosting a commercial payload, is now ordinary work from chapter 1. Nothing in the station can go wrong except running short: modules never break, so the layout is only ever tested by what the player builds, never by what happens to it. Hatches are drawn but do nothing. The plan's damage systems (leaks, debris, shielding, spare parts) are named but not designed.

A player reaching chapter 3 has a working station and money coming in, and nothing to drive them forward.

## Solution

Chapter 3 builds up to a forecast **Debris crossing**. When the chapter opens:
- mission control warns that the station's orbit will pass through a debris cloud in about 45 orbits;
- the player picks the station's **Attitude**, which side faces forward into most debris, with a preview of how exposed each module would be;
- a first small **Leak** arrives a few orbits in, with guided steps.

Through the leak, the player learns the chapter's core loop:
- **Close Hatches** to split the air network.
- **Watch Air pressure** to see which side keeps falling.
- **Send crew to find the hole** and patch it with **Spare parts**.

From then on, seeded **Debris strikes** come at a measured pace. They make leaks and damage external equipment.

The player prepares for the crossing:
- fitting **Shielding** to the exposed faces;
- stocking spares;
- raising money, including from tempting **Controversial contracts**.

Then three passes test the station. Before each pass, the player chooses whether crew **Shelter** in the **Escape vehicles** or keep working.

The chapter is met when the station has:
- patched a first leak;
- fitted shielding on the front;
- reached $5M an orbit of funding;
- come through the crossing without being **Abandoned**.

## User Stories

### Hatches

1. As a player, I want to close or open a **Hatch** with a click, so that I can respond to an emergency at once.
2. As a player, I want hatches to work while paused, so that I can plan a response without the clock running.
3. As a player, I want a closed hatch to stop air passing, so that I can seal a leak off from the rest of the station.
4. As a player, I want a closed hatch to stop crew passing, so that sealing off has a real cost in jobs and movement.
5. As a player, I want power, heat and data to keep flowing through a closed hatch, so that sealing off a module doesn't black out the station.
6. As a player, I want crew behind a hatch I close to be moved out first, so that I never seal anyone into a leaking module by accident.
7. As a player, I want a hatch to refuse to close when crew would have no way out, with a reason, so that I understand why.
8. As a player, I want closed hatches drawn clearly differently from open ones, so that I can read the station's state at a glance.
9. As a player, I want the "cut off from air" warning to count only air reachable through open hatches, so that it tells the truth.
10. As a player, I want a job on the far side of a closed hatch to wait, with its reason shown, so that I know why it isn't happening.
11. As a player, I want hatches saved with the station, so that a reloaded game is as I left it.

### Air pressure and leaks

12. As a player, I want each pressurised module to show its **Air pressure** beside its air quality, so that I can see a leak.
13. As a player, I want a thin pressure gauge on each module's drawing, so that I can watch a leak spread without clicking.
14. As a player, I want a **Leak** to lower pressure across every module its open air network reaches, so that closing hatches tells me which side the hole is on.
15. As a player, I want a bigger network to lose pressure more slowly than a small one, so that the layout decides how urgent a leak is.
16. As a player, I want an alert "Air is being lost: red in about N orbits" for the affected part of the station, so that I know how long I have.
17. As a player, I want that time to update as I close hatches, so that I can see my response working.
18. As a player, I want pressure to warn yellow and then red, like other air readings, so that the rules are ones I already know.
19. As a player, I want crew to leave a module at red pressure and not enter it, so that no one is hurt.
20. As a player, I want a module at red pressure to go offline after the usual quarter orbit, with the existing countdown, so that leaks have consequences.
21. As a player, I want a module at red to pulse on the build view, so that the emergency is obvious.
22. As a player, I want a small leak to take about 1½ orbits to bring a three-module network to red, so that I have time to hunt it.
23. As a player, I want a large leak to bring its network to red in about a quarter orbit, so that it's a test of quick sealing.
24. As a player, I want a large leak's module shown at once, so that I'm not hunting under that kind of pressure.

### Finding and patching

25. As a player, I want a small leak's module hidden until found, so that hunting it is a puzzle.
26. As a player, I want to send crew to "Find leak" in a module, so that I can confirm or rule it out.
27. As a player, I want Find leak to take about a tenth of an orbit per module, so that a smart hatch split pays off.
28. As a player, I want a Find leak that comes up empty to say so, so that I can cross that module off.
29. As a player, I want to "Patch" a found leak with **Spare parts**, so that I can fix it.
30. As a player, I want a patch to take about a fifth of an orbit, and 20 kg of spares for a small leak or 60 kg for a large one, so that spares matter.
31. As a player, I want a patch to wait, with a reason, when there aren't enough spares, so that I know to launch more.
32. As a player, I want a patched module to fill back up over about half an orbit on its own, so that recovery is visible and free.
33. As a player, I want a module brought back from offline once its pressure recovers, like other readings, so that a leak isn't permanent damage.

### Debris strikes

34. As a player, I want **Debris strikes** mostly from the front, so that what faces forward matters.
35. As a player, I want strikes to land on module faces exposed on the side they come from, so that modules sheltered by others are safer.
36. As a player, I want strikes from the flanks and rear sometimes too, so that shielding only the front is a gamble.
37. As a player, I want most strikes to make a small leak, a few a large one, and some to damage external equipment on the struck face, so that strikes vary.
38. As a player, I want damaged equipment to stop working until repaired, so that front-facing solar panels and radiators are a risk.
39. As a player, I want to "Repair" damaged external equipment by spacewalk using 10 to 30 kg of spares, so that I can recover from it.
40. As a player, I want strikes to come at a measured pace, with quiet spells, so that the chapter feels authored rather than unfair.
41. As a player, I want strikes to be news, naming the module hit and what happened, so that I know what to do.
42. As a player, I want the same seed to give the same strikes, so that a campaign stays deterministic.
43. As a player, I want no strikes before chapter 3 or in the sandbox, so that earlier play is unchanged.

### Attitude

44. As a player, I want to see the direction of travel as a faint arrow from chapter 1, so that the front isn't a surprise.
45. As a player, I want to pick which side of my station faces forward when chapter 3 opens, so that my existing layout is a starting point, not a mistake.
46. As a player, I want a preview shading each module by how exposed it would be, for each choice, so that I can choose well.
47. As a player, I want to change attitude later for $8M, taking an orbit with no launches or dockings, so that a mistake can be fixed at a price.

### Shielding and spares

48. As a player, I want to buy and launch **Shielding** as external equipment, so that I can protect a module's face.
49. As a player, I want a piece of shielding to cover one exposed face of a module and its equipment on that face, so that where I fit it matters.
50. As a player, I want shielding to stop three-quarters of strikes on its face from doing damage, so that it's worth its 300 kg and $3M.
51. As a player, I want shielding to need a free hardpoint, so that it competes with solar panels and radiators.
52. As a player, I want to buy **Spare parts** by the kg on a launch, so that I can stock up.
53. As a player, I want chapter 3 to start with 50 kg of spares, so that the first lesson can't stall on a launch.
54. As a player, I want to see how many spares I have in the cargo hold, so that I can plan.

### The first leak

55. As a player, I want a first small leak a few orbits into chapter 3, so that I learn on something forgiving.
56. As a player, I want it never in the hub, and always in a module that can be sealed off, so that the lesson works.
57. As a player, I want guided first steps (close hatches, watch the pressure, find the leak, patch it), so that I learn the loop.
58. As a player, I want paced strikes to start only after the first leak is patched, so that the lesson isn't interrupted.

### The Debris crossing

59. As a player, I want the chapter 3 briefing to warn of a **Debris crossing** in about 45 orbits, so that I have a goal to prepare for.
60. As a player, I want a countdown on the HUD, so that the deadline is always visible.
61. As a player, I want mission control's news to grow more urgent as it nears, so that I feel it coming.
62. As a player, I want three passes, about 2 orbits apart, each about a quarter orbit with 4 to 6 strikes, so that the crossing is a real test.
63. As a player, I want a warning before each pass, offering "Shelter crew", so that I can choose safety or speed.
64. As a player, I want sheltered crew to wait in the escape vehicles, safe from being stranded and doing no jobs, and to come out when the pass ends, so that sheltering has a cost and a benefit.
65. As a player, I want crew who don't shelter to keep working and patching, at the risk of being stranded, so that it's a real choice.
66. As a player, I want the station to be Abandoned only as today, when crew must move and have nowhere to go, so that the crossing uses rules I know.

### Milestones and saves

67. As a player, I want chapter 3's milestones to be: patch a first leak; shielding on the front; $5M an orbit of funding; through the crossing without being Abandoned, so that the chapter has a clear spine.
68. As a player, I want the funding milestone to pull against controversial work, which costs public interest, so that the temptation costs something.
69. As a player, I want a campaign saved in chapter 3 before this to get the chapter 3 opening when it loads (the attitude choice, a fresh countdown, the starting spares), so that nothing is skipped or broken.
70. As a player, I want hatches, pressure, leaks, damage, attitude, spares, the countdown and shelter all saved, so that a reload carries on exactly.

## Implementation Decisions

- **The simulation core stays the seam for game rules** ([ADR 0001](../adr/0001-typescript-sim-core-separate-from-rendering.md)). Each rule is in the core, reached through commands and read through readers. Randomness stays seeded from the campaign ([ADR 0002](../adr/0002-deterministic-fixed-tick.md)).
- **Hatches:**
  - The station holds a set of closed hatches, keyed by **Connection**. A command toggles one; it's allowed while paused and costs nothing.
  - Closing moves crew out of the side they'd be sealed into, to a reachable fit module. It's refused, with a reason, when none exists.
  - Fans exchange no air across a closed hatch, and crew routing and job reachability treat it as a wall. Power, heat and data networks ignore hatches.
  - **ADR 0005 is amended**, with a dated note, as part of the first hatch ticket: a closed hatch takes its connection out of the air exchange, and air carries pressure as well as its make-up.
- **Air pressure:**
  - Each pressurised module's air gains a pressure, nominal at sea level. Fans equalise it across open hatches as they mix O2 and CO2.
  - Pressure warns yellow and red, a new air condition with limits in content, using the existing offline-after-red and recovery rules, and the existing crew-move and abandonment rules.
  - Recovery after a patch refills pressure at a fixed rate, free, with no new supply.
- **Leaks:**
  - A leak belongs to a module, with a size (small or large) and whether it's been found. Its loss rate is in content, sized so a small leak takes a three-module network to red in about 1½ orbits and a large one in about a quarter orbit.
  - A small leak starts hidden; a large one starts found.
  - The leak alert is a reader: for each open air network losing pressure, the time to red at the current rate.
  - Find leak and Patch are new **Jobs** ([ADR 0008](../adr/0008-crew-time-is-a-job-queue.md)) with durations in content. Patch draws spares from the cargo hold and waits, with a reason, when there aren't enough.
- **Debris strikes:**
  - A strike picks a side by the content weights (front 60%, flanks 15%, rear 10%), relative to the attitude, then an exposed module face on that side.
  - Shielding on the face stops it doing damage at its chance (0.75). Otherwise the outcome is a small leak, a large leak, or damage to an external piece of equipment on that face, by content weights.
  - Damaged equipment produces nothing until a Repair spacewalk job, with a spares cost per equipment type in content.
  - **The threat budget:** a seeded schedule that, from chapter 3 and after the first leak is patched, gives about one strike every 4 to 6 orbits, with a quiet spell after each. Its numbers are in content.
  - Strikes are news.
- **Attitude:**
  - The campaign holds which of the 4 sides faces forward; earlier campaigns have none until chapter 3 opens.
  - A reader gives each module's exposure for a candidate attitude, for the preview.
  - Changing it later is a command: it costs $8M, and blocks launches and dockings for an orbit.
  - The direction-of-travel arrow is drawn from chapter 1.
- **Shielding** is a new external equipment type on a hardpoint: 300 kg and $3M in content, fitted by spacewalk, covering the face its hardpoint is on.
- **Spare parts** are a new supply by the kg ($0.02M/kg), launched like food and water and kept in the cargo hold. Chapter 3 starts with 50 kg.
- **The first leak** is scheduled a few orbits into chapter 3: small, never in the hub, and in a module whose hatches can seal it off. The chapter's guided first steps walk through it.
- **The Debris crossing:**
  - Scheduled from the chapter's opening: 45 orbits, then 3 passes about 2 orbits apart, each about a quarter orbit with 4 to 6 strikes.
  - The HUD shows the countdown, and news grows more urgent at set points.
  - A warning before each pass offers a Shelter command.
- **Shelter:** sheltered crew are in the escape vehicles. They count as having somewhere fit for the abandonment check, do no jobs, and return when the pass ends.
- **Chapter 3 becomes data:** its briefing, the four milestones (a first leak patched; shielding on a front face; funding at $5M an orbit; through the crossing without abandonment), and the guided steps.
- **Saves:**
  - Hatches, pressure, leaks, damaged equipment, attitude, spares, the threat budget's state, the crossing's schedule and shelter are saved.
  - Older saves load with all hatches open, nominal pressure and nothing damaged.
  - A campaign already in chapter 3 gets the chapter's opening on load.
- **UI:**
  - **Hatches:** click a hatch to toggle it; closed hatches are drawn shut.
  - **Pressure:** a gauge on each pressurised module, and pressure in its readout.
  - **Alerts:** red modules pulse, and the leak alert gives its time to red.
  - **Pop-ups:** the attitude pop-up with its preview, the shelter prompt and the crossing countdown.
  - **Jobs:** Find leak, Patch and Repair actions in the module readout.
- **Content rules** (docs/content-rules.md) gain rules for shielding and spare parts before code, as CLAUDE.md asks.

## Testing Decisions

- **Good tests check behaviour through the core's public interface:** commands in, readers out. UI modules are tested as plain functions, and only the interaction is tested in a browser.
- **Core tests** (vitest):
  - **Hatches:**
    - a closed hatch stops air and crew but not power, heat or data;
    - closing moves crew out, or is refused with no way out;
    - it works while paused.
  - **Pressure:**
    - a leak lowers pressure across its open network, slower in a bigger one;
    - closing a hatch confines the fall to the leak's side;
    - red pressure moves crew out and takes the module offline after the usual time;
    - a patch refills it and brings the module back.
  - **Leak times:** a small leak reaches red in a three-module network in about 1½ orbits, a large one in about a quarter.
  - **Find and patch:**
    - Find leak confirms or rules out a module;
    - Patch uses the right spares and waits without them.
  - **Strikes:**
    - the side weights hold over many seeds;
    - only exposed faces are hit;
    - shielding stops about three-quarters;
    - damaged equipment produces nothing until repaired;
    - none before chapter 3 or in the sandbox;
    - the same seed gives the same strikes.
  - **Threat budget:** about one strike every 4 to 6 orbits, with quiet spells, and none until the first leak is patched.
  - **Attitude:**
    - exposure follows the chosen side;
    - changing it costs $8M and blocks launches for an orbit.
  - **The crossing and shelter:**
    - the crossing comes 45 orbits in, with 3 passes;
    - sheltered crew can't be stranded and do no jobs;
    - unsheltered crew can be.
  - **Milestones:** each of the four is met by its event.
  - **Saves:**
    - every new piece of state round-trips;
    - an older save loads with hatches open;
    - a chapter 3 save gets the opening.
- **The campaign winnable test** extends to chapter 3: the autopilot picks an attitude, patches leaks, fits front shielding, shelters for each pass and reaches the funding milestone. Record the pace in design.md.
- **Content tests** (`content.test.ts`) cover the new equipment and supply under the rules.
- **UI module tests:** the pressure readout and gauge, the leak alert's time to red, the attitude preview's shading, and the shelter prompt.
- **Browser tests** (Playwright):
  - clicking a hatch closes it, and again opens it;
  - the chapter 3 opening shows the attitude pop-up;
  - a leak's alert appears and a patch clears it.
- **Prior art:**
  - failure and recovery (`failure.test.ts`), life support (`lifeSupport.test.ts`), jobs (`jobs.test.ts`), spacewalks (`spacewalks.test.ts`), chapters (`chapters.test.ts`), saves (`save.test.ts`);
  - the campaign winnable autopilot;
  - the e2e scenarios in `e2e/scenarios.ts`.

## Out of Scope

- **3b, "Wear and fire":** Wear, Fires, Bursts and extinguishers.
- **3c, "Run it harder":** the Control centre and crew roles.
- **Easy and Hard**, which come with the difficulty work after chapter 3.
- **Damage in the sandbox** and a damage challenge.
- **Docking mishaps** as a cause of damage.
- **Venting and particle effects** for leaks: later, if playtests ask.
- **An air supply to refill lost air:** recovery is free.

## Further Notes

- **Sources:** the chapter 3 design session (2026-12-03), recorded in the design doc.
- **Glossary terms added in the session:** Debris crossing, Attitude, Shelter, Air pressure. Hatch, Spare parts and Shielding were sharpened.
- **Real precedents:**
  - the ISS sheltering in its capsules during the 2021 debris cloud;
  - the Zvezda slow leak, hunted by closing hatches;
  - the Spektr collision on Mir (1997);
  - the patched hole in a Soyuz (2018).
- **Inspiration:** FTL (doors and venting), Oxygen Not Included (layout decides severity), RimWorld (a storyteller's pacing), Frostpunk (a storm announced in advance).
- **Decisions made here, for review at the next playtest:**
  - **The crossing:** 45 orbits of warning.
  - **Leak rates:** 1½ orbits and a quarter orbit to red.
  - **Strike pacing:** one every 4 to 6 orbits.
  - **Side weights:** 60/15/15/10.
  - **Shielding:** 0.75 at 300 kg and $3M.
  - **Spare parts:** $0.02M/kg; 50 kg to start; 20 and 60 kg per patch.
  - **Changing attitude:** $8M.
  - **The funding milestone:** $5M an orbit.
