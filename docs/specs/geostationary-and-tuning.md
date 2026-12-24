# Spec: Easy and Hard tuning, and geostationary orbit

_Status: built: the tuning pass (#244: Easy, Standard and Hard in the campaign) and geostationary orbit (#245; see design.md). As tuned, launches cost twice as much rather than 3 times, and radiators reject four fifths rather than two thirds. From the chapter 6 design session (2026-12-18): decisions in [design.md](../design.md#chapter-6-and-after-design-session-2026-12-18). Follows [chapter 6](chapter-6-self-sufficient.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Easy and Hard exist ([ADR 0006](../adr/0006-difficulty-decides-what-offline-modules-cut.md)), but the campaign has only ever been balanced and proven on Standard. Nobody knows whether Easy is comfortably winnable or whether Hard can be won at all.

Every campaign is also in low Earth orbit. The design promises starting orbits that change the economy, but a finished campaign leads to nothing new.

## Solution

**The tuning pass:** once chapter 6 is in, the autopilot plays the whole campaign on Easy and Hard on the three seeds, and the numbers each difficulty scales are tuned until:
- Easy is won with a wide margin;
- Standard is unchanged;
- Hard is won by the autopilot on at least one of the three seeds.

**Geostationary orbit:** after a first **Campaign complete**, New campaign offers geostationary orbit. It has the same six chapters, with a different economy:
- launches cost twice as much (3 times before tuning), and windows come every 8 orbits;
- the campaign starts with twice the money;
- there is no **Eclipse**: constant sun means few batteries are needed, but radiators lose a fifth of their capacity to the sun's heat (a third before tuning);
- radiation makes **Fatigue** rise 1.5 times as fast;
- there are half as many **Debris strikes**;
- a new contract kind, the **Relay contract**, pays for keeping antenna downlink spare for a run of orbits.

## User Stories

### Tuning

1. As an Easy player, I want the campaign to be comfortably winnable, so that I can enjoy it without stress.
2. As a Hard player, I want the campaign to be hard but winnable, so that the challenge is fair.
3. As a Standard player, I want nothing to change.
4. As a developer, I want the autopilot to report each difficulty's pace and money per chapter in design.md, so that tuning is measured, not guessed.

### Geostationary

5. As a player who has completed a campaign, I want New campaign to offer geostationary orbit, so that there's something new to play.
6. As a player who hasn't completed one, I want geostationary shown as locked, with what opens it, so that I know it exists.
7. As a player in geostationary, I want launches to cost twice as much (3 times before tuning) and windows to come every 8 orbits, so that every launch is a bigger decision.
8. As a player in geostationary, I want twice the starting money, so that chapter 1 is still possible.
9. As a player in geostationary, I want no Eclipse, so that I need few batteries.
10. As a player in geostationary, I want radiators to lose a fifth of their capacity (a third before tuning), so that cooling is the new layout puzzle.
11. As a player in geostationary, I want Fatigue to rise 1.5 times as fast, so that rotations matter more.
12. As a player in geostationary, I want half as many Debris strikes.
13. As a player in geostationary, I want Relay contracts that pay for keeping antenna downlink spare for a run of orbits, so that antennas earn money in a new way.
14. As a player, I want the briefing of chapter 1 to say what's different in geostationary, so that I'm not surprised.
15. As a player, I want the HUD's orbit readout to show the orbit type, so that I always know where I am.
16. As a player, I want personal bests kept separately per orbit and difficulty.

## Implementation Decisions

- **Tuning:** the autopilot gains a difficulty parameter, and the slow tests run each of the three seeds on Easy and Hard as well as Standard (or a chosen subset, if that makes the run too long). The numbers each difficulty scales are tuned in the difficulty data only.
- **Orbits in data:** an orbit type carries its launch price multiplier, window interval, starting money multiplier, eclipse share, radiator multiplier, Fatigue multiplier and debris multiplier. Low Earth orbit is all ones and today's values. The campaign saves its orbit.
- **Relay contracts:** a new **Service contract** kind with a hold on spare antenna downlink, drawn only in geostationary.
- **Unlocking geostationary** reads a completed campaign from the bests store.
- **Content rules** for orbit types and Relay contracts in docs/content-rules.md, changed before the code.

## Testing Decisions

- **Simulation tests:** each orbit multiplier applied (launch prices and windows, eclipse, radiators, Fatigue, debris); Relay contracts drawn only in geostationary and judged by their hold; the orbit saved and loaded.
- **Autopilot:** Easy wins on all three seeds with a wide margin; Hard wins on at least one; Standard is unchanged. Geostationary Standard wins on at least one seed.
- **Browser test:** New campaign offers geostationary once a campaign is complete, and the HUD shows the orbit.

## Out of Scope

- Dawn-dusk sun-synchronous orbit, lunar orbit and Lagrange points.
- Orbit-specific chapters or milestones.
