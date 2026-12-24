# Spec: chapter 5, "Breakthroughs"

_Status: built ([issue #170](https://github.com/rhysiboy-jpg/station/issues/170)). From the chapter 5 design session (2026-12-04): decisions in [design.md](../design.md#chapter-5-design-session-2026-12-04). Follows [chapter 3b](chapter-3b-wear-and-fire.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Once the station is through the **Launch stand-down**, chapter 4 is complete and nothing comes next. The station runs well, money piles up ($257M by the end of chapter 4), and **Public interest** sits near the top with no effort: the campaign autopilot reaches 100 by the end of chapter 3. Science is a sequence of separate contracts with no peak to aim for. **Breakthroughs** are named in the plan but not designed. Every crew member is interchangeable, so a crew launch is only a headcount. And the station's **Sponsors** live in no wider world: who the station works for has no consequence beyond one sponsor's **Standing**.

A player who has kept the station running through chapter 4 has nothing left to aim at.

## Solution

A new chapter 5, "Breakthroughs", is a new era of specialism: science at its peak, with the world's politics pressing on it.

When it opens:
- the briefing says the station has earned a place among the world's leading labs, and introduces two rival **Blocs**;
- a pop-up asks the player to give each crew member a **Crew role**, scientist or engineer;
- the campaign's National and Flagship sponsors are split between the two blocs, keeping their Standing; Local sponsors stay neutral;
- each bloc's Flagship sponsor offers a **Breakthrough programme**;
- guided first steps walk through Assign roles, Choose a programme, then Start its first experiment.

The player chases one **Breakthrough**:
- three experiments, each asking more of the lab (cooling, then quiet, then power through eclipse);
- ending in a **Long run** of 16 orbits that must hold its conditions while wear, fires and debris carry on.

Meanwhile the world presses in:
- **Public interest** fades faster the higher it is, so holding it high takes steady results;
- working for one bloc lowers the other's Standing;
- a bloc can come under **Scrutiny**, making work for it cost public interest;
- a bloc the station has snubbed can run **Disinformation** against it;
- an **Escalation** grounds one bloc's launch vehicles for a while.

The chapter is complete when the station has delivered a Breakthrough, held public interest at 80 for 5 orbits after it (85 before #204), reached Favoured Standing with a bloc, and has 2 scientists and 2 engineers aboard.

## User Stories

### Opening

1. As a player finishing chapter 4, I want chapter 5's briefing to say the station has joined the world's leading labs, so that the chapter feels like a step up.
2. As a player, I want the briefing to introduce the two blocs by name and say they are rivals, so that I know the world has sides before I choose one.
3. As a player, I want the briefing to say that public interest is harder to hold at the top, so that the faster fade isn't a surprise.
4. As a player, I want a pop-up when the chapter opens that lists my crew and lets me make each a scientist or an engineer, so that specialism starts with the crew I already have.
5. As a player, I want the roles pop-up to say what each role is good at, so that I choose knowingly.
6. As a player, I want the roles pop-up to wait until I've read the briefing, so that pop-ups don't stack.
7. As a player, I want guided first steps (Assign roles, Choose a programme, Start its first experiment), so that I know where to begin.
8. As a player who has switched hints off, I want the guided steps hidden, as in other chapters.
9. As a player loading a save already past chapter 4, I want it to get chapter 5's opening (blocs, roles pop-up, programmes) once when it loads, so that older saves aren't stuck.
10. As a player, I want no world events in the chapter's first 5 orbits, so that I can settle in.

### Crew roles

11. As a player, I want each crew member to have a role, scientist or engineer, so that who I fly up matters.
12. As a player, I want a scientist tending a lab rack to make its experiment run 25% faster, so that scientists earn their seat.
13. As a player, I want an engineer to do Service, repair, Patch, Find leak, Fight fire and Refit 25% faster, so that engineers keep the station up.
14. As a player, I want either role to be able to do any work, with no penalty for the "wrong" one, so that a small crew never gets stuck.
15. As a player, I want to choose the roles of new crew in the launch planner, so that a crew launch is a decision about the mix.
16. As a player, I want a crew rotation to let me change the mix, with the roles of the crew going home and those arriving both shown, so that rotation has a purpose.
17. As a player, I want each module's crew shown by role (in the inspector and the crew picker), so that I can see who is where.
18. As a player moving crew, I want to pick which role moves, so that I can put scientists by the lab and engineers where the work is.
19. As a player, I want the jobs list to say when an engineer's speed applies, so that I can see roles at work.
20. As a player, I want an experiment's card to show when a scientist is tending its rack, so that I can see the bonus.
21. As a player, I want crew roles saved and loaded with the station.
22. As a sandbox player, I want crew to stay roleless, so that the sandbox is unchanged.

### Breakthrough programmes

23. As a player, I want each bloc's Flagship sponsor to offer a Breakthrough programme on the board, so that I choose whose breakthrough to chase.
24. As a player, I want each programme's offer card to say what it's for (a medicine, a material, a technology), its sponsor's bloc, and all three experiments' demands, so that I know what I'm signing up for.
25. As a player, I want to run only one Breakthrough programme at a time, so that the choice of bloc is a real commitment.
26. As a player, I want accepting a programme to count as working for its bloc, so that the rival notices.
27. As a player, I want the programme's first experiment to need 4 orbits of rack time in a ±3 °C band, passing at 70%, so that it starts within reach.
28. As a player, I want the second to need 8 orbits in a ±2 °C band with no Disturbance, passing at 70%, so that the lab must be quiet.
29. As a player, I want the third, the Long run, to need 16 orbits in a ±2 °C band with its rack never shed through eclipse, passing at 70%, so that the lab needs power through the dark too.
30. As a player, I want each experiment offered once the one before is met, as programmes are now, so that the chain unfolds.
31. As a player, I want a Long run that has started to be impossible to pause or move, so that it's a real commitment.
32. As a player, I want a break in the Long run (power shed, temperature out of band, disturbance) to cost quality rather than restart it, so that one fire doesn't wipe out ten orbits.
33. As a player, I want the Long run's card to show its quality so far and how many orbits are left, so that I can tell whether it will pass.
34. As a player, I want a warning when something threatens the Long run (its lab heating towards the band's edge, a docking booked beside it), so that I can act before quality is lost.
35. As a player, I want delivering the Long run at 70% or better to be a Breakthrough: +25 public interest, the sponsor's money, and news saying what it does for people on Earth, so that it feels like the chapter's peak.
36. As a player whose Long run fails, I want the programme to end with the usual research failure (public interest lost, Standing lowered), and the other bloc's programme still on offer, so that I can try again.
37. As a player, I want a failed programme's sponsor to offer it again after its rest, so that a failure isn't the end of the chapter.

### Public interest

38. As a player, I want public interest to fade faster the higher it is (0.2 points an orbit below 50, plus 0.05 for each point above), so that holding it high takes steady results.
39. As a player, I want the fade shown in the Ledger, as now, so that I can see why interest falls.
40. As a player, I want the status panel's interest row to show the fade per orbit when it's steep, so that I know how hard I'm pushing against it.
41. As a player in chapters 1 to 4, I want the steeper fade to apply there too, balanced so those chapters still play at their pace.

### Blocs and rivalry

42. As a player, I want two fictional blocs, each with a name and a voice in the news, never a real country, so that the politics is clear without being about real places.
43. As a player, I want the campaign's National and Flagship sponsors split between the blocs when chapter 5 opens, so that sponsors I already know take sides.
44. As a player, I want Local sponsors to stay neutral, so that there's always work with no politics attached.
45. As a player, I want each sponsor's bloc shown on its offer cards and in the Sponsors tab, so that I know whom I'm working for.
46. As a player, I want meeting a contract for one bloc to lower the rival bloc's Standing by half a level, so that working for one side costs something with the other.
47. As a player, I want offer cards to say how a contract would change the rival's Standing, so that the cost is clear before I accept.
48. As a player, I want controversial contracts to keep their current cost with every Flagship sponsor, so that they stay as they are.
49. As a player, I want a bloc at Favoured Standing to offer its own launch vehicles at 20% off, so that loyalty pays.
50. As a player, I want each launch vehicle to show its maker (a bloc, or a neutral commercial maker) in the planner, so that I know whose rockets I fly on.

### Scrutiny

51. As a player, I want a bloc to come under Scrutiny for 6–10 orbits after a seeded world event (a weapons test, a border crisis), with news saying why, so that the world feels alive.
52. As a player, I want each of a bloc's running contracts to cost about 1 public interest an orbit while it's under Scrutiny, so that keeping faith with a partner costs something publicly.
53. As a player, I want to be able to abandon a contract with a bloc under Scrutiny without losing Standing, so that walking away is a real option.
54. As a player, I want new offers from a bloc under Scrutiny to show the interest cost up front, so that I decide knowingly.
55. As a player, I want a HUD row while a bloc is under Scrutiny, with how long is left, so that I can plan around it.
56. As a player, I want the first Scrutiny to come about 6 orbits after I accept a Breakthrough programme and fall on the bloc I chose, so that the dilemma is taught at once.
57. As a player, I want later Scrutiny every 15–20 orbits on either bloc, seeded, so that it comes back but not constantly.
58. As a player, I want a Breakthrough programme under Scrutiny to keep running (its Long run included), with its interest cost, so that the chapter's goal is never taken away by an event.

### Disinformation

59. As a player, I want a bloc whose Standing with me falls to its lowest to run a Disinformation campaign, draining about 1 public interest an orbit for 8 orbits, so that snubbing a bloc has a price.
60. As a player, I want delivering any research result to cut Disinformation short, with news saying the station's results speak for themselves, so that the station answers it by doing science.
61. As a player, I want the news to name the bloc behind it and the HUD to show it while it lasts.
62. As a player, I want only one Disinformation campaign per bloc at a time, so that it doesn't stack.

### Escalation

63. As a player, I want one Escalation in the chapter, seeded to come after my Long run starts, grounding the launch vehicles of the bloc I didn't choose for 4–8 orbits, so that the world presses on the finale.
64. As a player, I want booked launches on grounded vehicles refunded in full, with news saying so, so that I'm not out of pocket.
65. As a player, I want ordering on grounded vehicles refused with a reason, and the neutral vehicles to cost more while it lasts, so that I have to plan around it.
66. As a player, I want launches already in flight to still arrive, as in the stand-down.
67. As a player, I want a HUD countdown while an Escalation lasts, and news when it ends.

### Milestones and the end

68. As a player, I want the chapter's milestones to be: deliver a Breakthrough; hold public interest at 80 or more for 5 orbits in a row after it (85 before #204); reach Favoured Standing with a bloc; have 2 scientists and 2 engineers aboard.
69. As a player, I want the interest milestone to show how many of the 5 orbits are done, so that I can see it building.
70. As a player, I want finishing chapter 5 to raise public interest, make the news, and open what comes next (play carries on, as after the last chapter today).

### Content and saves

71. As a content author, I want the roles' bonuses, the fade, the programme's experiments, rivalry, Scrutiny, Disinformation and Escalation in data, never in code, with content rules to keep them consistent.
72. As a content author, I want bloc names, voices and world-event texts in data, so that they can be rewritten without touching code.
73. As a player, I want everything new (roles, blocs, Standing changes, events, the Long run) kept in saves, and older saves to load with none of it.
74. As a player, I want the campaign to stay deterministic: world events come from the campaign's seed, on their own generator, so that contracts and debris don't shift them.

## Implementation Decisions

- **Seams:** the simulation's public interface (commands and ticks, then readings and saves) is the main seam, as in chapters 3 and 4. UI logic stays in pure modules (status lines, card data, pop-up decisions) tested without a browser; the DOM layer only renders.
- **Crew roles:** a module's crew becomes a count per role rather than one headcount, keeping crew totals where they're used now (beds, seats, air). Crew launches and rotations carry the roles of the crew they bring and take. The crew picker and move-crew commands name a role. The scientist bonus applies to a rack's run speed when a scientist tends it; the engineer bonus to the upkeep jobs' durations when an engineer takes the job. Job assignment prefers the role that's faster at the job when both are free.
- **Interest fade:** the per-orbit fade becomes a base below a pivot plus a slope above it, in the economy data. The autopilot re-measures chapters 1 to 4 and the pace table records it.
- **Breakthrough programmes** build on the existing programme machinery: one per bloc's Flagship sponsor, three research contracts with rising demands (run orbits, temperature band, disturbance allowed, shed allowed). A new experiment condition "never shed through eclipse" joins the existing ones. Only one Breakthrough programme can be running. The Long run can't be paused or moved once started; its quality is the share of run time its conditions held, as for every experiment.
- **Breakthrough:** delivering the third experiment at the passing mark is a Breakthrough: its own news, a public interest reward and money in data, and a milestone kind.
- **Blocs:** two blocs in data (name, voice, a rival). When chapter 5 opens, the campaign's National and Flagship sponsors are assigned to them by the seed and saved with the campaign. Rivalry lowers the rival's Standing by half a level per contract met, so Standing gains a half-level step internally while still showing new, trusted or favoured.
- **Launch vehicles gain a maker:** a bloc or neutral. A Favoured bloc's vehicles are discounted; during an Escalation the grounded bloc's vehicles are refused and the neutral ones cost more.
- **World events** run on their own seeded generator in a new campaign stage, alongside the stand-down's: Scrutiny (per bloc, with its first one timed from accepting a programme), Disinformation (triggered by a bloc's Standing reaching its lowest; cut short by any research result delivered) and Escalation (once, after the Long run starts, on the bloc not chosen). Escalation reuses the stand-down's refusals and refunds, scoped to one bloc's vehicles.
- **Milestones:** four new kinds: a Breakthrough delivered; public interest held at or above a level for a number of orbits in a row (with a running count saved); a bloc at Favoured; at least so many crew of each role.
- **Opening:** chapter 5's opening assigns blocs, offers the two programmes, schedules world events, and asks for roles. A save already in chapter 5 without the opening gets it once on loading.
- **HUD:** rows for Scrutiny, Disinformation and Escalation while each lasts, beside the crossing and stand-down rows; the interest row shows a steep fade.
- **Content rules** R12 onwards in docs/content-rules.md, changed before the code: crew roles, the fade, Breakthrough programmes, blocs and rivalry, world events.

## Testing Decisions

- A good test drives the station through its public interface (build a campaign, apply commands, advance ticks) and checks what a player could see: readings, the news, money, Standing, milestones, saves. It never reaches into a stage's internals.
- **Simulation tests**, one file per area, as for wear, fire, chapter 4 and the stand-down:
  - crew roles: bonuses on rack speed and on each upkeep job, roles carried by launches and rotations, the move-crew role choice, saves;
  - the fade: the per-orbit drop at several interest levels;
  - Breakthrough programmes: one at a time, each step offered in turn, the Long run's no-pause rule, quality lost (not restarted) on a break, the Breakthrough's reward and news, failure and re-offer;
  - blocs: assignment from the seed (deterministic, Local stays neutral), rivalry's half level, Favoured discount;
  - Scrutiny, Disinformation, Escalation: timing within their seeded ranges, their costs, abandoning without Standing loss, cutting Disinformation short, refunds and refusals during Escalation, in-flight launches still arriving;
  - milestones and the opening, and old saves getting it once.
- **Content rules test** for R12 onwards, as for R8 to R11.
- **The campaign autopilot** (the winnable test) plays chapter 5 through on seed 1, Standard: it assigns roles, picks a bloc, runs the programme, answers Scrutiny by staying the course, keeps a reserve, and records its pace in design.md. It also re-measures chapters 1 to 4 after the fade change.
- **UI pure-module tests:** status lines for the new HUD rows and the fade; offer card data for a Breakthrough programme and a bloc's rivalry cost; the launch planner's roles and makers; the roles pop-up's decision.
- **Browser tests**, one per ticket, each loading a crafted save: the roles pop-up on opening; a programme offer card and accepting it; a Scrutiny news item and HUD row; an Escalation refusing a grounded vehicle; the Long run's card.

## Out of Scope

- The **Greenhouse**, Harvester, Workshop and Partner unlocks (chapter 6).
- The **Control centre** (Normal, Boost, Economy).
- Long-stay crew effects (fatigue, health).
- More than two blocs, diplomacy, treaties and sanctions beyond Escalation.
- Easy and Hard tuning (world events are off on Easy when difficulty arrives).
- Other orbits.

## Further Notes

- Real precedents: the ISS after 2022 (Russia's threats to withdraw, OneWeb's satellites stranded at Baikonur by sanctions, disinformation from an agency's own head) and long-duration ISS experiments.
- Game precedents: Mars Horizon (public support and rival agencies), Tropico (superpower relations), Frostpunk (a moral price for pragmatic choices), Suzerain.
- The pace target is about 40–50 orbits for the chapter.
