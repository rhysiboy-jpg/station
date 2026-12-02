# Spec: contract variety playtest follow-ups

_Status: specced. From the contract variety playtest (2026-12-02): findings in [design.md](../design.md#contract-variety-playtest-2026-12-02). Follows the [contract variety spec](contract-variety.md) and the [docking follow-ups spec](playtest-followups.md). Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

The contract variety playtest (2026-12-02) found the campaign's pace and money right, and docking working well. But running contracts and launches were hard to follow, and three bugs got in the way:

- **Bugs:**
  - Pinch to zoom does nothing on a touchscreen.
  - Late in a game, after the launch planner had been closed and reopened, a module couldn't be picked or launched.
  - A "keep one module cool" contract could ask for a temperature the station has no way to reach.
- **Status is hard to read:**
  - The Power chip's lines run through its number, and at the chip's size don't say what they mean.
  - Nothing outside the Contracts window shows how running contracts or launches are going.
  - The card for a met contract stays until dismissed.
  - A failing contract says what it needs but not what is wrong now, or where.
  - The Money window doesn't say where each orbit's money comes from or goes. Contract payouts, fees and purchases appear nowhere in it. Public interest's part in funding isn't explained.
- **The contract board is unclear:**
  - An offer doesn't spell out what it needs (a lab, certain equipment).
  - New offers stop appearing while the board holds 3.
  - Any number of contracts can run at once.
- **Launches and the view are awkward:**
  - The launch planner floats over the bottom-bar windows, so Contracts can't be used while planning. Closing the planner loses the launch being planned.
  - The planner's list has no categories and puts crew near the bottom. A module can only be chosen after picking the module carrier.
  - The view pans with a right-drag, where a left-drag is expected.

## Solution

**Fixes:**
- On a touchscreen, one finger drags to pan and two fingers pinch to zoom.
- The launch planner always shows what will be ordered.
- "Keep one module cool" never asks for colder than the station can make.

**A thermal controller.** A new piece of equipment, fitted inside a pressurised module, lets that module be cooled below the usual 21 °C set point, to 18 °C. It costs power, and the heat it pulls out still has to reach the radiators. It is developed as a chapter 2 unlock. Once it is developed, "keep one module cool" may ask for colder.

**Readable status:**
- **The Power chip:** the charge becomes a thin bar under the number, coloured by how much is being shed. The shedding floors move to the power detail, each labelled with what goes off there.
- **The bottom buttons:**
  - Contracts fills for the running contract closest to finishing, with a count badge that turns red while any contract is failing.
  - Launches does the same for the next arrival.
  - Hovering either button lists every running contract or launch, each with its own bar.
- **Contract cards:**
  - A met contract's card fades after about 8 seconds; a failed one still stays until dismissed.
  - A failing hold shows its current value against the target, in red, and hovering it highlights the module.
- **The Money window:** each orbit is broken down by source.
  - Money in: funding (with public interest's part spelled out) and contract payouts.
  - Money out: crew, modules, fees, launches and development.
  - One line says what public interest does.

**The contract board:**
- Each offer has a "Needs" line, each item ticked or crossed against the station as it is.
- One new offer arrives every orbit; on a full board, the oldest one not taken drops off.
- At most 3 contracts run at once. A chapter 2 unlock, **Mission control**, raises the limit to 5.

**Launches and the view:**
- The launch planner becomes the Launches window. The launch being planned is kept until it is ordered or cleared.
- The planner lists crew first, then a module, then equipment grouped by role, then supplies. It picks the cheapest vehicle that fits, says which, and lets the player change it.
- A left-drag on the station pans; a click without dragging still selects or places. Right-drag still pans.

## User Stories

### Touch and the view

1. As a player on a touchscreen, I want to pinch with two fingers to zoom about the point between them, so that I can zoom as I would anywhere else.
2. As a player on a touchscreen, I want to drag with one finger to pan, so that I can move around a large station.
3. As a player on a touchscreen, I want a tap to select or place as a click does, so that I can play without a mouse.
4. As a player, I want a left-drag on the station to pan the view, so that moving around feels as it does in other games.
5. As a player, I want a click without dragging to select or place as it does now, so that panning never gets in the way of building.
6. As a player placing a part, I want a drag to pan rather than place, so that I can move the view mid-placement without placing by mistake.
7. As a player, I want right-drag to keep panning and a right-click to keep cancelling, so that what I've learned still works.
8. As a player, I want pinch and drag to stay within the zoom limits (25% to 200%), so that I can't get lost.

### The launch planner

9. As a player, I want the planner to always show the vehicle, module and cargo it will actually order, so that what I pick is what I get.
10. As a player who closes and reopens the planner, I want to be able to pick any module and launch it, so that a planner opened earlier never gets stuck.
11. As a player, I want the planner to be the Launches window, so that it doesn't cover the Contracts window.
12. As a player, I want the launch I'm planning kept when I close the window or switch to another, so that I can check a contract mid-plan without losing my work.
13. As a player, I want a Clear button that empties the plan, so that I can start again on purpose.
14. As a player, I want the plan cleared once it's ordered, so that the next launch starts empty.
15. As a player, I want crew at the top of the planner, so that the most common choice is first.
16. As a player, I want a module chosen directly from a Module section, without picking a vehicle first, so that adding a module is obvious.
17. As a player, I want equipment grouped by role (power, cooling, life support, science, comms, records), so that I can find a part quickly.
18. As a player, I want supplies (food and water) in their own section, so that they don't get lost among equipment.
19. As a player, I want the planner to pick the cheapest vehicle that fits what I've chosen, so that I don't have to work it out.
20. As a player, I want the planner to say which vehicle it picked and why (for example "Module carrier: carries the lab"), so that the choice isn't a mystery.
21. As a player, I want to change the vehicle, with vehicles that can't carry my plan shown as unavailable and why, so that I can pick a bigger one on purpose.
22. As a player, I want the planner to say plainly why an order can't go (not enough money, too heavy, no window, nothing aboard), next to the Order button, so that I know what to change.

### The thermal controller and cold contracts

23. As a player, I want "keep one module cool" contracts never to ask for colder than my station can make, so that every contract I'm offered is possible.
24. As a player, I want a thermal controller I can fit inside a habitat, lab or other pressurised module, so that I can make one module colder than the rest.
25. As a player, I want a module with a working thermal controller to be cooled to 18 °C instead of 21 °C, so that I can meet a cold contract.
26. As a player, I want the extra cooling to load the radiators, so that a cold module is a layout decision, not a free switch.
27. As a player, I want the thermal controller to draw power and shed with cooling, so that a power shortage warms the cold module first.
28. As a player, I want to develop the thermal controller as an unlock in chapter 2, so that it's something to work towards.
29. As a player with the thermal controller developed, I want cold contracts to sometimes ask below 21 °C, so that the part earns its place.
30. As a player, I want hovering a module with a thermal controller to show its set point, so that I know why it runs colder.
31. As a sandbox player, I want the thermal controller in the build palette, so that I can try it freely.

### The Power chip

32. As a player, I want the chip's number readable with nothing drawn through it, so that I can read the power balance at a glance.
33. As a player, I want the battery's charge as a thin bar under the number, so that I can still see it at a glance.
34. As a player, I want the bar coloured by how much is being shed (normal, some shed, much shed), so that the danger reads without numbers.
35. As a player, I want the shedding floors shown in the power detail, each labelled with what goes off there (for example "30%: cooling off"), so that I know what each line means.
36. As a sandbox player, I want the same chip, so that both modes read the same.

### The bottom buttons

37. As a player, I want the Contracts button to fill like a progress bar for the running contract closest to finishing, so that I can see progress without opening it.
38. As a player, I want a count on the Contracts button of how many contracts are running, so that I know there's more than the one shown.
39. As a player, I want the count to turn red while any running contract is failing, so that a failing one isn't hidden behind the one that's filling.
40. As a player, I want the Launches button to fill for the next arrival, with a count of launches on the way, so that I can see when cargo is due.
41. As a player, I want hovering the Contracts button to list every running contract with its bar and hold lights, so that I can check them all without opening the window.
42. As a player, I want hovering the Launches button to list every launch on its way with its arrival bar, so that I can see what's coming and when.
43. As a player, I want the buttons empty when nothing is running or on its way, so that a fill always means something.

### Contract outcomes and failing holds

44. As a player, I want a met contract's card to fade after about 8 seconds, so that success doesn't pile up on screen.
45. As a player, I want a met card to stay while I'm hovering it, so that it doesn't vanish while I'm reading.
46. As a player, I want a failed contract's card to stay until I dismiss it, as now, so that I can't miss a failure.
47. As a player, I want a failing hold to show its current value against its target (for example "Lab 24.3 °C, needs below 23 °C"), so that I know what's wrong.
48. As a player, I want the failing hold shown in red with how long it's been broken and how long until the contract fails, as now, so that I know how urgent it is.
49. As a player, I want hovering a failing hold to highlight the module or part at fault, so that I know where to look.
50. As a player, I want a holding hold to show its value too, so that I can see how close to the edge it is.

### The Money window

51. As a player, I want each orbit's money broken down into where it came from and where it went, so that I understand my income.
52. As a player, I want funding shown with public interest's part spelled out (for example "Funding $3.6M: $1.5M base, $2.1M from interest 42"), so that I see what public interest is worth.
53. As a player, I want contract payouts and fees listed by contract, so that I see what each one earned or cost.
54. As a player, I want the operating cost split into crew and modules, so that I see what growing the station costs.
55. As a player, I want launches and development listed as money out in the orbit they were paid, so that big purchases aren't missing.
56. As a player, I want each orbit's net change, so that I can see whether I'm earning or spending.
57. As a player, I want one line at the top saying what public interest does (sets funding each orbit; rises with research, falls with failures), so that it isn't a mystery.

### The contract board

58. As a player, I want each offer to have a "Needs" line listing what it asks of the station (for example "lab · 2 antennas · 1 docking port free · 4 crew"), so that I know what's required before I accept.
59. As a player, I want each need ticked if the station has it now and crossed if not, so that I know what I'd have to build or order.
60. As a player, I want a teaser's missing needs crossed the same way, so that I see why it's greyed.
61. As a player, I want one new offer every orbit, so that there's always something new to look at.
62. As a player, I want the oldest offer I haven't taken to drop off when the board is full, so that the board keeps moving.
63. As a player, I want offers I'm looking at not to vanish mid-decision, so that the board is calm while a window is open.
64. As a player, I want at most 3 contracts running at once, so that I choose which work to take.
65. As a player, I want the board to say why I can't accept another at the limit, and how many are running, so that the limit is clear.
66. As a player, I want a chapter 2 unlock, Mission control, that raises the limit to 5, so that the station can take on more as it grows.
67. As a player with more running than the limit allows (from an older save), I want those contracts to carry on, so that nothing breaks.

## Implementation Decisions

- **The simulation core stays the seam for game rules** (ADR 0001). Everything that changes what happens is in the core and read through its readers:
  - **Thermal controller:**
    - It is a new equipment role, **climate**, with one role field: the set point it holds its module to, in °C. Mount internal, shedding tier 3 (with cooling), draw about 0.5 kW, at E6's rule that it makes heat equal to its draw.
    - While powered, its module's set point is the controller's (18 °C) instead of the nominal 21 °C. The heat model's pull towards the set point uses the module's own set point, so the extra cooling takes radiator capacity like any other heat.
    - It is gated by a new unlock, **thermal control** (chapter 2). Unlocks gain an optional equipment they make orderable; equipment behind an unlock can't be ordered until it is developed. The sandbox offers it freely.
  - **Cold targets:**
    - The generator never sizes "keep one module cool" below 1 °C above the coldest set point the station could have.
    - That is 22 °C normally, and 19 °C once thermal control is developed.
  - **The contract limit:**
    - At most `BOARD.running` contracts run at once (3).
    - A developed **Mission control** unlock (chapter 2) raises it to 5.
    - Accepting at the limit is refused with a reason. Contracts already running over the limit carry on.
  - **The board:**
    - Every orbit, one new offer is added. If the board then holds more than `BOARD.max` (4) offers that aren't teasers, the oldest untaken one drops off.
    - The periodic full redraw goes. Eligibility, teasers, resting and stories are unchanged.
    - Content rule C2 changes to match.
  - **Needs:** a reader lists an offer's needs, each with whether the station meets it now. Needs come from the offer's holds, goals and experiment (a lab, racks, crew, equipment fitted, a module online, docking ports free, a temperature), and use the same hold kinds table, so a new hold kind brings its need with it.
  - **Hold values:**
    - Contract progress carries each hold's current value as text, through the hold kinds table's value text, as the sandbox challenges do. It also carries the module or part the hold is about, where there is one.
    - For "every module below", that is the warmest module.
  - **The ledger:**
    - A ledger entry gains a breakdown: money lines by source, each with an amount and, for contracts, the contract's title. The sources are funding, contract payouts, fees, crew, modules, launches and development.
    - Funding records its base and its part from public interest.
    - Money changed during an orbit (payouts, fees, orders, development) is gathered as it happens and closed into the orbit's entry at the orbit's end. The ledger's money is therefore exactly the change in money.
  - **Launches on the way:** a reader lists each booked launch with its progress to arrival from 0 to 1, for the Launches button. The existing timed-wait and contract progress readers serve the Contracts button.
  - **Vehicle choice:**
    - Picking the cheapest vehicle that fits a manifest is a core rule, next to booking: a module needs a module carrier, crew need seats, and mass must fit.
    - A manifest no vehicle can carry is refused with a reason.
    - Booking still checks everything, as now.
- **UI modules worked out without a browser,** as contract cards and click intent already are:
  - **The launch plan:**
    - The planner's draft becomes a small module: the plan, its sections (crew, module, equipment by role, supplies), the chosen or overridden vehicle, and why each vehicle can or can't carry it. It is kept across the window closing.
    - The planner's markup always sets each dropdown's value from the plan, fixing the stale dropdown. The page patcher learns to set form values.
    - Switching vehicle drops anything the new vehicle can't carry, and says so.
  - **Gestures:**
    - A small state machine turns pointer events into click, pan or pinch. One pointer: a movement past a few pixels is a pan, otherwise a click (a tap counts as one). Two pointers: pinch-zoom about their midpoint, plus pan.
    - Right-button behaviour is unchanged. It replaces the canvas's hand-written handlers.
  - **The Power chip:** the chip's markup changes from a filled background with floor lines to a number over a thin bar. The power detail's bar labels each floor with the tier it sheds, from the content table's tiers.
  - **Bottom-button progress:** a module turns the contract and launch readers into each button's fill, count, alert state and hover list.
  - **Outcome cards:** a met card's timer runs in real time, pauses while hovered, and isn't affected by game speed or pause. Failures don't time out.
  - **Contract cards:** these gain the Needs line and hold values; the board's Accept button shows the limit's refusal.
- **Saves:**
  - The format version stays at 4.
  - The ledger breakdown and the in-orbit money lines are optional on load. Older entries show without a breakdown.
  - The draft launch plan is view state and isn't saved.
- **Content tables:**
  - The new role, the thermal controller, the two unlocks, `BOARD.running` and the new `BOARD.max` all live in the content data.
  - Content rules E1 (roles), U2 (unlocks gate equipment too), C2 (board and limit) and the generator's rounding are updated first, as CLAUDE.md asks.

## Testing Decisions

- **What makes a good test:** it drives the public interface (commands in, ticks, readers out; a UI module's inputs and outputs; or a real browser), never internals.
- **Core tests** (vitest, test-first where practical):
  - **Thermal controller:**
    - A module with a working controller settles near 18 °C while its neighbours stay at 21 °C.
    - It stops pulling colder when shed.
    - It loads the radiators: on a station with just enough cooling, adding one makes another module warm.
  - **Cold targets:** the generator never sizes "keep one module cool" below 22 °C without thermal control developed, and can go below 21 °C with it.
  - **The limit:**
    - Accepting a fourth contract is refused.
    - Mission control raises the limit to 5.
    - An older save over the limit keeps its contracts running.
  - **The board:**
    - One new offer arrives each orbit.
    - On a full board, the oldest untaken offer drops off.
    - Teasers aren't counted.
  - **Needs:** for each hold kind, a goal and an experiment, met and unmet.
  - **Hold values:** as text, and the module at fault for each kind that has one.
  - **The ledger:**
    - The breakdown sums exactly to the orbit's change in money, across an orbit with a payout, a fee, an order and a development.
    - A save round-trip keeps it.
    - An older save loads without one.
  - **Vehicle choice:**
    - The cheapest fitting vehicle for equipment only, crew, a module, and a module with too much equipment.
    - A refusal when nothing fits.
  - **Launches on the way:** progress from booking to arrival.
  - **Content rules:**
    - The new role, the thermal controller and the unlocks pass `content.test.ts`.
    - The rules that change are updated first.
- **UI module tests** (vitest, no browser):
  - **The launch plan:**
    - sections in order, with equipment grouped by role;
    - the vehicle picked and why;
    - overriding the vehicle;
    - switching vehicle dropping a module;
    - the plan kept until ordered or cleared.
  - **Gestures:**
    - a click, a drag past the threshold, a tap, a two-finger pinch's zoom and centre;
    - a right-click still cancelling;
    - a drag during placement not placing.
  - **Bottom buttons:** fill, count, alert and hover list from given readings.
  - **Contract cards:** the Needs line, ticks and crosses, hold values, and the limit's refusal.
  - **The Power chip:** its bar level, colour and floor labels.
- **Browser tests** (Playwright):
  - **The stuck planner, as a regression:** open the planner, choose the module carrier and a module, close it, reopen it, choose a module again and order successfully.
  - The planner in the Launches window, kept across opening Contracts.
  - A two-finger pinch (dispatched touch pointers) changing the zoom, and a left-drag panning.
  - A met card fading and a failed card staying.
  - The Money window's breakdown after an orbit with a payout.
  - The Contracts button's fill, count and hover list.
- **Canvas pixel tests:** none new. The Power chip is HTML, so its bar is checked through the DOM.
- **Prior art:**
  - the contract card, intent and status line UI module tests;
  - the heat and contract core tests;
  - the scenario-based e2e specs;
  - the follow-ups spec's tests.

## Out of Scope

- **"Contracts, take two":** what keeps contracts different over a long run, whether public interest should do more, where the contract limit should really come from, and harder experiments. That is a design session of its own, next.
- **Per-module thermostats** beyond the controller's single set point. Hatches and closing off modules are chapter 3.
- **Images and graphics for launches.**
- **Crew rotation:** stays hidden. So do fatigue and long-stay effects.
- **Docking failures,** or a time limit on spacecraft waiting in orbit.
- **Changing the balance** beyond the new parts' prices and the limit.

## Further Notes

- **Sources:** the findings and decisions are in the design doc's "Contract variety playtest (2026-12-02)" section, from questions Q1–Q14.
- **Glossary terms to add when built:**
  - **Thermal controller** (and **Set point**, if it isn't there);
  - **Contract limit**;
  - **Needs** (on an offer);
  - **Mission control**, if it reads as a thing rather than an unlock.
  - **Ledger** widens to cover payouts, fees and purchases.
- **Decisions made here, for review:**
  - **The thermal controller:** 18 °C, about 0.5 kW, tier 3, any pressurised module.
  - **The limit:** 3, and 5 with Mission control.
  - **The board** holds 4 offers.
  - **Met cards** fade after 8 seconds and pause on hover.
  - **A pan starts** after a few pixels of movement.
  - **Equipment groups** follow equipment roles.
  - **Vehicle choice** is a core rule, so the planner and booking agree.
