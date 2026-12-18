# Spec: scrubbed launches

_Status: built ([#234](https://github.com/rhysiboy-jpg/station/issues/234)). From the chapter 6 design session (2026-12-18): decisions in [design.md](../design.md#chapter-6-and-after-design-session-2026-12-18). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Every **Launch** lifts off on time. A booked launch always lands at its **Launch window**, so a player who books with no slack never pays for it. Real launches slip for weather and faults all the time, and planning around that is part of running a station. The design deferred "launch delays and weather" until now.

## Solution

From chapter 2, a launch can be scrubbed by weather or a technical fault. It then flies at the next window instead, with news giving the reason. Nothing is lost: no money, no cargo, no crew.

How often depends on the **Difficulty**:
- never on Easy;
- 10% of launches on Standard;
- 20% on Hard.

A launch is never scrubbed twice in a row, and never during a **Launch stand-down**. Contract deadlines are not extended, so a player who books with a margin is safe.

## User Stories

1. As a player, I want a launch to be scrubbed sometimes, so that leaving a margin matters.
2. As a player, I want a **Scrubbed launch** to fly at the next window with everything it carried, so that it costs time and nothing else.
3. As a player, I want the news to say why it was scrubbed (weather at the launch site, or a fault found in checks), so that it feels real.
4. As a player, I want the launch timeline and the arrival notice to move to the new window, so that I can see the new arrival time.
5. As a player, I want a launch never to be scrubbed twice in a row, so that a delay is never more than one window.
6. As an Easy player, I want no scrubs.
7. As a Hard player, I want scrubs twice as often as on Standard.
8. As a player in chapter 1, I want no scrubs, so that the first launch always comes on time.
9. As a player, I want scrubs to come from the campaign's seed, so that a campaign plays the same way when replayed.
10. As a player whose contract deadline falls between the planned and the new arrival, I want the deadline to stand, so that the risk is mine to plan for.
11. As a player, I want the launch planner to mention that launches can slip a window, the first time I book one in chapter 2, so that the rule is explained before it bites.
12. As a player during a **Launch stand-down** or an **Escalation**, I want no scrubs on top of the grounding.
13. As a player in chapter 6, I want a scrubbed supplies launch to reset the self-sufficient run when it finally lifts off, not when it was first due.
14. As a player loading an older save, I want launches already booked to keep their windows.

## Implementation Decisions

- **Seams:** the simulation's public interface (launch commands, ticks, the launch timeline reading, news, saves).
- **Odds in data** per difficulty (0, 10%, 20%), with the first chapter that scrubs. A scrub is decided at the launch's window from the campaign's seed, on a generator of its own so it doesn't shift other seeded events.
- **A launch carries a scrubbed flag** once scrubbed, so it can't be scrubbed again, and is saved.
- **Reasons in data** (weather or a fault, a few texts each), picked from the seed.
- **Content rule** in docs/content-rules.md, changed before the code.

## Testing Decisions

- **Simulation tests:** odds per difficulty over many seeds; never in chapter 1; never twice; nothing lost; the timeline reading moves; never during a stand-down or Escalation; deterministic per seed; old saves.
- **Autopilot:** the slow playthrough still wins on the three seeds; its pace in design.md is re-measured.
- **Browser test:** a crafted save with a launch due to be scrubbed shows the news and the moved arrival.

## Out of Scope

- Losing a launch (a failure that destroys cargo).
- Weather forecasts or the player choosing to hold a launch.
- Delays of more than one window.
