# Spec: chapter 6, "Self-sufficient"

_Status: in progress: chapter 6 opens with Fatigue (#236); the Greenhouse (#237); the Harvester (#238); the Workshop (#239); the Control centre (#240); Partner unlocks (#241); the self-sufficient run, its grant and the chapter 6 playthrough (#242); Campaign complete and Free play (#243). From the chapter 6 design session (2026-12-18): decisions in [design.md](../design.md#chapter-6-and-after-design-session-2026-12-18). Follows [chapter 5](chapter-5-breakthroughs.md). Crew records: [ADR 0009](../adr/0009-crew-carry-a-record-each.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Once chapter 5 is complete, the campaign stops: there is no next chapter, no ending and nothing to aim for. The station still lives on what Earth sends up. Food, water, **Spare parts** and **Extinguishers** all arrive by **Launch**, so the campaign's promise, a station that can stand on its own, is never kept. The **Greenhouse**, **Harvester** and **Workshop** are named in the plan but not designed.

Crew are interchangeable and never tire. A **Crew rotation** only changes the mix of **Crew roles**, so after chapter 5 there's little reason to rotate anyone.

The **Control centre** has been deferred since chapter 3. Reaching Favoured **Standing** with a **Bloc** brings cheaper launch vehicles and nothing else.

## Solution

A new and final chapter 6, "Self-sufficient", asks the player to cut the supply line.

When it opens:
- the briefing from **Mission control** says Earth can't fly food up forever;
- four **Unlocks** are offered, each developed for **Money**:
  - the **Greenhouse**, a module that grows food;
  - the **Harvester**, a craft that docks every few orbits with ice and **Ore**;
  - the **Workshop**, a module that turns ore into Spare parts and Extinguishers;
  - the **Control centre**, a module that runs systems on its data network at Normal, Boost or Economy;
- guided first steps walk the player through building them;
- everyone aboard starts counting their orbits aboard: crew who stay too long get **Fatigue** and work slower, so crew rotation has a purpose again;
- a Bloc at Favoured offers half the development cost of one of these unlocks, and an exclusive better piece of equipment.

The chapter's milestones are, in order:
1. a first harvest from a Greenhouse;
2. a first Harvester delivery;
3. the first Spare parts made in a Workshop;
4. 30 orbits in a row with no supplies arriving from Earth.

Launches of crew, modules or equipment alone may still fly. Finishing the chapter shows **Campaign complete**, with the run's record, and the player can carry on in **Free play**.

## User Stories

### Opening

1. As a player finishing chapter 5, I want chapter 6's briefing to say why the station must feed itself, so that the last chapter has a clear purpose.
2. As a player, I want the briefing to name the four new unlocks and the 30-orbit goal, so that I can plan before I start.
3. As a player, I want the Greenhouse, Harvester, Workshop and Control centre offered as unlocks as soon as the chapter opens, so that I can develop them in whatever order I like.
4. As a player, I want guided first steps (develop the Greenhouse, dock and hook it up, develop the Harvester and keep a docking port free, build the Workshop), so that I know where to begin.
5. As a player who has switched hints off, I want those guided steps hidden, as in other chapters.
6. As a player loading a save already in chapter 6 without its opening, I want it to get the opening once when it loads, so that older saves aren't stuck.
7. As a player loading a save in chapter 5, I want everything to carry on as before, with Fatigue not yet counting.

### Greenhouse

8. As a player, I want to develop, launch, dock and hook up a Greenhouse like any other module, so that it fits what I already know.
9. As a player, I want the Greenhouse to take power, water and heat rejection and give food and a little oxygen, and take in some CO2, so that it belongs to the station's networks.
10. As a player, I want one Greenhouse to feed about 2 crew, so that I can work out how many I need.
11. As a player, I want the first crop to take 4 orbits and then food to land in the **Cargo hold** every orbit, so that a Greenhouse is an investment that pays off.
12. As a player, I want a crop that goes a full orbit without power or water to die and start again, with news, so that keeping the Greenhouse running matters.
13. As a player, I want the Greenhouse's heavy power draw to make its place on the power and thermal networks a real choice, so that it's part of the layout puzzle.
14. As a player, I want the Greenhouse's grow lights to wear, fail, catch fire and be serviced like other **Equipment**, so that it's part of keeping the station running.
15. As a player, I want the inspector to show the crop's progress, what the Greenhouse makes each orbit, and why it isn't growing when it isn't, so that I can fix it.
16. As a player, I want the Greenhouse to hold no crew and have no equipment slots, so that it's simple to place.

### Harvester

17. As a player, I want to develop the Harvester as an unlock with no module to build, so that it's a capability rather than a part.
18. As a player, I want the Harvester to arrive every 6 orbits and dock at a free docking port, bringing 60 kg of water (as ice) and 40 kg of Ore into the hold, so that I have a steady supply from space.
19. As a player, I want the Harvester to wait an orbit when no port is free and then leave without delivering, with news, so that keeping a port free is my job.
20. As a player, I want the next Harvester arrival shown with a countdown, and a warning when no port is free, so that I'm never surprised.
21. As a player, I want the Harvester's arrivals and departures in the news and arrival notices, as for other craft.
22. As a player, I want Harvester deliveries never to count as supplies from Earth, so that they never break the run.

### Workshop

23. As a player, I want to develop, launch, dock and hook up a Workshop like any other module.
24. As a player, I want the Workshop to make Spare parts from Ore, kg for kg, about 5 kg an orbit, while it's powered and someone is in it, so that where my crew sit matters.
25. As a player, I want a "Make an extinguisher" job that uses 10 kg of Spare parts, so that I can make extinguishers when I need them.
26. As a player, I want the Workshop's fabricator to wear, fail, catch fire and be serviced like other Equipment.
27. As a player, I want the inspector to show what the Workshop is making, its ore left, and why it isn't working when it isn't.
28. As a player, I want the Workshop to have one crew place, so that staffing it is a choice.

### Fatigue

29. As a player, I want each crew member to count their orbits aboard from when chapter 6 opens (or from when they arrive later), so that a long stay shows.
30. As a player, I want crew who have been aboard 40 orbits (60 on Easy, 30 on Hard) to be fatigued, so that I know when to rotate them.
31. As a player, I want a fatigued crew member's **Jobs** to take 1.5 times as long, so that Fatigue has a real cost.
32. As a player, I want the Crew panel to show each person's role and orbits aboard, and to mark who is fatigued, so that I can plan rotations.
33. As a player planning a crew rotation, I want to pick who goes home, with the most fatigued shown first, so that a rotation clears the right people.
34. As a player, I want the jobs list to say when a fatigued crew member is slowing a job, so that I can see why it's slow.
35. As a player, I want a news item and a hint the first time someone becomes fatigued, so that the mechanic is explained when it matters.
36. As a sandbox or challenge player, I want no Fatigue, so that those modes stay as they are.

### Control centre

37. As a player, I want to develop, launch, dock and hook up a Control centre, a module with no crew and no slots that must be on a data network, so that it's a layout choice.
38. As a player, I want to set each module the Control centre reaches to Normal, Boost or Economy in that module's inspector, so that I can tune the station.
39. As a player, I want Boost to raise output, power draw and wear by 25%, so that pushing a system has a price.
40. As a player, I want Economy to cut output by 25%, power draw by 40% and wear by half, so that I can ride out a power shortage or save equipment.
41. As a player, I want the setting to apply only to equipment with an output (life support, recyclers, Greenhouses, the Workshop), never to experiment racks or antennas, so that science stays as it was.
42. As a player, I want a module out of the Control centre's data reach, or with the Control centre offline, to fall back to Normal, with the reason shown, so that I'm never confused.
43. As a player, I want the Control centre to need power but no crew.

### Partner unlocks

44. As a player with the Aster Accord at Favoured, I want the Greenhouse at half its development cost and an exclusive Closed-loop recycler (98% water recovery), so that my loyalty pays.
45. As a player with the Talon Compact at Favoured, I want the Workshop at half its development cost and an exclusive Hardened life support that wears half as fast, so that my loyalty pays.
46. As a player, I want the exclusive pieces shown as locked, with the Bloc and Standing they need, so that I know what I'm working towards.
47. As a player who reaches Favoured after developing the unlock, I want no refund, but the exclusive piece still unlocks, so that the rule is simple.

### The run

48. As a player, I want the run's milestone to read "12 of 30 orbits without supplies from Earth", so that I can see my progress.
49. As a player, I want the run's count to start only once a Greenhouse has harvested, the Harvester has delivered and a Workshop is built, so that it can't be met by accident.
50. As a player, I want a launch carrying any food, water, Spare parts or Extinguishers to set the count back to zero when it lifts off, so that the rule is clear.
51. As a player, I want the launch planner to warn me before I book a launch that would set the count back to zero, so that I never break the run by mistake.
52. As a player, I want launches of crew, modules or equipment alone to leave the count alone, so that I can still grow and rotate.
53. As a player, I want supplies chosen as a contract's reward in kind to count as supplies from Earth, and from chapter 6 the board to stop offering them, so that the rule has no loophole and no trap.
54. As a player, I want the news to say when the count is set back to zero, and why.

### Campaign complete and Free play

55. As a player finishing chapter 6, I want a public interest reward and news as for the other chapters, then the Campaign complete screen.
56. As a player, I want Campaign complete to show orbits taken, difficulty, seed, money at the end, peak public interest, contracts completed, Breakthroughs, and the Favoured bloc, so that I can see what I achieved.
57. As a player, I want that record kept as a personal best per difficulty, as the sandbox keeps bests, so that I can try to beat it.
58. As a player, I want Campaign complete to say geostationary orbit is now open at New campaign, so that I know what's next.
59. As a player, I want to carry on in Free play with the same station, with the board, wear, damage and Fatigue still running but no milestones, so that I can keep building.
60. As a Hard player with one save, I want Campaign complete and Free play to keep that single save.

### Autopilot and pacing

61. As a developer, I want the campaign autopilot to play chapter 6 through to Campaign complete on all three seeds, so that the chapter is proven winnable.
62. As a developer, I want the pacing count to cover chapter 6, aiming for 45 to 60 orbits, so that long waits show up.

## Implementation Decisions

- **Seams:** the simulation's public interface (commands and ticks, then readings and saves) is the main seam, as in chapters 3 to 5. UI logic stays in pure modules (status lines, inspector data, crew panel rows, Campaign complete's record) tested without a browser; the DOM layer only renders.
- **Crew records ([ADR 0009](../adr/0009-crew-carry-a-record-each.md)):** each crew member gets a record (an id, a role and when they came aboard) and a place in a module. Built in #235: the per-module counts and role counts stay in charge, and the records follow them after every command and tick (the longest aboard move or leave first; newcomers get fresh records). A rotation can name which records go home. Old saves give each crew member a fresh record. No change in play.
- **Fatigue:** a reading from a crew member's arrival orbit and the threshold in data (per difficulty); the job duration multiplier applies when a fatigued crew member does the job. It counts only from chapter 6's opening.
- **New modules in data:** the Greenhouse, Workshop and Control centre are module types with crew limits (0, 1, 0) and no slots. The Greenhouse's grow lights and the Workshop's fabricator are built-in pieces of Equipment that the existing wear, failure, fire and service rules handle.
- **Greenhouse production:** a crop state per Greenhouse (growing, with progress, or harvesting), reset when power or water has been missing for a full orbit. Food goes into the Cargo hold. Its resource rates are in data, like other equipment.
- **Harvester:** a scheduled arrival, seeded from the moment it's developed, using the existing docking and arrival-notice machinery. With no free port it waits one orbit, then leaves. Ore is a new item in the Cargo hold.
- **Workshop production:** Ore turns into Spare parts at a rate in data while the Workshop is powered and its crew place is filled. "Make an extinguisher" is a new Job using Spare parts.
- **Control centre:** a setting per module (Normal, Boost, Economy), saved with the module, applied as multipliers in data to output, draw and wear for equipment with an output. Racks and antennas are left out. It falls back to Normal when the module isn't on a data network with a working Control centre.
- **Partner unlocks:** each Bloc in data names one discounted chapter 6 unlock and one exclusive equipment type. The discount applies at development time when the Bloc is at Favoured; the exclusive types are developable only then.
- **The run:** a new milestone kind with a running count saved, started by the three conditions and reset by any supplies arriving from Earth (a supplies launch lifting off, or a reward in kind). The generator drops supplies rewards in kind from chapter 6.
- **Campaign complete:** finishing the last chapter sets the campaign to complete, saves the record, and opens the screen. Free play is the same campaign with no chapter goals. Bests are stored per difficulty beside the sandbox bests.
- **Content rules R18 onwards** in docs/content-rules.md, changed before the code: Fatigue, the Greenhouse, the Harvester and Ore, the Workshop, the Control centre, Partner unlocks, and the self-sufficient run.

## Testing Decisions

- A good test drives the station through its public interface (build a campaign, apply commands, advance ticks) and checks what a player could see: readings, the news, the hold, milestones and saves. It never reaches into a stage's internals.
- **Simulation tests**, one file per area:
  - crew records: counts and roles unchanged after the prefactor, rotation by record, old saves;
  - Fatigue: start at chapter 6, threshold per difficulty, slower jobs, cleared by rotation, none in the sandbox;
  - Greenhouse: first harvest timing, food per orbit, crop death and restart, grow lights wearing and failing;
  - Harvester: arrival schedule, docking and delivery, waiting and leaving with no free port;
  - Workshop: ore to parts only while staffed and powered, the extinguisher job;
  - Control centre: Boost and Economy multipliers, racks and antennas left out, fallback to Normal;
  - Partner unlocks: discount and exclusives at Favoured only;
  - the run: start conditions, reset by launch and by reward in kind, crew and module launches leaving it alone;
  - Campaign complete: the record, bests per difficulty, Free play with no milestones, saves.
- **Content rules test** for R18 onwards, as for R13 to R17.
- **The campaign autopilot** plays chapter 6 to Campaign complete on the three seeds (Standard). It develops and places the Greenhouse, Harvester and Workshop, keeps a port free, staffs the Workshop, rotates its most fatigued crew and stops launching supplies. It records chapter 6's pace in design.md.
- **UI pure-module tests:** the crew panel rows, the Greenhouse and Workshop inspector data, the Control centre setting control, the planner's run warning, and the Campaign complete record.
- **Browser tests**, one per ticket, each loading a crafted save: a fatigued crew member in the crew panel; a Greenhouse's crop in the inspector; a Harvester arrival notice; the Workshop's extinguisher job; a Control centre setting; a locked Partner exclusive; the planner's run warning; the Campaign complete screen.

## Out of Scope

- **Scrubbed launches** ([their spec](scrubbed-launches.md)).
- Geostationary orbit and the Easy and Hard tuning pass ([their spec](geostationary-and-tuning.md)).
- Crowding that speeds up Fatigue; health beyond Fatigue.
- Walking crew.
- A story contract to open chapter 6, unless the pacing count shows long waits.
- Dawn-dusk orbit, lunar orbit and Lagrange points.

## Further Notes

- Real precedents: the ISS's Veggie and the Advanced Plant Habitat, MELiSSA (closed-loop life support), ISRU studies for lunar ice, and the ISS crew's six-month stays.
- Prices for the four unlocks and the exact rates are set by the autopilot's pacing, within the numbers above.
