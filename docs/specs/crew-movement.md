# Crew movement

_Status: #384 to #390 and #395 built and checked as a whole, with only the laptop's drawing speed (#391) still to measure ([issue #383](https://github.com/rhysiboy-jpg/station/issues/383)). From the crew movement design session (2026-12-27). Vocabulary follows GLOSSARY.md._

## Problem Statement

The crew look like stickers. They drift by about half a pixel, their arms and legs never move, and someone called to a **Job** in another **Module** vanishes from one room and appears in the next. In a detailed picture where fans turn, racks blink and ships fly in, the people are the stillest thing aboard.

## Solution

People float, work and get about as crews do in microgravity. They sway and look around, work with their hands at **Equipment** that's running, push off and glide across their room, and travel through the **Station** when the game sends them somewhere. Spacewalkers leave by the **Airlock** and go hand over hand along the hull. New crew come out of their spacecraft.

It's a picture of what the simulation already says. Nobody's movement changes a rule, a reading or how long a **Job** takes.

## User Stories

### In their room

1. As a player, I want crew to move their arms, legs and heads as they float, so that they look alive.
2. As a player, I want crew to push off, glide and catch themselves, so that I can see there's no gravity.
3. As a player, I want a scientist to work at a lab rack only while it's running and tended, so that I can trust what I see.
4. As a player, I want someone on a **Job** to use their hands at the part being worked on, so that I can see which part it is.
5. As a player, I want crew with nothing to do to float, look around and move about their room, so that rest looks different from work.
6. As a player, I want off-duty crew in a **Habitat** to take turns in its sleeping bags, so that it looks lived in.
7. As a player, I want crew in a room with a working **Exercise kit** to take turns on it, so that I can see it's in use.
8. As a player, I want crew never to stop on top of **Equipment** or each other, so that I can still read the room.
9. As a player, I want crew in the **Centrifuge ring** to rest in its beds, so that I can see it has gravity.

### Through the station

10. As a player, I want to see crew travel to a **Job** in another **Module**, so that I know who went where.
11. As a player, I want crew I've moved to go there through the doorways, so that my order visibly happens.
12. As a player, I want crew to change **Module** only when the game moves them, so that the picture agrees with the **Headcount**.
13. As a player, I want nobody to pass through a closed **Hatch**, a wall or a **Truss**, so that sealing a **Leak** looks sealed.
14. As a player at 10×, I want crew to hurry, so that they arrive within a couple of seconds.
15. As a player who loads a game, undoes a change or uses Skip to next, I want everyone in place at once, so that I don't watch a rush.

### Outside

16. As a player, I want spacewalkers to come out of the **Airlock** the **Spacewalk** uses, so that I can see why its distance matters.
17. As a player, I want them to go hand over hand along the hull, tethered, so that it looks like a real spacewalk.
18. As a player, I want them to use their tools at the **Hardpoint**, then go back in, so that I can tell working from travelling.

### Coming and going

19. As a player, I want new crew to float out of their spacecraft one at a time when they first leave it, so that an arrival feels like one.
20. As a player, I want crew going home to float into their spacecraft, so that I see them leave.
21. As a player, I want **Visitors** and tourists to come out and look around, so that hosting them shows.
22. As a player, I want them back in their spacecraft before it leaves, so that nobody looks left behind.

### Trouble

23. As a player, I want crew to hurry to a **Fire** and to shelter, so that I can feel it's urgent.
24. As a player, I want crew to keep away from flames, and to stay by the door in smoke or bad air, so that I spot trouble at a glance.
25. As a player, I want nobody shown hurt, so that the game keeps its tone.

### Comfort and speed

26. As a player, I want everyone to stop when I pause, so that a paused game is still.
27. As a player who has asked for reduced motion, I want everyone still, and to change rooms by a quick fade, so that I can follow without movement.
28. As a player on a laptop with integrated graphics, I want the game to run as smoothly as before.
29. As a player using a screen reader, I want nothing to be told by movement alone.

## Implementation Decisions

- **Movement belongs to the drawing.** The simulation doesn't know about it, saves don't hold it, and it never draws from the simulation's random numbers.
- **Two parts.** What exists works out where each person belongs now, from the headcounts and **Jobs**. A new part, pure and with no drawing in it, keeps each person from one moment to the next and works out where they are, which way they face and what their limbs are doing.
- **People outlast a redraw.** The station's picture is made again whenever something changes. The crew get a layer and memory of their own, so that nobody jumps.
- **Who is who.** In the **Campaign** each person is followed by their crew record. The **Sandbox** has none, so there whoever is nearest of those missing takes the new place.
- **Spots.** Each room has places to work, sleep, exercise and float, worked out from its fittings as crew places are today. Someone goes to a spot only if it's free, and holds it from when they set off.
- **Ways through.** Paths are found over the floor of joined **Pressurised** modules, through their doorways, past open hatches only, and kept until the layout or a hatch changes. In a tight gap a person may brush past fittings, but never through a wall.
- **If there's no way through**, such as when a hatch closes behind someone, they fade from one place to the other.
- **Glide.** Push off with the legs, coast head first at a steady speed, turn to face the spot and stop with the hands. At 1× a person crosses a **Module** in about four seconds.
- **With nowhere else to float to**, in a room of one cell or a full one, people turn a little and settle another way where they are.
- **At faster speeds** people quicken, and any trip ends within about two seconds. Movement in a room stays at its natural pace, as flames do, so nothing races.
- **A Job starts when the simulation says**, even if its worker is still on the way.
- **Working at a rack** needs it powered, running and tended. This comes from the simulation's own readings, not from rules restated in the drawing.
- **Sleep and exercise are for show.** At most half the off-duty crew in a room sleep at once, and one person uses an Exercise kit at a time. Neither changes **Fatigue** or crew time.
- **Spacewalks** use the airlock the simulation says. The pair follow the outline of the hulls and trusses. They pass over external equipment that's in the way.
- **Leaving.** A spacecraft leaves when it does now. Whoever is going home sets off early enough to reach it where the game knows in advance who they are, such as during a **Handover**. Otherwise they hurry, and fade at the port if time runs out.
- **Visitors are the one exception to the headcounts.** They stay counted in their own spacecraft, which still shows its number, but are drawn in the module it's docked to. Where they don't all fit, the rest stay aboard. They don't come out while that module is **Offline**, on fire, short of air or behind a closed hatch.
- **In smoke or bad air**, crew stay near the doorway and stop moving about. On fire, spots near the flames aren't used, except by whoever is fighting it.
- **The ring** has gravity, so nobody floats there: they rest in its beds and stir a little. They come and go through its hub.
- **Where it shows:** the **Illustrated** look, at the zooms where crew are drawn today. Schematic, overlays, the title screen, saved-game pictures and Camera mode are unchanged.
- **Only people on screen are drawn**, and limbs are moved as ready-made pieces instead of being drawn again each frame.
- **This replaces two rules** in the design: crew "placed, not walking", and crew drifting "slightly". Movement still carries information. Drifting about a room is decoration, as the drift was.

## Testing Decisions

Good tests check where people are and whether that agrees with the station, not how the limbs are drawn.

- **The main seam is the new pure part**: given a station, the people before and the time, it gives everyone's place and pose. No browser is needed. The existing tests of crew places are its model.
- **Rules that must hold at every moment of a run**: nobody is in a wall; nobody passes a closed hatch; nobody at rest is over a fitting or another person; when everyone has arrived, each module holds its headcount; the same station and time give the same picture.
- **Speed**: every trip ends in time at each game speed.
- **Stillness**: paused or with reduced motion, nothing changes from one moment to the next.
- **The simulation is untouched**: a run's result is the same with and without anyone looking.
- **Browser tests**: someone called to another room arrives there; a paused game draws nothing.
- **Cost**: the benchmark is run before and after, in the container for each ticket and on a laptop on battery at the end.

## Out of Scope

- New rules: travel time, shifts, needs, moods or relationships.
- Clicking on a person, or giving orders to one.
- Names, portraits and speech.
- Crew in Schematic, on the title screen, or inside modules in Camera mode.
- New sounds.

## Further Notes

- [The chosen mock-up](crew-movement/chosen.gif) shows the range of movement: hands at work, gliding about a room, and one person travelling to a **Job**. It sets the direction, not the exact poses or timing.
- Two milder versions were mocked up and not chosen: alive but staying put, and moving only within a room.
- The gap between the **Greenhouse**'s planters by its door is narrower than a person, which is why people may brush past fittings.
