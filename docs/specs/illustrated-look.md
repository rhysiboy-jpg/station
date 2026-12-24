# Spec: The illustrated look

_Status: built ([issue #266](https://github.com/rhysiboy-jpg/station/issues/266)); what changed while building is in [design.md](../design.md#look). Its drawing style is being replaced by [The station look, take two](station-look-take-two.md). From the look design session (2026-12-19). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The station is drawn as a blueprint: flat rounded rectangles labelled HAB, LSS and TRUSS on a blue grid. It reads clearly, but it looks like a diagram, not a place. There is no Earth, no sun and no depth. The night is read off a bar, not seen. Crew are numbers, spacecraft appear docked, and a fire or leak is a red ring. The game is proven (six chapters and Free play are won by the playthrough), and the design always meant prettier art to follow. Similar games show the cost of getting this wrong either way: Stable Orbit's realistic station over Earth was its most praised feature, and Space Haven's mood is let down by colours and text that are hard to read.

## Solution

The station becomes a 2D top-down **technical illustration** on the same grid, in the style of NASA press-kit cutaways and ISS assembly drawings: off-white thermal blankets, grey truss lattice, dark steel collars, window ports and rack bays. Earth turns below it; the sun's light follows the orbit, and **Eclipse** darkens the view as the station's lights come on. What moves carries information: solar panels turn to the sun, radiators glow with the heat they dump, crew stand in their modules and at their jobs, spacecraft fly in to dock, and damage shows as fire, smoke, venting mist and scorch marks in the warning colours. Turning on an overlay crossfades to the schematic, which stays as it is; a **Look** setting keeps the schematic for players who prefer it. Every look comes from data, so new parts are drawn with no art work, and the network and warning colours stay reserved so the game stays as readable as it is now.

## User Stories

### The station as a place

1. As a player, I want the station drawn as real hardware, so that it feels like a place I built, not a diagram.
2. As a player, I want each module kind to have its own silhouette and details, so that I can tell a Habitat from a Lab at a glance.
3. As a player, I want a Habitat to show window ports and sleep-station hatches, so that I see where my crew live.
4. As a player, I want a Lab to show its rack bay, so that I see where the science happens.
5. As a player, I want a Life support module to show tanks and pipe runs, so that it looks like plumbing.
6. As a player, I want a Truss segment drawn as open lattice, so that I see it holds no air.
7. As a player, I want a Greenhouse's glazed panels lit in its grow lights' colour, so that I see food growing.
8. As a player, I want the Spaceport's docking collar ring and the Centrifuge ring's curved rim drawn, so that the capstones look like the big projects they are.
9. As a player, I want hulls in off-white thermal blankets and fittings in cool greys, so that the station looks like the ISS rather than a game board.
10. As a player, I want small label plates on modules, which I can hide in Settings, so that I can learn the parts and then enjoy the art.

### Behind the station

11. As a player in low Earth orbit, I want Earth filling the background, with oceans, land and cloud drifting past, so that I feel the station is in orbit.
12. As a player, I want the line between day and night to sweep across at Eclipse, with city lights on the night side, so that I see the night coming rather than read it.
13. As a player, I want the view to darken in Eclipse and the station's lights to come on, so that night feels different from day.
14. As a player in geostationary orbit, I want Earth as a whole, smaller disc that never moves, so that the orbit I chose looks different.
15. As a player, I want stars behind Earth's limb, so that the scene has depth.
16. As a player, I want the background dimmed under the station, so that the station and its warnings always stand out.
17. As a player, I want the grid to show only while I build, so that the scene isn't covered in lines.

### Things that move

18. As a player, I want solar panels to turn towards the sun and go dark in Eclipse, so that I see why my batteries matter.
19. As a player, I want radiators to glow brighter the more heat they dump, so that I see where my heat goes.
20. As a player, I want lab racks to blink while they work, so that I see which racks are running.
21. As a player, I want nothing to move only for decoration, so that every movement tells me something.

### Crew

22. As a player, I want each crew member drawn as a small figure in the module they're in, so that I see where my people are.
23. As a player, I want each figure's shoulder patch in their role's colour, so that I can find my scientists and engineers.
24. As a player, I want a crew member working a job to stand at the part being worked on, so that I see what they are doing.
25. As a player, I want spacewalkers to go out along the hull, as now, so that I see who is outside.
26. As a player, I want visitors and tourists in civilian colours, so that I tell guests from crew.
27. As a player, I want a module too full for figures to show a number, so that a crowded module stays readable.

### Spacecraft

28. As a player, I want each kind of spacecraft to have its own silhouette (crew capsule, cargo ship, module carrier, tourist craft), so that I know what has arrived.
29. As a player, I want a spacecraft to fly in from off screen to its docking port while it docks, so that an arrival is an event.
30. As a player, I want a spacecraft to fly off when it leaves, so that departures are seen too.
31. As a player, I want the docking fill to stay, so that I still see how long docking has left.

### Damage and wear

32. As a player, I want a fire to flicker red-orange inside its module, so that I see where it is burning.
33. As a player, I want smoke to fill a module with grey haze, so that I see where the air is bad.
34. As a player, I want a leak to vent a jet of white mist from the hole, so that I see where the air is going.
35. As a player, I want a debris strike to flash and leave a scorch mark until it's repaired, so that I see where I was hit.
36. As a player, I want Burnt out equipment blackened, so that I see what needs a Refit.
37. As a player, I want an Offline module's lights to go out and its hull to dim, so that I see it has stopped.
38. As a player, I want the red status rings kept, so that a warning reads when I'm zoomed out.
39. As a player, I want hulls and equipment to grow slightly grimy as they wear, and Service to clean them, so that the station ages with me.
40. As a player, I want the Wear overlay to stay the place to read wear exactly, so that the grime doesn't have to be precise.

### Readability

41. As a player, I want an overlay to switch the station to the schematic look, so that I read the networks as I do now.
42. As a player, I want the switch to crossfade in about 150 ms, so that I keep my place.
43. As a player whose system asks for reduced motion, I want the switch to be instant, so that the game respects my setting.
44. As a player, I want the network colours, the docking ports' pink, and yellow and red kept out of the art, so that colour always means what it means now.
45. As a player, I want text no smaller than now, so that the game stays readable.
46. As a player, I want zoomed-out views to show only silhouettes, colours and warning rings, so that a big station stays readable.
47. As a player, I want middle zoom to show module detail, equipment and crew, so that I see the station working.
48. As a player, I want zoomed-in views to show panel lines, window glow and rack lights, so that close up rewards a look.
49. As a player placing a part, I want its preview drawn as a schematic outline with the grid showing, so that what's planned reads apart from what's built.
50. As a player, I want a place a part can't go to keep today's warning colour, so that refusals look the same.

### Settings and panels

51. As a player, I want a Look setting with Illustrated and Schematic, so that I can keep the blueprint if I prefer it.
52. As a player on a slow machine, I want the Schematic look to cost what it does now, so that the game still runs smoothly.
53. As a player, I want the panels to keep their monospaced blueprint style with a slightly translucent dark-glass background, so that the station shows through.
54. As a player, I want the panels' corners and borders to match the illustration's steel, so that the screen looks like one game.
55. As a player, I want the panels' layout, text and sizes unchanged, so that nothing I've learnt moves.

### Content and upkeep

56. As a designer adding a module, I want its illustration to come from its size, role and ports, so that I add no art.
57. As a designer, I want content-rules.md to have a look rule checked by the content tests, so that a new part can't ship without a look.
58. As a designer, I want a test that checks every hull and decoration colour against the reserved colours, so that the art can't erode readability.
59. As a developer, I want a large illustrated station to draw within the frame budget, so that the late game stays smooth.

## Implementation Decisions

- **Two looks, one station drawing.** The current schematic drawing stays as it is and becomes the **Schematic** look. The **Illustrated** look is a second drawing of the same station, chosen by the Look setting and replaced by the schematic whenever an overlay is on. Building previews and the grid are drawn the same in both.
- **Looks are pure data first, Pixi second.** Following the equipment look (#107), a pure module (no Pixi) answers what each part looks like: a module's silhouette, its details (window ports, rack bay, tanks, lattice, glazing, collar ring, curved rim) and its colours from its kind, size, role and ports; equipment's shape and animated state from its role and readings (panel angle and darkness, radiator glow, rack blinking, wear grime, burnt out). The Pixi drawing reads those answers. New parts doing an existing job are drawn with no change.
- **A content look rule.** content-rules.md gains a rule: every module and piece of equipment has a look, from its kind or role, and no look uses a reserved colour. content.test.ts checks it.
- **Reserved colours are one list.** The network colours, the docking ports' pink, the warning yellow and red, and the placement preview colours become one exported list in the palette. Hardware colours (off-white blanket, cool greys, dark steel, glass) are a second list, checked against the first by a minimum colour distance, as R4 did for gold.
- **The background is a function of the clock and orbit.** What's behind the station comes from the orbit (low Earth orbit: Earth fills the view and drifts; geostationary: a whole, smaller disc that doesn't move) and the place in the orbit (day, the terminator's sweep, Eclipse with city lights). It's drawn as a layer under the station, dimmed, and rebuilt only when the camera or the orbit phase moves far enough to show.
- **Motion from readings, not timers.** Panel angle follows the sun's direction in the orbit; panel darkness follows Eclipse; radiator glow follows the heat each rejects; rack blinking follows whether the rack is powered and tended; crew positions follow the crew records and the job queue; spacecraft positions follow docking progress. No animation changes the simulation, so the game stays deterministic.
- **Crew figures.** One figure per crew record, placed in their module's interior, or at a job's part while working it. Patches use role colours chosen clear of the reserved list. Visitors and tourists use a civilian colour. A module whose interior can't fit its figures shows a count.
- **Spacecraft.** Each kind's silhouette comes from its vehicle. While docking, the craft travels from off screen to its docking port in step with the docking fill; it flies off on departure.
- **Damage.** Fire, smoke, leaks, strike scorch marks, Burnt out and Offline each have a drawing in the warning colours, layered over the illustration, from the station's existing state. The red status rings stay.
- **Detail by zoom.** Three detail levels chosen from the camera's zoom: silhouettes, colours and rings; module detail, equipment and crew; fine detail. Each level is cached until what it shows changes (the existing draw key, #228, extended).
- **Overlay crossfade.** About 150 ms between the two looks when an overlay turns on or off; instant when the system asks for reduced motion.
- **Settings.** Look (Illustrated or Schematic) and Show labels, both kept in browser storage like the other settings. Neither is part of a save.
- **Panels.** A translucent dark-glass background and steel-coloured corners and borders in the stylesheet. No layout, text or size changes.
- **Glossary.** **Look** is added, naming its two choices, **Illustrated** and **Schematic**.

## Testing Decisions

- A good test checks what the player sees or what the data promises, not how it's drawn: "a Lab's look has a rack bay", "no hardware colour is within the minimum distance of a reserved colour", "an overlay shows the schematic", not which Pixi calls ran.
- **The pure look module** is tested like `equipmentLook.test.ts`: every module kind and equipment role has a look; animated state follows readings (a panel is dark in Eclipse, a radiator dumping more heat glows brighter, a burnt-out part is blackened, a serviced part is clean).
- **content.test.ts** gains the look rule, so a new part without a look, or with a reserved colour, fails CI.
- **The background** is tested as a pure function of orbit and clock: Earth fills the view in low Earth orbit and is a disc in geostationary orbit; the terminator moves with the orbit phase; Eclipse is dark.
- **Crew placement** is tested against crew records and the job queue: one figure per crew member, at the job's part while working it, a count when a module overflows.
- **The pixel browser test** (`e2e/pixels.spec.ts`) gains checks that the Illustrated look draws Earth behind the station, that an overlay brings back the schematic, and that the Look setting keeps the schematic.
- **The performance benchmark** (#181) gains a large illustrated station, drawn within the frame budget at each zoom level.

## Out of Scope

- Sound and music: designed separately, later.
- 3D: deferred, as in Player and structure.
- Walking crew: crew stay counts in modules, shown as placed figures.
- Changes to panel layout, text or sizes.
- The start screen and briefings beyond the panels' glass.
- Any change to the simulation or balance.

## Further Notes

- The schematic is kept, not replaced: it is the Look setting's second choice, the overlays' look, and the fallback for slow machines.
- Look references and what each teaches are in design.md under Look.
- A game engine discussion follows this spec; its outcome may change how the drawing is built, but not what the player sees.
