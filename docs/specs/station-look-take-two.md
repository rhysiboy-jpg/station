# Spec: The station look, take two

_Status: built, and [measured on a laptop](../../bench/baseline.md#341-the-station-look-take-two-against-the-look-it-replaces) ([issue #326](https://github.com/rhysiboy-jpg/station/issues/326)). From the visuals and station design session (2026-12-24). It replaces the Illustrated look's drawing style from #266; the Schematic look and the overlays stay as they are. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The Illustrated look is accurate but hard to read and plain to look at. Every room has the same dark grey deck, so a Habitat and a Lab look alike until you read their codes. Fittings are tiny. The brightest things on screen are ports, docking rings and radiators, not the station. Modules are named by codes such as HAB and LSS, which a new player has to learn. Several fittings also make no sense in microgravity: a round table with seats, beds with pillows, a waiting bench, and names painted on a "floor".

## Solution

The station keeps its top-down view and its grid, and is redrawn as **chunky real hardware**: medium dark outlines, low walls that show a little of their face, clear shadows, and fewer, bigger objects. Each kind of room has its own colour, and a picture badge on its hull instead of a code. Crew are drawn as adults with true-to-life proportions, floating. The station is the brightest thing on screen: strong sun by day, glowing rooms in **Eclipse**. A new player can tell what each part is at a glance, and nothing relies on colour alone.

## User Stories

### Telling parts apart

1. As a new player, I want each kind of module to have its own room colour, so that I can tell a Habitat from a Lab at a glance.
2. As a player who sees colour differently, I want a picture badge on every module as well, so that I never rely on colour alone.
3. As a new player, I want badges instead of codes such as HAB, so that I don't have to learn abbreviations.
4. As a player, I want a module's full name when I point at it or select it, so that I can check what it is.
5. As a player, I want a setting that keeps names always on, so that I can have them if I prefer.
6. As a player, I want a few big, recognisable objects in each room, so that I can see what the room is for.
7. As a player, I want equipment drawn about twice as big where it fits, so that I can tell a battery from a water recycler.
8. As a player, I want hubs, nodes and corridors in plain grey, so that the working rooms stand out.
9. As a player, I want every slot, port and crew member uncovered, so that nice drawing never hides something I need to click.

### Light and depth

10. As a player, I want the station to be the brightest thing on screen, so that my eye goes to it first.
11. As a player, I want strong sun and clear shadows by day, so that the station has depth.
12. As a player, I want rooms to glow in Eclipse, so that night looks lived in.
13. As a player, I want low walls showing a little of their face, so that rooms look like places rather than boxes.
14. As a player, I want dark outlines round objects, crew and walls, so that they read against any room colour.

### Microgravity

15. As a player, I want everything outside the **Centrifuge ring** strapped, clipped or fixed to a wall, so that the station makes sense in orbit.
16. As a player, I want crew to float at any angle, so that I can see there is no floor.
17. As a player, I want sleeping bags fixed to the walls of a Habitat, so that crew sleep as they really do.
18. As a player, I want ordinary beds and pillows only in the Centrifuge ring, so that its partial gravity shows.

### Ports

19. As a player, I want ports to look like plain metal hatches while I play, so that they don't outshine the rooms.
20. As a player building, or choosing where a spacecraft docks, I want module ports and docking ports marked in their usual colours, so that I can see what joins where.

### Crew

21. As a player, I want crew drawn as adults with true-to-life proportions and no faces, so that they suit real hardware.
22. As a player, I want each crew member to keep their own skin and hair for as long as they're aboard, so that I can follow a person.
23. As a player, I want those looks picked at random, never from anything about the person, so that nothing is implied.
24. As a player, I want crew in blue-grey with a role patch that differs in shape and colour, so that I can tell scientists from engineers.
25. As a player, I want visitors in khaki with no patch, so that I can tell them from crew.
26. As a player, I want a crowded module to show the people who fit and a number for everyone inside, so that I still know how many there are.
27. As a player, I want spacewalkers in white suits, one of each pair with red stripes, so that I can tell the two apart, as on real spacewalks.
28. As a player, I want crew and tethered items to drift slightly, so that microgravity shows.
29. As a player, I want that drift to stop when the game is paused or my system asks for reduced motion, so that still means still.

### Spacecraft, damage and zoom

30. As a player, I want spacecraft in the same style, still as closed hulls, so that they belong with the station.
31. As a player, I want fire, smoke, leaks, scorch marks, wear and Offline modules to stay as clear as now on the new room colours, so that prettier rooms never hide a warning.
32. As a player zoomed out, I want closed white roofs with a wide band in the room's colour and the same badge, so that a big station stays readable.

### Building

33. As a player, I want a small picture of each module and piece of equipment in the build menu, so that I recognise it on the station.
34. As a player, I want its name and a few words on what it does beside the picture, so that I can choose without looking anything up.

### Settings and upkeep

35. As a player, I want one Illustrated look, with Schematic as the other choice, so that Settings stays simple.
36. As a player, I want the new look to run no slower than today's, so that late stations stay smooth.
37. As a designer adding a module, I want its look to come from its data, so that I add no image files.
38. As a designer, I want tests to refuse a part with no badge, no room colour or no description, so that a new part can't ship half drawn.

## Implementation Decisions

- **It replaces the Illustrated look.** There is no third choice in Settings. Schematic, the overlays, building previews and Earth are unchanged.
- **Drawn in code, from data.** No image files. The pure look data says what a module or piece of equipment looks like; the drawing only reads it.
- **The style's numbers**, from the mock-up at 150 pixels a cell, to be scaled to the game's 48: outline 2.6 in `#1b212a`; wall 15, with 22 of its face showing; corner radius 20; objects raised 8; shadow 42% black.
- **Room colours**, from the mock-ups:

  | Room | Colour |
  |---|---|
  | Habitat, Centrifuge ring | `#b88d68` warm tan |
  | Lab | `#c3cbce` pale white |
  | Life support | `#64747a` slate |
  | Greenhouse | `#55684f` green |
  | Workshop | `#8d6257` clay |
  | Spaceport | `#6b6485` plum |
  | Airlock | `#474f5a` dark grey |
  | Expandable | `#cfc4a4` cream fabric |
  | Core node, Docking hub, Docking node, Corridor, Spin hub | `#8b8f94` grey |
  | Control centre (a closed cabinet) | `#434b55` dark steel |

  All of them pass the reserved-colour rule. Life support and Spaceport are too alike (21 apart in RGB), so the plum is moved until the two are at least 40 apart.
- **Module badges.** One picture for each kind: moon (Habitat), flask (Lab), fan (Life support), leaf (Greenhouse), wrench (Workshop), ship (Spaceport), helmet (Airlock), and so on, on a pale plate at the hull's corner. The Centrifuge ring and Spin hub have different badges. The Truss segment and Docking node, which weren't mocked up, need one each.
- **Names.** Show labels becomes "Always show names", off by default. No name is painted on a deck.
- **Ports.** Hatches by default. The blue port marks and pink docking rings show while a build tool is in hand or a docking port is being chosen. A docking port still pulses while a spacecraft waits for one.
- **Nothing covers what matters.** Slots, ports and crew places are set out first and fittings go round them, as the interior layout does now.
- **Crew looks.** Each crew member's skin and hair come from the campaign's seed and their crew record's id, worked out by the drawing. This adds nothing to saves and never draws from the simulation's random numbers, so it can't change a game. The sandbox keeps no crew records, so there a person's look comes from their module and place, and can change when crew are moved.
- **Crew colours.** Skin, hair, clothes and suits obey the reserved-colour rule. One mocked-up skin tone (`#c98f5f`) falls just inside the limit and is nudged clear. The suit stripe is brick red (`#b5483c`), 82 from the warning red where the limit is 60. The blue-grey top is lightened until it reads on the grey corridor.
- **Drift is the one exception** to "nothing moves only for decoration". It is small and slow, runs in real time, and never moves a figure over a slot, port or another person. A paused game still draws nothing (#317).
- **Descriptions.** Each module and piece of equipment gains a short line saying what it does, held with its content and written in the glossary's words. The build menu shows it.
- **Speed.** Each zoom level's drawing is kept until what it shows changes, as now.

## Testing Decisions

- Tests check what a player sees or what the data promises, not which drawing calls ran.
- **The look data is the main seam**, as now: every module kind has a room colour, a badge and fittings; badges are all different; fittings stay inside the hull and clear of slots and doorways; only the Centrifuge ring has beds with pillows.
- **Content tests** refuse a part with no badge, room colour or description, or with a colour near a reserved one.
- **Crew placement** tests: a crew member keeps their look when moved in the campaign; those who fit are drawn, with a number when some don't; drift is nil when paused or with reduced motion.
- **Browser tests** check that names show on pointing and with the setting on, port marks show only while building or choosing a port, an overlay still brings back the schematic, and the build menu shows a picture and a description for each part.
- **The looks benchmark** compares before and after at each zoom level on a laptop with integrated graphics, on battery and plugged in.

## Out of Scope

- The other panels' style and small text, including the launch planner: their own design session comes next.
- Camera mode: its own spec, built after this.
- The Schematic look, the overlays, Earth and the sky.
- Any change to the simulation, balance or saves.
- Walking crew, faces and names for crew.

## Further Notes

- What the inspiration games taught: Space Haven and The Last Starship are both praised for atmosphere and ships that look lived in; the complaints are about small text and parts that are hard to tell apart.
