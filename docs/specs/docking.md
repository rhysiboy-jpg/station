# Spec: docking ports and visiting spacecraft

_Status: built ([issue #52](https://github.com/rhysiboy-jpg/station/issues/52): #53 to #57). Questions for the next playtest are in [the checklist](../playtest.md#8-docking-ports-and-visiting-spacecraft-20-minutes). Follows the [first campaign build](campaign-first-build.md), from the second campaign playtest (2026-12-01). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md); the design is in [design.md](../design.md#campaign)._

## Problem Statement

In the campaign, launches arrive straight into the cargo hold, so a supply run never touches the station's layout. Escape vehicles take up ordinary ports, the same ports modules join at, so there's nothing special about where spacecraft go. Growing the crew means a second escape vehicle for good, and crew never change over. In the playtest I wanted the supply ship to come to the station and ask which port to use. I also wanted ports to be something I plan around, the way real stations have a few docking ports that every visiting spacecraft competes for.

## Solution

The campaign starts from a **Docking hub** instead of the core node. Its east and west sides are **Docking ports**, for spacecraft only; its north and south are ordinary **Ports** for modules. The escape vehicle sits at the west docking port; the east one is free.

A cargo launch now arrives as a **Cargo ship** that asks, in a pop-up, which free docking port to use. It docks there, and crew **Unload** it as a job, moving its equipment into the cargo hold (supplies are usable as soon as it docks). It then leaves, freeing the port. If no docking port is free it waits in orbit, cargo safe. The launch planner warns when it won't have a port, and a docked ship can be sent home early to free one.

Crew capsules seat 4. When one arrives, a pop-up asks:
- whether to keep the old escape vehicle (more seats, one more port used);
- whether to send it home empty (port freed);
- or, for a **Crew rotation**, whether the old crew should go home in it after a handover.

A **Docking node** unlock in chapter 2 adds two more docking ports. The ordinary core node can be ordered from chapter 1 as a junction to branch the station.

## User Stories

### The docking hub and two kinds of port

1. As a player, I want the campaign to start from a docking hub whose east and west ports are docking ports, so that where spacecraft go is part of the layout.
2. As a player, I want docking ports to be drawn differently from module ports, so that I can tell them apart at a glance.
3. As a player, I want spacecraft (escape vehicles, crew capsules, cargo ships) to dock only at docking ports, so that docking ports are a resource I plan around.
4. As a player, I want modules to join only at module ports, so that a module can never block a docking port.
5. As a player, I want the starting layout to be: escape vehicle at the west docking port, truss to the north with solar panels and a radiator, habitat to the south and the life support module below it, and the east docking port free, so that the first cargo ship has somewhere to go.
6. As a player, I want the starting station to still hold its crew safely through eclipse, so that the change of layout costs nothing at the start.
7. As a player, I want to order an ordinary core node from chapter 1, with four module ports, so that I can branch the station instead of growing in a line.
8. As a sandbox player, I want the core node to stay as it is (four ports for anything), so that free building is unchanged.

### Cargo ships

9. As a player, I want a cargo launch to arrive as a cargo ship that needs a docking port, so that supply runs use the layout.
10. As a player, I want a pop-up when a cargo ship arrives, listing the free docking ports and letting me pick one (or wait), so that I decide where it goes.
11. As a player, I want the pop-up to preview where the ship will sit, so that I see what I'm choosing.
12. As a player, I want a cargo ship to dock itself over a short time at the port I pick, so that arrival takes a moment but no crew.
13. As a player, I want food and water to be usable as soon as the ship docks, so that a supply run never arrives too late to save the crew.
14. As a player, I want unloading the ship's equipment into the cargo hold to be a crew job taking time by mass, so that a supply run costs crew time like other work.
15. As a player, I want a cargo ship to leave once it's unloaded, freeing its port, so that ports come back.
16. As a player, I want to send a docked cargo ship home early, with whatever isn't yet unloaded going back with it, so that I can always free a port.
17. As a player, I want a cargo ship with no free docking port to wait in orbit as long as it needs to, keeping its cargo, so that a full station costs time, not cargo.
18. As a player, I want the Launches button to show a badge while a ship waits in orbit, so that I notice.
19. As a player, I want the launch planner to show how many docking ports will be free when the launch arrives, and to warn me if none will be, so that I plan ahead.

### Crew capsules, escape vehicles and rotation

20. As a player, I want crew capsules to seat 4, as Crew Dragon does, so that a station can grow without filling every docking port.
21. As a player, I want a crew capsule to dock at a docking port I pick, with the same pop-up as cargo ships, so that every spacecraft works the same way.
22. As a player, when a crew capsule has docked, I want a pop-up asking whether to keep the old escape vehicle or send it home empty, so that I choose between seats and a free port.
23. As a player, I want to order a crew rotation: a capsule with replacement crew, so that the crew can change over.
24. As a player, when a rotation capsule docks, I want a handover of a short time, after which the old crew leave in the old escape vehicle and the new capsule becomes the escape vehicle, so that rotation costs one spare docking port only briefly.
25. As a player, I want the pop-up for a rotation to say who's leaving, when, and which port will be freed, so that it's clear.
26. As a player, I want a crew launch to be refused when ordered if the crew would outnumber beds or seats, counting what each decision would leave, so that the station is always evacuable.
27. As a player, I want a crew capsule to keep its small cargo allowance, so that a crew launch can bring urgent supplies without a separate cargo ship.

### The docking node

28. As a player, I want a docking node unlock in chapter 2: a small module with two docking ports and two module ports, so that I can add docking ports when I need them.
29. As a player, I want the docking node to join at a module port like any module, so that where I put it is a layout choice.

### Decisions and readability

30. As a player, I want every docking decision (which port, keep or send home, rotation) in a clear pop-up that pauses nothing but waits for me, so that I never miss it.
31. As a player, I want docked spacecraft drawn as spacecraft (escape vehicles, cargo ships), so that I can see what's at each port.
32. As a player, I want the inspector on a docked cargo ship to show its cargo, unloading progress and a "Send home" button, so that I can manage it from the station.
33. As a player, I want news when a cargo ship arrives, docks, is unloaded and leaves, and when a crew rotation finishes, so that the ticker tells the story.

## Implementation Decisions

- **Still one seam: the simulation core.** New commands go through `applyCommand`:
  - dock a spacecraft at a docking port;
  - send a cargo ship home;
  - keep or send home an old escape vehicle;
  - order a rotation, as a crew launch flagged as rotation.

  New state is read through the campaign reader: docked cargo ships and their cargo, ships waiting in orbit, pending decisions, and free docking ports.
- **Docking keeps external equipment (#213).** A module or spacecraft can't dock in a cell that external equipment hangs in, or that a queued install will hang it in: the dock is refused with a reason and the spot isn't offered. The sandbox's placement knocks the equipment off instead, but in the campaign it was bought and would be lost. An install whose hardpoint is blocked or taken by the time it runs goes back to the hold.
- **Port kinds.** A port definition gains a kind: module (the default) or docking. Placement checks match kinds: a spacecraft needs a free docking port, and a module needs a free module port. A docking port joins the networks like any connection, so a docked spacecraft can draw power and pass air, as today's escape vehicle does.
- **New module types.**
  - The **Docking hub** (1×1): docking ports east and west, module ports north and south. It is campaign only and never ordered.
  - The **Docking node** (1×1): two docking ports and two module ports, behind a chapter 2 unlock.
  - The **Cargo ship** (1×1, pressurised so crew can go in to unload): a spacecraft like the escape vehicle, never built by hand.
  - The escape vehicle's port becomes a docking port.
- **Spacecraft arrivals.** Today a module arrival waits in the dock queue for a port. A launch's cargo will now arrive as a cargo ship arrival in the same queue, and a crew launch as a crew capsule arrival. The dock command takes a docking port for spacecraft. Food and water move to the hold when the ship docks, and equipment moves on unloading.
- **Unloading** is a new inside job kind, with a duration in proportion to the ship's equipment mass (data), worked by crew who can reach the ship. When it finishes, the ship's equipment goes to the hold, and the ship leaves after a short delay, with news.
- **Send home** removes a docked cargo ship. Equipment not yet unloaded is lost (not refunded); food and water were already unloaded on docking.
- **Waiting in orbit** is the dock queue: an arrival with no free docking port simply waits. The planner counts free docking ports at the arrival time, allowing for docked cargo ships due to leave, and warns.
- **Crew capsules seat 4.** On docking, a crew arrival creates a pending decision:
  - for a growth capsule: keep the old escape vehicle, or send it home empty (seats then drop to the capsule's);
  - for a rotation capsule: a handover of a quarter orbit, then the old crew (the same number as arrive) leave in the escape vehicle the player picks, which frees its port.

  The crew cap check at ordering uses the seats each decision would leave, and refuses only if no decision would fit.
- **Pending decisions** are campaign state, saved, and shown by the UI as pop-ups. Until a decision is made, the default leaves things as they are (both vehicles kept), so the sim never stalls.
- **Starting layout and unlocks.** The campaign's starting layout moves as in story 5. The core node becomes orderable in the campaign from chapter 1, behind no unlock. The docking node unlock comes with chapter 2. Content rules extend to port kinds and the new types.
- **Saves.** The format version stays at 4 if older campaigns can load with every existing port treated as a module port. A campaign started before this keeps its core node layout. Its escape vehicle's port is re-read as a docking port, so its existing vehicle stays valid.
- **UI.**
  - A docking pop-up lists free docking ports and previews the one you hover; the existing placement preview is reused.
  - A decision pop-up handles keep, send home and rotation.
  - Docking ports get their own look (a ringed port), and spacecraft are drawn as spacecraft.
  - The inspector shows a docked cargo ship's cargo and progress, with a Send home button.
  - The planner shows free docking ports at arrival.

## Testing Decisions

- Good tests drive the simulation core's public interface (commands in, ticks, campaign state out), never its internals. Example: "a cargo ship docked at the east docking port moves its food to the hold at once, its equipment after an unload job, and leaves, freeing the port".
- Tested in the core, test-first:
  - **Ports:** port kinds in placement (spacecraft only at docking ports, modules only at module ports); the hub's starting layout holding through eclipse with no warnings.
  - **Cargo ships:** arrival as a ship; docking at a chosen docking port; food and water on docking; unloading as a job by mass; leaving after unloading; send home losing what's left; waiting in orbit with no free port; the planner's free-port count and warning.
  - **Crew:** crew capsules seating 4; the keep and send-home decision; rotation's handover and departure; the crew cap at ordering under each choice.
  - **Unlocks and saves:** the docking node unlock and its ports; the core node orderable in chapter 1; save round-trips, and older campaigns loading.
- Content rules: port kinds on every module type; spacecraft types never in the build palette; the hub never orderable.
- The campaign winnable test is updated for the new layout, docking each cargo ship and deciding each crew arrival, and its pace is recorded again.
- Browser tests (more than smoke tests, as asked):
  - the cargo ship pop-up: pick a port, dock, watch it unload, see it leave;
  - waiting when no port is free;
  - sending a ship home from the inspector;
  - each crew-arrival choice: keep, send home, rotation;
  - the planner's no-free-port warning.
- Prior art: the docking, crew and launches tests; the winnable test's autopilot; the e2e tests that import a prepared save.

## Out of Scope

- The robotic arm berthing modules or spacecraft.
- Docking failures, aborts and collisions (damage is chapter 3).
- Crew fatigue or long-stay effects that would make rotation necessary.
- Cargo ships taking rubbish away.
- Partners' vehicles.
- Other orbits' launch windows.
- Changing the sandbox.

## Further Notes

- From the second campaign playtest: "having a pop up asking me to dock the supply ship and asking which available port to use would be good", and the starting node's east and west reserved for spacecraft.
- Real reference: the ISS's docking ports (PMA, IDA) serve visiting vehicles, while modules berth at separate ports (CBM). Crew Dragon seats 4. Cargo Dragon and Cygnus stay a few weeks while crews unload them.
- Glossary terms to add when built: **Docking port**, **Docking hub**, **Docking node**, **Cargo ship**, **Unload**, **Crew rotation**, **Handover**. **Dock** widens to cover spacecraft.
- Decisions made here, for review:
  - food and water are usable on docking, and only equipment waits for unloading;
  - sending a ship home loses what isn't unloaded, with no refund;
  - the default while a decision waits is to keep both vehicles;
  - the handover lasts a quarter orbit.
