# Content rules: resources, units and parts

_The rules every **Module**, piece of **Equipment**, **Resource** and **Challenge** follows, so new parts fit the game without fresh design work each time. Terms in **bold** are defined in [GLOSSARY.md](../GLOSSARY.md). The data lives in [`src/sim/content.ts`](../src/sim/content.ts)._

Rules marked **[tested]** are checked by [`src/sim/content.test.ts`](../src/sim/content.test.ts), so a part that breaks one fails CI. The others are guidelines: follow them unless there is a reason not to, and write the reason down. If a new part genuinely needs to break a rule, change the rule here first (with why), then the test.

## The golden rules

1. **Start from a real figure, then bend it for fun, and write down every bend.** Every number begins as a real-world value (ISS where possible). Any change goes in the balance changes list in [design.md](design.md), with the reason.
2. **Content is data.** A new part is an entry in `content.ts`, not new code. If it needs new code, it's a new *role* or *resource* (see below), and that is a design decision.
3. **Use the glossary's words.** Name things as [GLOSSARY.md](../GLOSSARY.md) does, in code, UI text and docs. Don't use the words it lists under _Avoid_.
4. **Layout must matter.** A part earns its place by creating a placement choice: where it goes, what it sits next to, or what it needs to reach.

## Units (U1)

One set of units everywhere. Rates are per real time unit, never per tick, so the game clock can change without retuning content.

| Quantity | Unit | Notes |
|---|---|---|
| Time step | **tick** = 4.6 s of game time | **[tested]** 1,200 ticks = one 92-minute low Earth **Orbit** = 2 minutes at 1x. |
| Orbit | 60% **Day**, 40% **Eclipse** | |
| Power | kW | Draw, solar output, port ratings. |
| Energy | kWh | Battery storage. |
| Heat | kW | Heat made, rejected, carried. |
| Thermal mass | kJ per °C | How much heat warms a module by 1 °C. |
| Temperature | °C | Set point 21 °C. |
| Gas | kg held; kPa partial pressure for limits | Fresh air is 21 kPa O2. |
| Fan exchange | m³ per second | Air swapped across a **Connection**. |
| Volume | m³ | Pressurised volume. |
| Water | kg; rates in kg per day | |
| Crew needs | per person per day | 0.84 kg O2, 1 kg CO2, 3 kg water, 1.8 kg food (campaign), 0.1 kW heat. |
| Data | GB; rates in GB per hour | |
| Durations in rules | ticks, or orbits | Grace periods are a quarter orbit (300 ticks). |
| Money | $M (millions of dollars) | Campaign only. Below zero is debt. |

## Resources

There are five resources. Each moves through its own **Network** of connected modules.

| Resource | Carried by | Limited at connections? | Held | Made by | Used by |
|---|---|---|---|---|---|
| Power | every module | yes, port rating in kW | batteries | solar panels (Day only) | module systems, equipment |
| Heat | every module | yes, port rating in kW | each module's temperature (thermal mass) | everything powered, crew | removed by radiators; leaks between attached modules |
| Air | pressurised modules only | yes, fan exchange in m³/s | per module ([ADR 0005](adr/0005-per-module-air.md)) | oxygen generator / CO2 scrubber | crew |
| Water | pressurised modules only | no, unlimited ([ADR 0003](adr/0003-shared-networks-not-routed-conduits.md)) | tanks pooled per network | recycler wins back used water | crew, oxygen generator |
| Data | every module | no, unlimited (ADR 0003) | data storage | lab racks (with crew) | antennas send it to Earth |

**R1. Connection limits.** A connection carries the lower of its two modules' port ratings for each limited resource. A resource gets no limit only if no plausible pipe or line could ever bind it; record that in ADR 0003.

**R2. Shortage rule.** When power is short, equipment is shed by priority tier (see E3), never at random, and item by item: within a tier a module runs as many pieces as fit, in slot-then-hardpoint order. Each tier may run batteries only down to its floor: tier 1 to empty, tier 2 to 15%, tier 3 to 30%, tier 4 to 50% ([ADR 0004](adr/0004-power-shortages-shed-by-priority.md)).

**R3. Warnings.** Every resource that can hurt the station has yellow and red limits in data (`TEMPERATURE_LIMITS`, `AIR_LIMITS`, `WATER_LOW_FRACTION`). Red for a quarter orbit takes a module offline. Power warns but never takes a module offline by itself.

**R4. One colour per network.** Power cyan, heat orange, air mint, water blue, data violet, set in `src/view/palette.ts` and `src/style.css`. Yellow and red are for warnings only.

**R5. Supplies.** Food and water bought in the campaign wait in the **Cargo hold**. Food isn't a networked resource: every crewed module shares the hold, so a shortage warns everywhere at once (yellow under `FOOD_LOW_ORBITS` orbits left, red at none) and fails like water. Water in the hold tops up the tanks as they empty. **[tested]**

**R6. Spare parts** (#156) are a supply by the kg, launched like food and water and kept in the **Cargo hold**. Crew use them on a job: patching a **Leak** (more for a large one) and, later, repairing damaged **Equipment**. A job takes its spares from the hold when it's queued, and gives them back if it's cancelled, as an install does its equipment. They cost more per kg than food or water (they're machined parts, not bulk goods), but mass is the real limit: spares compete with **Shielding** and equipment for room on a launch. **[tested]**

**R7. Debris strikes** (#158) are paced and weighted in data (`DEBRIS`), never in code. A strike's side is weighted by the **Attitude** (front, each flank, rear), and its outcome (a small **Leak**, a large one, or damaged external equipment) by weights that each sum to 1. Most are small leaks: the hunt is the game, and a large leak or lost panel is the bad day. Repairing damaged external equipment takes a spacewalk and 10 to 30 kg of **Spare parts** (`REPAIR_SPARES`, see R8). **Shielding** is never damaged: it took the strike. **[tested]**

**R8. Wear** (#164) is paced in data (`WEAR`), never in code, and only from chapter 4, "Keep it running": never before it, in the sandbox or in challenges. Every piece of **Equipment** but **Shielding** (passive, and never damaged) wears while it runs, from none to fully worn in `WEAR.orbitsToWearOut` orbits; shed or offline, it doesn't. Wear changes nothing until a failure: below `WEAR.safeBelow` (half worn) nothing fails, and past it the chance climbs to `WEAR.failuresPerOrbit` an orbit at full wear, rolled on a seeded generator of the failures' own, so contracts and debris don't shift them. A failure leaves the piece **Damaged**. A **Service** (`SERVICE_SPARES`, 5 kg) clears wear before it fails; a Repair clears it after. Both are a **Spacewalk** for external equipment and inside work for internal. Every piece but shielding has a Repair price in `REPAIR_SPARES`, 10 to 30 kg, more for bigger or costlier pieces, and a service always costs less than a repair. Internal equipment that draws power can catch fire when it fails (rule R10); external equipment never burns: there's no air outside. **[tested]**

**R9. Extinguishers** (#165) are a supply by the unit, launched like spare parts and kept in the **Cargo hold**: $0.5M and 10 kg each (`EXTINGUISHER`), so they compete for room on a launch as spares do. Crew use them on **Fight fire**: 1 on a small **Fire**, 2 on a large one (`FIRE.extinguishers`). A job takes them when it's queued and gives them back if it's cancelled. Chapter 4 opens with 4. **[tested]**

**R10. Fire** (#165) is paced and sized in data (`FIRE`), never in code. A share of failures of internal equipment that draws power (`FIRE.startChance`, 1 in 3) also start a fire in its module. A fire grows from small to large after `FIRE.growOrbits`; by size it burns oxygen, makes heat and makes **Smoke**; a large one spreads to its neighbours through open **Hatches** after a further `FIRE.spreadOrbits`. Smoke is an air reading with yellow and red limits (`SMOKE`), spreads like CO2, counts towards **Offline** whether or not crew are aboard, and the CO2 scrubber clears it slowly (`SMOKE.scrubPerDay`). A large fire burns more of everything than a small one. Sealed off behind its hatches, a fire starves after `FIRE.starveOrbits`, leaving its module **Burnt out**: offline, with its internal equipment **Damaged**, until a **Refit** (`REFIT_SPARES`, 40 kg of spare parts, more than any repair) brings it back. A battery can **Burst** (`BURST`): rarely, likelier as it wears and as its module heats up; a burst damages it and starts a fire in its module. **[tested]**

**R11. Reserve and the Launch stand-down** (#168) are in data (`RESERVE`, `STAND_DOWN`), never in code. From chapter 4 the **Reserve** is the orbits the station could last with no launches: the shortest of food, water, spare parts and extinguishers. Spare parts allow for **Wear** (a service for every working piece each time it reaches half worn, and any repairs owed now); extinguishers for the fires failures and **Bursts** can be expected to start. It is yellow below `RESERVE.yellow` (12) orbits and red below `RESERVE.red` (6). The **Launch stand-down** comes without warning `STAND_DOWN.startOrbits` (20 to 35) into chapter 4 and grounds every launch for `STAND_DOWN.lengthOrbits` (10 to 14), both seeded; mission control estimates `STAND_DOWN.estimateOrbits`. A booked cargo launch of the player's fails, paying back `STAND_DOWN.insurance` (half) of its price; launches already in flight still arrive. A sponsor's launch for a **Host contract** that hasn't flown waits for the first window after, and the contract runs longer by the wait (#314). **[tested]**

**R12. The Public interest fade** (#171) is in data (`CAMPAIGN_ECONOMY.publicInterest.fade`), never in code. Every orbit **Public interest** falls by `fade.base` (0.2) points, plus `fade.perPointAbove` (0.05) for each point above `fade.pivot` (50): 1.2 at 70, 2.2 at 90. The fade never takes interest below zero, and grows with height so that holding interest high takes steady results. **[tested]**

**R13. Crew roles** (#172) are in data (`CREW_ROLES`), never in code. From chapter 5 each crew member is a scientist or an engineer; the sandbox has none. A scientist tending a lab rack makes its experiment run `scientistRackBoost` (25%) faster; an engineer does the upkeep jobs in `engineerJobs` (Service, repair, Patch, Find leak, Fight fire, Refit) `engineerJobBoost` (25%) faster. Neither role is ever required: either does any work at the usual pace, so both bonuses are positive and no job is left without someone to do it. A job takes a free engineer when one can reach it, leaving scientists to their racks. **[tested]**

**R14. Blocs and rivalry** (#173) are in data (`BLOCS`, `RIVALRY`), never in code. There are exactly two **Blocs**, fictional, each the other's rival, each with a name and a voice. From chapter 5 the campaign's National and Flagship **Sponsors** (the cast's and the story contracts') are split between them by the seed, each bloc getting half its Flagships; Local sponsors stay neutral. A bloc's **Standing** is the best Standing among its sponsors. Meeting a **Contract** for one bloc costs every sponsor of the rival bloc `RIVALRY.standingCost` (half) a level: the first time strains it, the second drops it a level; meeting one of its own contracts clears the strain. Every **Launch vehicle** has a maker, a bloc or `neutral`, and each bloc makes at least one; a bloc at Favoured offers its own vehicles at `RIVALRY.favouredDiscount` (20%) off the vehicle's price. **[tested]**

**R15. Breakthrough programmes** (#174) are in data (`BREAKTHROUGH`, `BREAKTHROUGHS`), never in code. From chapter 5 each **Bloc**'s Flagship sponsor offers one **Breakthrough programme** of exactly three experiments, each passing at `BREAKTHROUGH.pass` (70%), each offered once the one before is met. Their demands only rise: rack time (4, 8, then 16 orbits), a band that never widens (±3, then ±2 °C), the first alone allowing **Disturbance**, and the third, the **Long run**, never paused or moved once started. Each step's contract runs long enough for its rack time with slack. Only one programme runs at a time; accepting one counts as working for its bloc. Delivering the Long run is a **Breakthrough**: `BREAKTHROUGH.publicInterest` (25) and `BREAKTHROUGH.money`, with news of what it does for people on Earth. A failed programme's sponsor offers it again after `BREAKTHROUGH.restOrbits`. **[tested]**

**R16. World events** (#175) are in data (`WORLD`), never in code, and run from the campaign's seed on a generator of their own, never in chapter 5's first `WORLD.quietOrbits` (5) orbits. **Scrutiny** falls on one **Bloc** for 6–10 orbits, with news saying why: while it lasts each of that bloc's running contracts costs `WORLD.scrutiny.interestPerContract` (1) public interest an orbit, abandoning one costs no Standing (its fee is still due), and its offers show the cost up front. The first comes `WORLD.scrutiny.firstOrbits` (6) after the player first takes on a Breakthrough programme, on that programme's bloc; each later one 15–20 orbits after the last ends, on either bloc. **Disinformation** starts when a bloc's Standing falls to its lowest (new): `WORLD.disinformation.interestPerOrbit` (1) public interest an orbit for `WORLD.disinformation.orbits` (8), one at a time per bloc, cut short by any research contract met. Each shows in a HUD row while it lasts. **[tested]**

**R17. Escalation** (#176) is in data (`ESCALATION`), never in code. It comes once in chapter 5, seeded, 2–8 orbits after the **Long run** is taken on, and grounds the launch vehicles of the **Bloc** the player didn't choose for 4–8 orbits: a partial **Launch stand-down**. Launches booked on them that haven't flown are cancelled and refunded, with news; ordering them is refused with the reason; commercial (neutral) vehicles cost `ESCALATION.neutralSurcharge` (25%) more while it lasts; launches already in flight still arrive. A HUD countdown shows it, and news says when it ends. **[tested]**

**R18. Scrubbed launches** (#234) are in data (`SCRUBS`), never in code. From chapter `SCRUBS.fromChapter` (2) a **Launch** can be scrubbed at its **Launch window** by weather or a technical fault, at odds per **Difficulty** in `SCRUBS.odds`: 10% on Standard, 20% on Hard, none on Easy. Each launch's roll comes from the campaign's seed and the launch's own number, on a generator of the scrubs' own, so other seeded events don't shift. A **Scrubbed launch** flies at the next window with its cargo, crew and price unchanged, and is never scrubbed again; nothing scrubs while launches are grounded by a **Launch stand-down** or an **Escalation**. Contract deadlines are not extended. News gives the reason, from `SCRUBS.reasons`; a weather reason names the vehicle's launch site, from `LAUNCH_SITES` (#286). Over a site whose launch will be or was scrubbed for weather a thunderstorm builds for `SCRUBS.storm.buildsOrbits` (2) before the window and clears over `SCRUBS.storm.lingersOrbits` (1) after it flies; a fault scrub has clear skies. The storm is only drawn, and changes nothing in the rules. **[tested]**

**R19. Fatigue** (#236) is in data (`FATIGUE`), never in code. It counts from chapter 6's opening, never in the sandbox or a challenge. Each crew member's orbits aboard count from that opening or from when they came aboard, whichever is later; at `FATIGUE.orbits` for the **Difficulty** (40 on Standard, 30 on Hard, 60 on Easy) they are fatigued, and a **Job** a fatigued crew member works on takes `FATIGUE.jobSlowdown` (1.5) times as long. The most rested crew in a module take its jobs first. A **Crew rotation** sends the longest aboard home unless the player picks who goes; their replacements start fresh. The first time anyone is fatigued, the news explains it. **[tested]**

**R20. The Greenhouse** (#237) is in data (`GREENHOUSE`, the `greenhouse` module and its built-in `grow-lights`), never in code. It's a chapter 6 **Unlock**, developed for **Money**, then launched, docked and hooked up like any module. It holds no crew and has no slots to fill: its one slot holds its **Grow lights**, a built-in piece of **Equipment** that can't be ordered, installed or removed, and that wears, fails, catches fire and is serviced like any other. The grow lights draw heavily (so its place on the power and thermal networks matters) and grow a crop: while they run and there's water on the Greenhouse's water network, the crop grows, takes water and gives a little oxygen and takes in some CO2. The first crop takes `GREENHOUSE.firstCropOrbits` (4) orbits; after that food lands in the **Cargo hold** every orbit, enough for about 2 crew. A crop that goes `GREENHOUSE.dieAfterOrbits` (1) full orbit without power or water dies and starts again, with news. **[tested]**

**R21. The Harvester** (#238) is in data (`HARVESTER`), never in code. It's a chapter 6 **Unlock** with no module, developed for **Money**. From the moment it's developed it arrives every `HARVESTER.everyOrbits` (6) orbits, an uncrewed craft waiting like any spacecraft for the player to dock it at a free **Docking port**. Docked, its `HARVESTER.water` (60 kg of water, as ice) and `HARVESTER.ore` (40 kg of **Ore**) go to the **Cargo hold** at once, and it leaves shortly after. Left waiting `HARVESTER.waitOrbits` (1) orbit, it leaves without delivering, with news. Its deliveries come from space, never from Earth: they're never a supplies launch. **[tested]**

**R22. The Workshop** (#239) is in data (`WORKSHOP`, the `workshop` module and its built-in `fabricator`), never in code. It's a chapter 6 **Unlock**, developed for **Money**, then launched, docked and hooked up like any module. It has one crew place, and its one slot holds its **Fabricator**, a built-in piece of **Equipment** (E12) that wears, fails, catches fire and is serviced like any other. While the fabricator runs and someone is in the Workshop, it turns **Ore** from the **Cargo hold** into **Spare parts**, kg for kg, `sparesPerOrbit` (5 kg) an orbit; with no ore, no power or nobody in it, it stops and the inspector says why. "Make an extinguisher" is a **Job** in a Workshop that takes `WORKSHOP.extinguisherSpares` (10 kg) of Spare parts from the hold when queued and puts one **Extinguisher** in the hold when done. **[tested]**

**R23. The Control centre** (#240) is in data (`CONTROL_CENTRE` and the `control-centre` module), never in code. It's a chapter 6 **Unlock**, developed for **Money**, then launched, docked and hooked up like any module: an unpressurised module with no crew and no slots that draws power. Each module on a **Data network** with a working Control centre (hooked up and online) can be set, in its inspector, to Normal, Boost or Economy; the setting is saved with the module. It changes only **Equipment** with an output: making air, recycling water, growing food and making **Spare parts**; never experiment racks, antennas, power or cooling. Boost multiplies that equipment's output, power draw and wear by `CONTROL_CENTRE.boost` (1.25 each); Economy by `CONTROL_CENTRE.economy` (output 0.75, draw 0.6, wear 0.5). A module off the Control centre's data network, or with no working Control centre, runs at Normal whatever its setting, and its inspector says why. **[tested]**

**R24. Partner unlocks** (#241) are in data (each **Bloc**'s `partner` in `BLOCS`, `PARTNER`, and the exclusive **Unlocks** marked with their `bloc`), never in code. Each Bloc names one chapter 6 Unlock it discounts and one exclusive Unlock of **Equipment**. While a Bloc is at Favoured **Standing**, its discounted Unlock costs `PARTNER.discount` (half) of its price to develop, before any money off won from contracts; reaching Favoured after paying gives nothing back. Its exclusive Unlock comes with chapter 6 but can be developed only while the Bloc is Favoured; until then it shows as locked, with the Bloc and Standing it needs. Once developed it stays developed. The Aster Accord discounts the **Greenhouse** and offers the **Closed-loop recycler** (a water recycler at 98% recovery); the Talon Compact discounts the **Workshop** and offers **Hardened life support** (an oxygen generator that wears half as fast, `wearRate` 0.5). An exclusive does what an orderable piece does, better (one figure bigger, or wear slower). **[tested]**

**R25. The self-sufficient run** (#242) is chapter 6's last milestone, in data (`selfSufficient` with its `orbits`, 30), never in code. Its count starts once a **Greenhouse** has harvested, the **Harvester** has delivered and a **Workshop** is joined, and counts the orbits since, saved with the campaign. A **Launch** carrying any food, water, **Spare parts** or **Extinguishers** sets it back to zero when it lifts off (scrubbed launches lift off later), with news; so would supplies chosen as a reward in kind, which from chapter 6 the board no longer offers. Launches of crew, modules or equipment alone leave it alone. The launch planner warns before booking a launch that would reset it. Chapter 6 opens with a one-off **Grant** (in data, the chapter's `opening.grant`), set by the playthrough's pace: without it the chapter's two module carriers, two modules, three unlocks and the cooling they need can't be paid for. **[tested]**

**R26. Difficulty** (#244, [ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md)) is in data (`DIFFICULTIES`), never in code. A campaign is started on **Easy**, **Standard** or **Hard** and keeps it; the sandbox offers Standard and Hard. Each level holds every number it changes, as a multiplier or setting against Standard, which is all ones and today's values: funding (base and per point), a launch vehicle's price, orbits between **Launch windows** (never fewer than a launch's transit), the gap between paced **Debris strikes** (0 for none), strikes per pass of the **Debris crossing**, the chance a worn piece fails (and so the fires that start from failures), the chance a battery bursts, whether world events happen, how fast **Public interest** fades, the ticks a red module has before it goes **Offline**, whether an offline module cuts its **Networks**, and whether the campaign keeps a single save (#248). On a single save (Hard) the campaign's one autosave is overwritten as it plays: no saves from each chapter's start, no backups of recent orbits, nothing to go back to when the station is abandoned, and no Export until Campaign complete, so no copy can be kept to go back to either. Import still loads a file over it, once the player confirms. Free play keeps the same single save. Easy keeps the chapters' teaching events (the first leak and the first fire) so every milestone can still be met. Easy is never harder, and Hard never easier, than Standard on any lever. **[tested]**

**R27. Orbit types** (#245) are in data (`ORBITS`), never in code. A campaign is started in **Low Earth orbit** or **Geostationary orbit** and keeps it; the sandbox is always in low Earth orbit. Each orbit type holds every number it changes as a multiplier or setting against low Earth orbit, which is all ones and today's values, applied on top of the difficulty's: a launch vehicle's price, orbits between **Launch windows**, the starting money, the share of each orbit in sunlight (all of it means no **Eclipse**), what a radiator rejects, how fast **Fatigue** comes, and the **Debris strikes**, paced and in the **Debris crossing**. Geostationary is offered at New campaign only after a first **Campaign complete**, and says what opens it until then. Its chapter 1 briefing says what's different. Personal bests are kept per orbit type and difficulty. Only geostationary draws **Relay contracts**: Service contracts judged by antenna downlink kept spare. **[tested]**

**R28. Ambitions** (#252) are in data (`AMBITIONS`), never in code: Free play's long-term goals, the same on every **Difficulty** and orbit type. Each has a name, a goal in a sentence, the one reading it's judged on, a target, and (for a held Ambition) the orbits the reading must stay at its target. All are listed in Mission once the player carries on in **Free play**, each with its progress, and can be met in any order with no deadline. Meeting one moves **Public interest** by its `publicInterest` (25 at most), with its news starting with its name, and pays no **Money**. A met Ambition stays met; a held count resets when its reading drops. The late game starts when the player carries on, or when a station already in Free play loads: readings count from then, so nothing is met in hindsight (**Cut the cord** counts the self-sufficient run from Free play's start at the earliest). Campaign complete's record keeps each Ambition met with its orbit, and the orbits spent in Free play; there's no separate personal best. **[tested]**

**R29. Eras** (#253) are in data (`ERAS`), never in code: in **Free play** only, stretches of 50 orbits that each change one thing, announced 10 orbits ahead in news and Mission, with quiet gaps of 0 to 20 orbits between them. They're drawn in a seeded order, each pass through the deck shuffled from the campaign's seed and never the same era twice in a row; they rotate and never stack. Each era holds one lever as a multiplier against no era, applied on top of the **Difficulty**'s and the orbit type's where those already apply: a launch vehicle's price (a **launch boom**, 0.7×, or **slump**, 1.4×), one **Bloc**'s contract pay, drawn with the era (1.5×), the pace of paced **Debris strikes** (a **debris season**, 2×), experiments' pay against other contracts' (a **science rush**, 2× and 0.8×), or a **supply strike**: no cargo launch (one with no crew aboard) flies for 8 orbits from the era's 21st, the planner refusing to book one with the reason, and a cargo launch reaching its window then waits for the first window after. An era moves every sum of money a contract can pay (#313): its reward or the money among its reward choices, its bonus, a **Retainer**'s pay each orbit and a **Complication**'s extra, and the same for each step of a **Programme** or **Breakthrough programme**. It doesn't move fees, public interest, rewards in kind, money off an unlock or a launch, or a programme's own bonus at its end. Pay is set when an offer is drawn, so a running contract keeps the pay it was accepted at. **Easy** leaves out the debris season and the supply strike. A debris season with no module going offline is weathered, for the **Weathered it** Ambition. A station already in Free play gets its first era 10 orbits after loading. **[tested]**

**R30. The Exercise kit** (#254) is in data (the `exercise-kit` equipment and **Unlock**, and `EXERCISE`), never in code: **Free play**'s first Unlock (marked `freePlay`), listed in Research only once the player carries on, so chapter 6 stays as tuned. It takes one internal slot, draws 0.6 kW (its heat warms its module, E6), sheds with science (tier 4), and wears and is serviced like any other piece. Each kit running keeps `exercisesCrew` (3) crew fit; with enough running for everyone aboard, every crew member's **Fatigue** count goes up at `EXERCISE.fatigueRate` (0.75×) instead of the full rate, and the inspector says so. Too few kits help no one. A kit in use (fitted in a module that's hooked up and online, with crew aboard) disturbs the lab it's fitted in, or any lab joined to its module, with the cause "exercise": the gym belongs away from the labs. A module full of kits is a gym; there is no gym module. **[tested]**

**R31. The Centrifuge** (#255) is in data (the `spin-hub` and `centrifuge-ring` modules, the `centrifuge` **Unlock** and `CENTRIFUGE`), never in code: **Free play**'s, $250M over 12 orbits, gating both modules, and the **Talon Compact**'s capstone: like its discounted unlock (R24), it halves the price while the Compact is **Favoured**. Each part fills a module carrier. The **Spin hub** (1×2, zero g, not rotating) joins at a module port and has a **Spin port** at its far end; its spin motor draws 3 kW (M7's exception), and it has no beds, slots or hardpoints. The **Centrifuge ring** (7×1, drawn edge-on) has one Spin port in the middle of a long side, 8 beds, and no slots or hardpoints; it joins only a Spin hub's Spin port, and nothing else joins one. **Envelope:** a hub keeps its **Spin envelope** clear, the 9×3 cells around where its ring goes: `CENTRIFUGE.across` (4) cells either side of the ring's middle, and `along` (1) either side of its row, the hub's own cells apart. Placement refuses any module, truss or spacecraft there but the ring at the hub's Spin port, a hub whose envelope isn't clear (of modules, of the cells external equipment hangs in, and of the space in front of a free docking port), and external equipment hanging into it, each saying why. **Spin-up:** once joined, the ring spins up over `spinUpOrbits` (4): its beds don't count and no crew move in until then, and the inspector shows how far it has got; it's not a warning. **Effect:** while the hub is online, a crew member whose place is a spun-up ring gains **Fatigue** at `fatigueRate` (0.5×), times the Exercise kit's rate if kits keep everyone fit (about 0.4×); a fatigued one there recovers, fresh after `recoveryOrbits` (10) in the ring, with no need to go home. **Disturbance:** while the hub is online with a ring joined, the spin disturbs any lab joined to the hub, or joined to a module joined to it, with the cause "spin": labs belong at the far end. **[tested]**

**R32. The Deep-space dish** (#256) is in data (the `deep-space-dish` equipment and **Unlock**), never in code: **Free play**'s, and the **Aster Accord**'s capstone, halved like its discounted unlock (R24) while the Accord is **Favoured**. It's comms equipment (E1) with `downlinkPerHour` 20, against an antenna's 3, drawing 3 kW at tier 4. It `spans` two hardpoints: fitted on one, it takes the cell that hardpoint faces and the cell faced by the module's other hardpoint on the same face (E2a for both), so it fits only on a face with two hardpoints (a truss's long side), and both must be free. It's `flankOnly`: once the station has an **Attitude**, it fits only on a flank face, never the front or rear, and if a manoeuvre turns its face to the front or rear it stops until the face is a flank again. Its heat needs a radiator on its own module: with no working-order radiator fitted there, it doesn't run, and the inspector says why. It's at risk outside like any external equipment. **Firehose**, an **Ambition**, asks for 200 GB sent to Earth within any 10 orbits: about what a dish fed by four full labs sends. **[tested]**

**R33. The Spaceport and Tourism** (#257) are in data (the `spaceport` module and **Unlock**, the `tourism` **Contract template**, and the `tourists-evacuated` public interest event), never in code. The Spaceport is **Free play**'s, with no bloc discount: a 2×2 pressurised module with two module ports in line, at opposite ends (one to join by, one for a module of its own, such as a habitat for its visitors) and four **Docking ports** on its flanks, room for crew passing through, and no beds, slots or hardpoints. **Tourism contracts** are Host contracts (C2) from a template marked `tourism`, drawn only in Free play while a Spaceport is joined: 4 to 8 **Visitors** (`tourists` in its visitors demand), sized from the beds spare, paying more than other visitors. Their spacecraft (`tourist-ship`, 3 cells long, #298) docks only at a Spaceport's docking port. While visitors are docked at a Spaceport, the **housed** hold also asks for beds for them on the modules joined to it: beds elsewhere don't count for them. If a module holding them, their Spaceport, or a module joined to it goes offline while they're aboard, public interest drops by `tourists-evacuated` (10), with news. **Grand hotel**, an **Ambition**, asks for 8 visitors aboard at once. **[tested]**

## Modules

| Rule | |
|---|---|
| **M1** **[tested]** | A whole-cell rectangle with at least one **Port**. Sizes are small: 1×1 to 2×3, except the **Centrifuge ring** (7×1, R31), drawn edge-on. A spacecraft is one cell wide and 2 cells long, or 3 for the tourists' ship (#298): its `length`, out from its docking port. |
| **M2** **[tested]** | Ports and **Hardpoints** sit on the module's outer edges, at most one per cell edge, and never share an edge. Listed for rotation 0. |
| **M3** **[tested]** | **Pressurised** if and only if it has volume, crew room and fans. Unpressurised parts (truss) carry power, heat and data only. The one exception is a module whose room its built-in equipment fills (the **Greenhouse**'s grow racks): pressurised, with no crew room. |
| **M4** **[tested]** | Water tanks and beds only in pressurised modules. Beds never exceed the module's crew room. |
| **M5** **[tested]** | Thermal mass is 300 kJ/°C per grid cell; a spacecraft, light for its size, has one cell's whatever its length. |
| **M6** **[tested]** | Port ratings are positive, and heat never exceeds power. Guide: heat ≈ ⅔ of power. Truss is the trunk (15 kW / 10 kW), corridors are narrow (6 / 4), working modules sit between (8 to 12 / 6 to 8). |
| **M7** **[tested]** | Its own systems draw no more than 0.2 kW per cell, except a **Visiting payload**'s (either size), which is its sponsor's experiment and draws up to 2 kW, and the **Spin hub**'s 3 kW spin motor (R31). Guide: about 0.1 kW per pressurised cell; hubs with avionics may draw more (core node 0.2 kW in one cell); corridors and truss draw little or nothing. |
| M8 | Volume about 20 m³ per pressurised cell (corridors about 10). |
| M9 | Crew room by purpose: 2 for small and passing-through modules (core node, corridor, life support module), about one person per 20 m³ for working space (lab 4), more for living space (habitat 6). |
| M10 | Slots and hardpoints create the trade-off: more of either makes a module more useful but competes with packing it tightly. Give each module a clear job: living (beds), working (slots for racks), life support (slots and a tank), connecting (ports), or structure (hardpoints). |
| M11 | Port ratings, tanks, beds and crew room go in the module's data, never as special cases in code. |
| **M12** **[tested]** | A port is a module port unless it's marked as a **Docking port** or a **Spin port** (R31: the Spin hub's and its ring's, joining only each other). A spacecraft (escape vehicle, and later cargo ships) has exactly one port, a docking port. A module with docking ports (the docking hub) also has module ports, so it can join the station. New parts join only at ports of their own kind, and nothing may stand in a docking port's **Approach** (#298): the cells straight out from it, one wide and as long as the longest spacecraft, 3. That holds both ways, with a ship docked there or not: no module or external equipment goes in an approach, and a module with docking ports goes only where its own approaches are clear of modules, external equipment (fitted or queued), other approaches and a **Spin envelope**. A module's approaches never cross its own cells, its hardpoints' cells or each other, so its docking ports face straight out from its sides. Its length and the rule come from data (`length`), so a longer ship lengthens every approach. A docking port in an older save with something further out in its way still takes ships. |
| **M12a** **[tested]** | Module ports at opposite ends of a module are in line (#351): in the same column of its cells, or the same row, so modules joined end to end run straight. Modules placed before this rule keep their former ports (`formerPorts`), at opposite corners. A narrow module still joins a two-cell-wide one half a cell off its middle, in the game and in Camera mode alike. |
| **M13** **[tested]** | Every module is orderable in the campaign except spacecraft (they arrive by themselves), the **Docking hub** (the campaign's start) and a module only a story contract gives (the **Expandable module**, kept from the BEAM contract). Every module is in the sandbox's build palette except the docking hub, the cargo ship, the tourists' ship and the **Visiting payload** (either size); the **Escape vehicle** is there, placed at a **Docking port**, and once one is placed its seats cap the crew as in the campaign. |
| **M14** **[tested]** | It has a look in the Illustrated look, worked out from its data in `src/view/moduleLook.ts`: its silhouette from whether it's pressurised, a spacecraft, powered or long and spinning; what its cutaway shows inside from its beds (window ports, and sleeping bags on the wall with a food station; ordinary beds only where the module has gravity, in the Centrifuge ring), tank, slots, built-in equipment, docking and spin ports, and airlock. A module that holds air is a cutaway at every zoom. A spacecraft is a closed hull (#271), its kind worked out in `src/view/spacecraftLook.ts` from whether it carries people, tourists, cargo or a payload: one cell wide, with the people aboard as a number. `src/view/interior.ts` sets out the fittings: a rack a slot and somewhere to sleep a bed, then what makes it the room it is, each hung on the first stretch of wall with room for it: inside the hull, apart, and clear of its doorways, its badge and its airlock mark. Outside the Centrifuge ring nothing stands on a floor: it is strapped, clipped or fixed to a wall (#331, #332). So a new module needs no art. Its colours are hardware colours (thermal blanket, greys, dark steel, glass and lights), never within reach of a reserved colour: a network's, the docking ports' pink, the warning yellow and red, or a placement preview's. |
| **M15** **[tested]** | It has a **Module badge** no other kind has, a room colour from the design doc's list (one a player can tell from its neighbours', and never near a reserved colour), and a line of a few words saying what it does, for the build menu (#326). Everything drawn inside is strapped, clipped or fixed to a wall, except in the **Centrifuge ring**. |
| **M16** **[tested]** | It has a 3D shape in **Camera mode** (#343), built in code in `src/view/cameraShapes.ts` from its silhouette, or for a spacecraft in `src/view/cameraOutside.ts` from its kind (M14). It's a closed shape that fills its cells and stays inside them, in the same colours and with the same badge as its station look, so it's recognised from it. So a new module needs no model. |

## Equipment

| Rule | |
|---|---|
| **E1** **[tested]** | Exactly one **role**, given by its role fields. The roles so far: |

| Role | Role fields | Mount | Priority | Example |
|---|---|---|---|---|
| power | `solar` (kW) | external | 1 | solar panel |
| storage | `storage` (kWh) | internal | 1 | battery |
| air | `oxygenPerDay`, `co2PerDay` (kg/day) | internal | 1 | oxygen generator / CO2 scrubber |
| water | `recovery` (0 to 1), `waterPerDay` (kg/day) | internal | 2 | water recycler |
| cooling | `rejects` (kW) | external | 3 | radiator |
| science | `dataPerHour` (GB/h) | internal | 4 | lab rack |
| comms | `downlinkPerHour` (GB/h) | external | 4 | antenna; deep-space dish (R32, two hardpoints) |
| records | `dataStorage` (GB) | internal | 4 | data storage |
| protection | `shields` (share of **Debris strikes** it stops doing damage, 0 to 1) | external | 1 | shielding |
| publicity | `answersDisinformation` (share of **Disinformation**'s drain it stops while working, 0 to 1) | external | 4 | open-data antenna |
| growing | `foodPerOrbit` (kg of food a crop gives the hold each orbit) | internal | 2 | grow lights (built in) |
| making | `sparesPerOrbit` (kg of Spare parts made from as much Ore each orbit) | internal | 2 | fabricator (built in) |
| fitness | `exercisesCrew` (crew one kit keeps fit while it runs) | internal | 4 | exercise kit |

| Rule | |
|---|---|
| **E2** **[tested]** | It mounts where its role needs: **external** (a hardpoint) for anything that needs sunlight, open space to shed heat, or a view of Earth; **internal** (a slot) otherwise. |
| E2a | External equipment takes up the grid cell it faces (a piece that `spans` two hardpoints, both cells: R32): no two pieces can share one cell, and placing a module in that cell knocks the equipment off in the sandbox. In the campaign, where equipment is bought, docking there is refused, as is docking where an install is queued, and two installs can't be queued into one cell (#213). None hangs in a docking port's **Approach** (M12). Draw external equipment within that cell. |
| **E2b** **[tested]** | External equipment that needs a big area to do its work is longer than a cell (`length` in data, #352): it takes up that many cells straight out from its hardpoint, and E2a holds for each of them. Every piece that makes power from sunlight (the **Solar panel** and **Roll-out solar array**) is 3 cells long: a real panel making 5.4 kW is about 20 m², far more than one cell. Everything else is 1. It fits only where all its cells are clear of modules, other equipment (fitted or queued), a **Spin envelope** and docking ports' approaches: pointing at a hardpoint shows the cells it needs, those with something in the way in red, and says what's in the way. Both looks and **Camera mode** draw it as long as it is. A panel fitted before #352 where there was no room stays a cell long until it's taken off, and works as well. |
| **E3** **[tested]** | It sheds at its role's priority tier ([ADR 0004](adr/0004-power-shortages-shed-by-priority.md)): 1 keeps the crew breathing, 2 is life support that can wait, 3 is cooling, 4 is science and comms. A module's own systems are tier 1. |
| **E4** **[tested]** | It draws power unless it is a source, a store or protection. Anything active (pumps, electronics, electrolysis) draws; shielding is a passive layered panel and draws nothing, so it never sheds (tier 1 only to fit E3). |
| **E5** **[tested]** | Life support is sized for one habitat's beds (4 crew), with at most 15% headroom. This keeps "one habitat, one life support set" as the unit players reason in. |
| E6 | Every piece of equipment makes heat equal to the power it draws. No special heat values. |
| E7 | Recovery below 100% always. Recycling loses something, so resupply or better parts matter later. |
| E8 | Crew-tended equipment states its crew ratio (lab racks: one crew member tends `RACKS_PER_CREW` = 2). |
| **E10** **[tested]** | A **Prototype** is marked `prototype`: it can't be ordered on a launch, and comes only as a reward, to the cargo hold. It does what an orderable part does (the same role), better (a bigger figure). |
| **E11** **[tested]** | **Shielding** (#157) covers the whole face of the **Module** its hardpoint is on, and the external equipment on that face: so a face with no hardpoint can't be shielded, and that's a layout choice. Equipment can name the chapter it's first orderable in (`chapter`); shielding comes with chapter 3, when **Debris strikes** begin. It's heavy for its size (300 kg, a whipple panel set) and costs $3M: two to four of them are a launch's worth. |
| **E12** **[tested]** | A piece marked `builtIn` comes with a module (named in the module's `builtIn`) and only with it: it can't be ordered, installed or taken out, and fills one of the module's slots from the start. |
| **E13** **[tested]** | It has a hardware look in the Illustrated look (#269), worked out in `src/view/equipmentLook.ts` from its role and where it mounts: solar cells, white radiator panels, a dish or a shield plate outside a module; a rack or box face with a lamp inside one, its face saying what it does. Pieces with different jobs, and a Prototype beside its ordinary version outside, look different. So a new piece needs no art. Its colours are hardware colours, never within reach of a reserved colour (M14). What it shows (a panel turning to the sun and dark in Eclipse, a radiator's glow, a lab rack's blinking lamp) follows the station's readings, and never changes the simulation. |
| E14 | It has a line of a few words saying what it does, for the build menu, and can be told from other equipment without colour (#326). Tested once #326 is built. |
| **E15** **[tested]** | Outside a module, it has a 3D shape in **Camera mode** (#343) of its own, built in code in `src/view/cameraOutside.ts` from its hardware look (E13). It stays inside the cell it takes up, or all of them for a piece that's longer (E2b) or across two **Hardpoints**, and fills its length: the picture matches the game. |
| E9 | Ratios between partner parts are deliberate and written next to the data. Today: 1 antenna keeps up with 3 lab racks; 1 radiator (3 kW) rejects a little over half a solar panel (5.4 kW); 20 GB of storage is about 5 hours of a full lab. |

## Naming (N1) **[tested]**

- Ids are kebab-case (`life-support`, `water-recycler`).
- `short` is 2 to 5 capitals or digits, unique among modules (it's drawn on the module).
- Names are unique, and in sentence case ("Life support module").

## Challenges (C1) **[tested]**

- A length in orbits, at least one **Hold** or **Goal**, and a one-line brief ending with a full stop (100 characters at most).
- Each challenge leans mainly on one system, so the set covers power, heat, life support and data.
- Prove a new challenge winnable: add a test to `src/sim/winnable.test.ts` that builds a station and wins it. Where the challenge is meant to need something (Night shift needs batteries), add a test that it's lost without it.
- Keep the hold grace (`CHALLENGE_LAPSE_TICKS`) shorter than eclipse, or holds can lapse all night.

## Contracts (C2) **[tested]**

- A contract names a fictional sponsor and says what's needed and why in one sentence (120 characters at most).
- It uses the challenges' holds and goals, timed from acceptance, with a length in orbits.
- It has a kind of work as well as its payment (commercial or research): **Service** (keep something running for its length), **Build** (have something done by its deadline), **Host** (take a payload or visitors aboard) or **Experiment** (run one in a lab rack). An experiment makes it an Experiment contract. **[tested]**
- A Build contract's holds are targets: it's met the moment they all hold at once, and fails only at its deadline. A Build template is offered only when the station doesn't meet it yet. **[tested]**
- A Host contract brings a **Visiting payload** or **Visitors**, launched free by its sponsor at the first launch window after it's accepted. They dock at a port the player picks, stay for its stay (`host.stay` orbits), then leave, freeing the port. Its holds are judged only while they're docked; its length is the stay plus `HOSTING.slackOrbits` for the launch and docking, so a payload with no port to dock at lets time run. **[tested]**
  - A payload is judged by the payload holds: powered, below a temperature, and linked to a working antenna.
  - Visitors need a bed, air, food and water like crew, but do no jobs, tend no racks and don't raise the **Contract limit**. They're judged by everyone aboard having a bed. A visitor template pays `HOSTING.visitorPay` (2 to 3) times a Service template's rates; a **Wish** met at the end of the stay pays `HOSTING.wishBonus` (25%) more. **[tested]**
- A **Reward choice** is money, public interest, money off an unlock, or something in kind (`REWARDS_IN_KIND`): supplies to the cargo hold, a launch credit (off the next launch's vehicle, offered only on contracts paying at least `minMoneyForLaunch`), or a crew member who joins the next crew launch (offered only with a bed spare). **[tested]**
- Keeping the payload as a **Prototype** is offered only by National and Flagship sponsors with standing trusted or better, on demanding payloads (a large payload, kept cool and linked). It's kept only after a clean stay, with no hold ever lapsing; otherwise its money is paid. **[tested]**
- It has terms: a reward when met, and a penalty when missed or abandoned. A commercial contract pays more than it fines.
- A **Retainer** is a Service template marked `retainer`: holds only, no goals, complications, reward choices or leaning bonus. It has no end date: it pays `perOrbit` at each orbit of its run while its holds are met, its length is its minimum term (`RETAINER.minOrbits`, 6), and its fee is `RETAINER.feeOrbits` (3) orbits' pay. Ending it within the term costs the fee; after it, ending is free and counts as met. A hold breaking past its grace is a lapse; `RETAINER.lapsesToEnd` (2) lapses end it, with the fee only within the term. **[tested]**
- A **Rush offer** is, at `RUSH.share` (1 in 8) of an orbit's new offers, a Service template's contract sized for `RUSH.orbits` (2 to 4), paying `RUSH.pay` (1.5) times as much (its fee, bonus and complication pay scaled with it), with no reward choice. It's withdrawn `RUSH.offerOrbits` (1) after it's offered. **[tested]**
- A **Programme** (`PROGRAMMES`) is 2 to 4 templates of different kinds of work for one story sponsor, offered from its chapter once its tier is open, its first step like a story contract. A met step brings the next onto the board, waiting `PROGRAMME.waitOrbits` (4) and never withdrawn as the oldest; letting it expire, or failing a step, ends the programme with no other cost. The last step met pays the programme's bonus and raises standing a further level. Each tier has 1 or 2. **[tested]**
- A contract the starting station already meets pays at most $5M, rushed or controversial alike. **[tested]**
- Once met, a contract rests off the board for `BOARD.restOrbits` (12 orbits).
- Every **Sponsor** has a **Sponsor tier** (`SPONSOR_TIERS`): **Local** always offers, **National** from public interest 40, **Flagship** from 65. A bigger tier pays more (`pay`) and steps beyond the station more often (`extraStep`). A story contract's sponsor is listed in `STORY_SPONSORS` with its tier. **[tested]**
- Every sponsor has a **Leaning**: the kinds of work it offers most, and what it rewards: speed (met with at least a quarter of its time left), quality (an experiment at 80% or better) or reliability (no hold ever lapsing). A generated contract whose work can earn it carries a bonus of `LEANING.bonusShare` of its reward. **[tested]**
- Sponsors speak in their tier's voice (`SPONSOR_VOICES`): a pitch on each generated offer, and a word when one is met. The humour is gentle, about types of institution; never a real organisation, named or thinly disguised. A sponsor's name comes from `SPONSOR_WORDS`, by kind and tier; no first word there is also a story sponsor's, so no name is both (#222). **[tested]**
- A **Controversial contract** comes from a template marked `controversial`: defence or surveillance work, offered from chapter 3 by a National **contractor** sponsor. A generated offer is controversial at `CONTROVERSIAL.share`, which rises with public interest: none below 40, 0.1 at 40, up to 0.25 at 80. It pays `CONTROVERSIAL.pay` (2 to 3) times the money, its fee, bonus and complication pay scaled with it. Accepting it costs its public interest (`CONTROVERSIAL.publicInterest`, 8 to 14), with news, and lowers standing with every Flagship sponsor by a level; the card shows that cost. Its words are straight: no voice, no jokes. **[tested]**
- A new offer prefers a kind of work the board isn't showing. **[tested]**
- The board offers only contracts the station could meet with what it has or can order (an experiment needs a lab, joined or on its way), plus at most `BOARD.teasers` it can't meet yet, shown greyed and not acceptable. **[tested]**
- The first board, and each new chapter's, holds `BOARD.min` to `BOARD.max` offers (3 to 4). After that one new offer arrives every orbit; when the board then holds more than `BOARD.max` that aren't teasers, the oldest one not taken is withdrawn. **[tested]**
- The **Contract limit** is `BOARD.limitBase` (2), plus one for every `BOARD.crewPerContract` (2) crew aboard, plus `BOARD.missionControlContracts` (2) with the Mission control unlock. Contracts already running over the limit carry on. **[tested]**
- There are more contracts than a full board holds, and at least one starter for the first board.
- Contracts after the first board are generated from **Contract templates** (`src/sim/templates.ts`), and every generated contract obeys these rules. **[tested]** A template:
  - is one kind of real station work (a sleep study, cool flames, Earth imaging), with a fictional **Sponsor** of the right kind; a company is named for its trade. It declares its kind of work; Service and Build templates are offered from chapter 1, Host and Experiment templates from chapter 2, except one simple Host template (the student payload: powered and kept cool, no antenna) offered from chapter 1 as an introduction to hosting;
  - demands only the shared holds and goals or an experiment, as ranges the generator sizes from the station: at, or a step beyond, what it meets, never past what it can order. A temperature is never colder than `COLDEST_TARGET` (22 °C, 1 °C above the set point cooling holds modules at), and a complication never tightens one past it. Holds: crew, racks, cooler than; and, from the layout, equipment fitted (what it has, plus one or two where it has free hardpoints), a module online and one module cooler than (each a module it has, if it has any of those asked about), and docking ports free (one, or two if it has them); and, in geostationary only, antenna downlink kept spare (one antenna's worth, or two). Goals: data sent;
  - has at least three brief shapes and two titles; a brief is one sentence of 120 characters or less once its blanks are filled ({crew}, {racks}, {celsius}, {gb}, {orbits}, {hours}, {min}, {max}, {count}, {equipment}, {module}, {ports});
  - pays a base, plus a rate per point of difficulty and per orbit; a penalty is a share of the reward (under 1 for commercial work);
  - rounds what it asks: crew and racks in 2s, whole °C, data in 5 GB steps, money to $0.5M.

## Experiments (C3) **[tested]**

- A research contract carries an experiment instead of holds or goals: rack-hours, a temperature band around the 21 °C set point, and GB of results to send. It runs only in a lab rack fitted in a lab.
- Its reward is mostly **Public interest**, scaled by quality; its penalty is public interest. It passes at its own pass mark: `EXPERIMENT_PASS` (60%), or a Flagship sponsor's `FLAGSHIP_EXPERIMENT` (a 2 °C band and 70%). **[tested]**
- A tick counts towards quality only if the rack is powered and tended, its lab is in the band, and the lab isn't **Disturbed**: by a spacecraft docking, unloading or waiting to undock at a port on the lab or a module joined to it; by a spacewalk going out from the lab or a module joined to it; or by a crowded lab (its crew room full). **[tested]**
- Its rack-hours fit in under half its deadline, leaving time to set up and send the data.

## Unlocks (U2) **[tested]**

- An unlock says what it gives in a sentence, which chapter makes it available, and what developing it costs in money and orbits. Either both are zero (ready as soon as it's available) or both are positive.
- An unlock can gate a module or a piece of equipment: it can't be ordered until the unlock is developed (the **Open-data antenna**, #202).
- Every module the campaign doesn't start with is behind an unlock (the escape vehicle arrives with its crew instead; visiting payloads come with their contracts; the expandable module is a story contract's reward). The core node is orderable from chapter 1, as a junction to branch the station.

## Costs and launches (L1) **[tested]**

- Every module and piece of equipment has a mass (kg) and a price ($M) in `MODULE_COSTS` and `EQUIPMENT_COSTS`. Start from the real part's mass; prices are the hardware, not the ride.
- Every piece of equipment fits on the smallest cargo vehicle. Modules need a vehicle that can carry one. A crew vehicle's seats match the escape vehicle it docks as.
- Supplies cost by the kg (`SUPPLY_COSTS`); the launch price covers the ride.
- A bigger cargo vehicle costs more. A launch arrives by the time the next window opens.

## Story (S1) **[tested]**

- Text lives in data, like parts: news, and later briefings and contracts.
- News that moves **Public interest** says why in a sentence or two (160 characters at most), starting with a capital and ending with a full stop. `{module}` becomes the module's name.
- No single event moves public interest by more than 25 points.

## Chapters (S2) **[tested]**

- A chapter has a title, a briefing of 1 to 4 short paragraphs (260 characters at most each), milestones with a label each, a public interest reward for finishing it, and guided first steps.
- A milestone that needs a module only comes once that module's unlock is available.

## Checklists

### Adding a module

1. Add the entry to `MODULE_TYPES` with every field (the type system requires them).
2. Follow M1 to M11, then run `npm test`. The content rules test it automatically.
3. Check it on screen, in both looks: does its short label fit, are its ports and hardpoints readable, and does its illustrated look (M14) say what it is?
4. Add a build test if it introduces a new placement case.
5. Record any bend from real figures in the balance changes list.

### Adding a piece of equipment

1. Give it an existing role if one fits; otherwise see "Adding a role" below.
2. Add the entry to `EQUIPMENT_TYPES`, with its role fields, mount (E2), priority (E3) and draw (E4), and a `shortName` if its name is too long for a button.
3. That's all: its roles come from its figures (`rolesOf` in `src/sim/equipmentRoles.ts`), it's drawn and coloured by its primary role (`src/view/equipmentLook.ts`), and the launch planner lists it in its primary role's group. Every piece of equipment must do at least one thing: there is no "other" group to fall into. **[tested]**
4. Run `npm test`.

### Adding a role (new kind of equipment behaviour)

This is code, not just content, so it is a design decision.

1. Add the role field(s) to `EquipmentType` with units in the doc comment.
2. Add the role to `ROLES` in `content.test.ts` with its mount and priority, and to the table above.
3. Add it to `ROLE_FIGURES` in `src/sim/equipmentRoles.ts` (its figure, and where it ranks as a primary role), and give it a colour and shape in `src/view/equipmentLook.ts`.
4. Implement it in the system it belongs to (`power.ts`, `heat.ts`, `lifeSupport.ts`, `data.ts`), reading the field from data.
5. Test it through the core's public interface.

### Adding a resource

The largest change. Plan it with `/grill-with-docs` first.

1. Add it to `Resource` and to `carries()` (which modules carry it).
2. Decide R1: limited at connections (add a rating to every module's `capacity`) or unlimited (record why in ADR 0003).
3. Decide R3: its warning limits, in data, and whether it counts towards going offline.
4. Give it a network colour (R4), an overlay with a key, and status rows.
5. Add its state to `Station`, bump `SAVE_VERSION`, and teach `loadStation` to upgrade older saves. The save guard test fails until you do.
6. Add its reference figures and any bends to [design.md](design.md).

### Adding a challenge

Add it to `CHALLENGES` following C1, then add a test that wins it.

### Adding a hold kind

1. Add it to the `Hold` type in `src/sim/content.ts`.
2. Give it one entry in the hold table (`HOLD_KINDS` in `src/sim/challenge.ts`): its label, its reading, its value in words, its fields as a save keeps them, and how a complication tightens it, if it can be.
3. If templates ask for it, add the demand to `Demand` in `src/sim/templates.ts` and its sizing to `SIZE` in `src/sim/generator.ts`.
4. Add a sample to `src/sim/holdKinds.test.ts`: that test fails until every kind has one.

## Where the numbers live

| What | Where |
|---|---|
| Module and equipment figures | `MODULE_TYPES`, `EQUIPMENT_TYPES` in `content.ts` |
| Crew needs | `CREW` |
| Priorities and battery floors | `BATTERY_FLOORS`, `MODULE_SYSTEMS_PRIORITY`, `LOWEST_PRIORITY` |
| Wear, failures and servicing | `WEAR`, `SERVICE_SPARES`, `REPAIR_SPARES` |
| Fire, smoke and extinguishers | `FIRE`, `SMOKE`, `EXTINGUISHER`, `REFIT_SPARES`, `BURST` |
| Reserve and the Launch stand-down | `RESERVE`, `STAND_DOWN` |
| Warning limits and grace | `TEMPERATURE_LIMITS`, `AIR_LIMITS`, `WATER_LOW_FRACTION`, `FOOD_LOW_ORBITS`, `OFFLINE_AFTER_TICKS` |
| Heat behaviour | `NOMINAL_TEMPERATURE`, `HEAT_LEAK_KW_PER_C`, `HEAT_RECOVERY_SECONDS` |
| Crew tending | `RACKS_PER_CREW` |
| Challenges | `CHALLENGES`, `CHALLENGE_LAPSE_TICKS` |
| Masses, prices, vehicles and windows | `MODULE_COSTS`, `EQUIPMENT_COSTS`, `SUPPLY_COSTS`, `LAUNCH_VEHICLES`, `LAUNCH_WINDOW_ORBITS`, `LAUNCH_TRANSIT_ORBITS` |
| Chapters, briefings, milestones and guided steps | `CHAPTERS` |
| Unlocks and the robotic arm | `UNLOCKS`, `ROBOTIC_ARM` |
| Contracts and the board | `CONTRACTS`, `BOARD`, `EXPERIMENT_PASS` |
| Campaign economy and news | `CAMPAIGN_ECONOMY`, `PUBLIC_INTEREST_EVENTS` |
| How a campaign starts | `CAMPAIGN_START`; the starting layout in `campaign.ts` |
| Game clock | `TICKS_PER_ORBIT`, `SECONDS_PER_TICK`, `DAY_FRACTION` in `time.ts` |
| Why the numbers differ from reality | balance changes list in [design.md](design.md) |
