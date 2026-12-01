# Spec: docking playtest follow-ups

_Status: specced ([issue #65](https://github.com/rhysiboy-jpg/station/issues/65)). Follows the [docking spec](docking.md), from the docking playtest (2026-12-01): findings in [design.md](../design.md#docking-playtest-2026-12-01). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The docking playtest (2026-12-01) found the campaign mostly working, but hard to read and slow to get going:

- **Battery charge is hard to see.** The Power chip shows the power balance, while the battery's charge, which decides when modules shut down, is hidden in the detail.
- **Timed waits are invisible.** Docking, hook-up, unloading and the handover give no sense of how long is left.
- **Contracts give little feedback.** They show no visual progress, and their outcomes pass by in the ticker, easy to miss and without saying why one failed.
- **Pop-ups don't stop the clock.** A pop-up that asks for a decision appears while the game runs at 10×, so the situation changes before the player chooses.
- **The early board is thin.** Before the lab, it holds few contracts the station can meet and refreshes only every 4 orbits, so earning a module launch is a grind that risks disengagement.
- **Ports are hard to read.** Docking ports are hard to tell from module ports. Nothing shows which joints pass crew and air (a hatch between pressurised modules) and which don't (a truss joint), or which modules are airlocks.
- **Crew rotation has no reason to exist yet.** It appears in the planner, but nothing makes crew want to go home.
- **The sandbox lacks the new parts.** It has no docking node or escape vehicle, so docking layouts can't be tried freely, and a future version can't run disasters there.
- **Large stations don't fit.** There's no zoom, so they run off the screen.

## Solution

**Readable status:**
- The Power chip becomes the battery's charge gauge: the whole chip fills to the charge, with the shedding floors marked, and its number is the net gain or draw.
- Anything timed on a module (docking, hook-up, unloading, handover) fills the module with colour as it progresses, and its inspector shows the time left.

**Contracts:**
- Each running contract has a progress bar and a light per hold.
- An outcome arrives as a notice card saying what it paid or cost and, for a failure, why. A failure's card stays until dismissed.

**Decisions stop the clock.** A pop-up that needs a choice pauses the game, and the earlier speed returns after the choice or Later. A setting turns this off.

**A fuller board.** The board offers only contracts the station could meet with what it has or can order. It is topped up every orbit to at least 3, and shows at most one greyed "needs a lab" teaser.

**Ports and parts:**
- Docking ports are amber rings.
- A hatch between pressurised modules is drawn as a double line; a truss joint as a plain bar.
- Airlocks carry a mark.
- Free docking ports pulse while a spacecraft waits.
- Hovering any module, port or piece of equipment shows its key figures in words.

**Other changes:**
- Crew rotation is hidden in the planner until long-stay effects arrive.
- The sandbox gains the docking node and a placeable escape vehicle.
- The map zooms from 25% to 200%, with a fit-to-station key.

Contract variety (procedurally generated contracts) is a separate spec.

## User Stories

### Battery and power

1. As a player, I want the Power chip to fill to the battery's charge, so that I can see at a glance how close the station is to shedding.
2. As a player, I want the shedding floors marked on the chip, so that I know which tier goes next and when.
3. As a player, I want the chip's number to be the net gain or draw in kW, so that I can tell whether the battery is filling or emptying.
4. As a player, I want the chip to turn yellow below the first shedding floor and red below the last, so that the danger reads without numbers.
5. As a player, I want the Power detail to say how long until the next tier is shed at the current draw, so that I can act in time.
6. As a sandbox player, I want the same gauge, so that both modes read the same.

### Timed waits on a module

7. As a player, I want a docking module to fill with colour from its docking side as it docks, so that I can see how long is left.
8. As a player, I want the same fill for a hook-up, so that I know when its systems will join.
9. As a player, I want a cargo ship to fill as it's unloaded, so that I know when its port frees.
10. As a player, I want the new capsule to fill during a handover, so that I know when the old crew leave.
11. As a player, I want the percentage on the module's label, so that I can read it exactly.
12. As a player, I want the inspector to show the time left at the current speed, so that I can plan around it.

### Contracts

13. As a player, I want a progress bar on each running contract showing the time used against its length, so that I can see how long is left.
14. As a player, I want a light per hold (green when holding, red when broken, with how long it's been broken), so that I can see what's at risk.
15. As a player, I want a goal's progress shown as a fraction (for example 12 of 20 GB sent), so that I know how far there is to go.
16. As a player, I want an experiment's run shown as a bar with its quality, so that I can tell whether it will pass.
17. As a player, I want a notice card when a contract is met, saying what it paid, so that success feels earned.
18. As a player, I want a notice card when a contract fails, saying why and what it cost, so that I learn from it.
19. As a player, I want a failure card to stay until I dismiss it, so that I can't miss it at 10×.
20. As a player, I want outcome cards to link to the contract, so that I can see the details.
21. As a player, I want outcomes to still appear in the ticker and the news, so that the story stays in one place.

### Decisions stop the clock

22. As a player, I want the game to pause when the docking pop-up opens, so that I can choose a port without time passing.
23. As a player, I want the game to pause when a crew pop-up opens (keep or send home, or a rotation's vehicle), so that I can decide calmly.
24. As a player, I want the earlier speed to return after I choose or press Later, so that I don't have to set it again.
25. As a player, I want a "Pause for decisions" setting, on by default, so that I can turn it off once I know the game.
26. As a player, I want outcome notices not to pause the game, so that only real decisions stop the clock.

### The contract board

27. As a player, I want the board to offer only contracts the station could meet with what it has or can order, so that every offer is a real option.
28. As a player, I want the board topped up every orbit to at least 3 offers, so that I'm never left waiting for work.
29. As a player, I want at most one greyed "needs a lab" offer before I have a lab, so that I can see what the lab opens up.
30. As a player, I want the board's full refresh to keep its current pace, so that offers still change over time.
31. As a player, I want contracts I've just met to stay off the board as they do now, so that the same easy contract can't be farmed.

### Ports and parts

32. As a player, I want docking ports drawn as amber rings, so that I can tell them from module ports by colour as well as shape.
33. As a player, I want a hatch between two pressurised modules drawn as a double line, so that I can see where crew and air pass.
34. As a player, I want a truss joint drawn as a plain bar, so that I can see it carries no crew or air.
35. As a player, I want an airlock mark on modules crew can go outside from (the docking hub, the core node, the airlock module), so that I can plan spacewalks.
36. As a player, I want free docking ports to pulse while a spacecraft waits, so that I can see where it could go.
37. As a player, I want hovering a port to say its kind and what it joins (for example "Docking port · free" or "Hatch · habitat to life support module · crew, air, power, heat, data"), so that I don't have to guess.
38. As a player, I want hovering a module to show its key figures (temperature, power use, crew, air), so that I can inspect without opening the inspector.
39. As a player, I want hovering equipment to show what it does and its state (for example a radiator's heat removed, or a battery's charge), so that every part explains itself.
40. As a player, I want the hover readout to follow the overlay I'm viewing, leading with power figures under the power overlay, so that it answers the question I'm asking.
41. As a player, I want a module joined only through truss to say so on hover, so that the air warning is always one hover away.

### Crew rotation

42. As a player, I want crew rotation hidden in the planner until a later chapter adds long-stay effects, so that I'm not offered a choice with no reason.
43. As a player with an older save, I want a rotation already ordered to finish as it would have, so that nothing breaks.

### The sandbox

44. As a sandbox player, I want the docking node in the build palette, so that I can try docking layouts.
45. As a sandbox player, I want to place an escape vehicle at a docking port, so that I can test seats and docking ports freely.
46. As a sandbox player, I want escape vehicles' seats to cap crew in the sandbox as they do in the campaign once one is placed, so that the sandbox behaves the same.
47. As a sandbox player, I want a station with no escape vehicle to keep today's rules (no seat cap), so that free building is unchanged.

### Zoom

48. As a player, I want to zoom with the mouse wheel or a pinch, centred on the pointer, so that I can see a large station whole or a corner close up.
49. As a player, I want zoom limited to 25% to 200%, so that I can't get lost.
50. As a player, I want + and − keys to zoom, so that I can do it from the keyboard.
51. As a player, I want F to fit the whole station on screen, so that I can find it again.
52. As a player, I want labels and figures to fade below about 60%, so that a zoomed-out station stays readable as shapes and colours.
53. As a player, I want placement and hovering to keep working at any zoom, so that zoom never gets in the way.
54. As a player, I want the zoom kept across a reload, so that the view comes back as I left it.

## Implementation Decisions

- **Still one seam: the simulation core.** Everything the UI shows comes through readers in the core's public interface, so it can be tested there:
  - **Power:** charge, floors and time to the next shed come from the power reader, extended with the time-to-shed figure.
  - **Timed waits:** a reader for module progress lists, per module, the kind of wait (docking, hook-up, unloading or handover), its progress from 0 to 1, and the ticks left.
  - **Contract progress:** extended with the fraction of time used, each hold's state and how long it has been broken, and each goal's fraction.
  - **Contract outcomes:** recorded as campaign events, each with the contract, met or failed, the reason, and what it paid or cost. The UI turns them into notice cards and marks them seen. The news keeps carrying them.
  - **Part readout:** a new reader that takes a grid cell (and optionally an edge) and returns the part there (module, port or equipment) with its title and key figure lines in words. Ports report their kind and the resources their connection carries.
- **Board eligibility.** A contract is offered only if the station could meet it with what it has or can order. Contracts needing an experiment require a lab, joined or on its way. At most one ineligible contract is kept as a greyed teaser, marked as such. The board is topped up every orbit to at least the minimum; the full redraw keeps its interval. Board rules stay as data (content rule C2 extends to eligibility).
- **Connection kinds for drawing.** A connection between two pressurised modules is a hatch; one involving an unpressurised module is a truss joint; a docking port is drawn by its kind. These come from existing module data, with no new state.
- **Pause for decisions** is a view setting kept like Show hints. The pop-ups ask the main loop to pause and restore the earlier speed; the core is unaffected.
- **Rotation hidden:** the planner stops offering the rotation flag. The core keeps the rotation mechanics, and launches already flagged still run.
- **Sandbox parts:** the docking node loses its campaign-only flag. The escape vehicle becomes placeable in the sandbox at docking ports, though still never orderable in the campaign; the content rule for buildable parts changes to match. In the sandbox the seat cap applies only when at least one escape vehicle is placed.
- **Zoom** is a view concern: a camera scale with limits, pointer-centred zoom, key bindings, fit-to-station, and a label fade threshold, kept with the other view settings. Grid picking accounts for the scale.
- **Saves** keep format version 4. Outcome events are optional when loading; older saves load with none.

## Testing Decisions

- **What makes a good test:** it drives the public interface (commands in, ticks, readers out, or a real browser), never internals.
- **Core tests** (vitest, test-first where practical):
  - board eligibility and the per-orbit top-up, including the single lab teaser;
  - contract progress fractions, hold states and outcome events;
  - module progress for each wait kind;
  - the part readout for a module, a hatch, a truss joint, a docking port and a piece of equipment;
  - time to shed;
  - the docking node and escape vehicle in the sandbox, and the seat cap there;
  - a save round-trip with outcome events.
- **Browser tests** (Playwright):
  - the Power chip gauge and its colours;
  - contract bars and outcome cards (met and failed);
  - each decision pop-up pausing the game and restoring the speed, and the setting turning that off;
  - the board topping up;
  - hover readouts on a module, a port and equipment;
  - zoom by wheel and keys, and F fitting the station;
  - rotation not offered in the planner;
  - placing a docking node and an escape vehicle in the sandbox.
- **Canvas pixel tests** (as asked): at a fixed viewport, 100% zoom and a known camera, sample a few known pixels from page screenshots, with a colour tolerance:
  - a docking port's ring is amber;
  - a hatch and a truss joint differ;
  - a docking module's filled part has the fill colour, and its unfilled part doesn't, at about 50% progress;
  - the Power chip's fill reaches the charge.

  These need a small PNG decoding dev dependency and a helper that maps a grid cell to screen pixels. They should be few and sample centres of shapes, not edges, to stay robust.
- **Prior art:**
  - the docking, crew, contracts and power tests;
  - the e2e tests that import a prepared save;
  - the systems strip's e2e test for chips.

## Out of Scope

- Contract variety and procedurally generated contracts: their own spec, next.
- Fatigue, health and long-stay effects that would bring crew rotation back.
- Disasters and damage in the sandbox (the sandbox parts here prepare for them).
- Cargo ships in the sandbox.
- Animating crew or spacecraft movement.
- Changing the balance numbers beyond the board's eligibility and top-up.

## Further Notes

- **Sources:** the docking playtest findings and decisions are in the design doc's "Docking playtest (2026-12-01)" section. The questions were Q1–Q5 and Q9–Q14.
- **Glossary terms to add when built:**
  - **Hatch** (a connection between pressurised modules);
  - **Truss joint**;
  - **Part readout**;
  - **Outcome notice**.

  **Connection** gains these two kinds.
- **Decisions made here, for review:**
  - outcome cards are notices, not modal;
  - failures stay until dismissed;
  - the board top-up minimum is 3 per orbit;
  - one lab teaser at most;
  - zoom runs from 25% to 200%, with labels fading below 60%;
  - the sandbox seat cap applies only once an escape vehicle is placed.
