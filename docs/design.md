# Earthstar: game design

_Settled in a design grilling session on 2026-11-26. Terms in **bold** are defined in [GLOSSARY.md](../GLOSSARY.md)._

## Pitch

A browser game about designing a space station in grounded, near-future sci-fi. You are the engineer. The fun is the layout: every part you add has physical connections and side effects on its neighbours, so where things go matters as much as what you build.

## Pillars

1. **The layout is the puzzle.** Components connect at fixed points and affect what's around them (a reactor makes power, but also heat that leaks into the crew quarters next door). Packing tightly saves connections but costs outside surface for power and cooling.
2. **Plausible, not fantastical.** Start from real-world figures (oxygen per person, solar output, recycling rates) and only bend them for fun, writing down every change.
3. **Watch it run.** Real time with pause, so you see resources flow and failures cascade.
4. **Failure teaches, it doesn't end the game.** Problems are local and recoverable. Game over only if the whole station is abandoned.

Each **Chapter** of the campaign has at least one goal that only a layout change can meet: its new systems must press on where things go, not only on choices in menus. The campaign's autopilot shows it, by failing that goal with the station it built in the chapter before (decided 2026-12-04, after the design critique found chapter 5 needed none).

## Inspirations

**Planetbase** (Madruga Works, 2015) is an inspiration, not a model: Earthstar is its own game, and copies none of its content, names, art, buildings or rules. What it inspired is a feeling. In a base where every module is joined to the next, layout decides whether the colony breathes, and a self-sufficient base is the long goal. Orbitwright takes that feeling into orbit and goes its own way: an economy of sponsors, contracts and public interest; engineering detail (heat, power shedding, pressure, wear, data); orbital mechanics (eclipse, launch windows, attitude); and authored chapters in place of a single sandbox goal.

What its players say (Gamewise, 100 of its 10,526 Steam reviews, 79% positive, read on 2026-12-18), and what it means for us:

- **Praised: the early game's stakes.** "More fun in early game when stakes are high and your colony can fail." A quick rush to build, then "something small that needs your attention before it becomes a big problem." Ours: chapters 1 and 2 keep money tight, and warnings come before anything fails (grace before **Offline**).
- **Praised: a calm, readable loop.** Relaxed sessions, a clean interface "where most mechanics have a visible reason." Ours: pause and speed controls, overlays, and every refusal saying why.
- **Top complaint: colonist AI.** Colonists starve beside food, block doors, and leave the injured lying. Ours: crew are counts in modules, not walkers. Jobs are worked in a fixed, visible order, so a death is always a layout or planning failure the player can see. This is a reason to keep "Individual walking crew" deferred.
- **Complaint: a repetitive late game and too little content.** Past the early game, the loop is balancing resources as the population grows. Ours: each chapter adds a system that presses on layout, and Campaign complete leads to geostationary orbit and Free play. Free play is where this risk lives.
- **Complaint: small layout changes can collapse the colony, and connections are confusing.** Ours: Hard's cut networks are opt-in, the bottleneck overlay shows what a module carries, and a broken hold or warning names its cause.
- **Complaint: disasters compound into total loss.** Ours: a seeded threat budget paces strikes, the crossing is announced in advance, and Easy turns off all damage but the first leak and fire, which teach.
- **Asked for: more management detail.** Players want building usage, per-colonist needs, and why things happen. Ours: the inspector's readouts and the Ledger. More per-crew detail would help as **Fatigue** and crew records grow.

**Surviving Mars** (Haemimont Games, 2018) is also an inspiration, not a model, for the look: Earthstar copies none of its art, buildings or style. What it inspired is a strong, consistent art direction that makes a world memorable, and day and night you can see. Its 1960s space-age style suits its Mars; ours suits grounded, near-future engineering (see **Look**). Its players (Gamewise, 100 of its 29,428 Steam reviews, read on 2026-12-19) call its visuals appealing, atmospheric and calming, and its interface heavy on micromanagement; 94 of the 100 were about its paid relaunch, so the sample says little else.

**Space Haven** (Bugbyte, 2020) is an inspiration, not a model, for rooms full of life: Earthstar copies none of its art, objects or rules. Its ships are cutaways seen at an angle, packed with objects, and each room's colour and light say what it is. What its players say (Gamewise, 100 of its 11,708 Steam reviews, 60% positive, read on 2026-12-24), and what it means for us:

- **Praised: charm.** "Ships and stations feel like miniatures." Ours: a station should be a pleasure to look into, not only to read.
- **Praised: building where layout matters,** and air, smoke and temperature that spread through it. Ours: the same puzzle, with modules in place of tiles.
- **Complaint: the view gets in the way.** Tall walls at an angle make things hard to select and place, and some players find ships too dark. Ours: nothing drawn may hide a slot, port or crew member, and rooms stay readable in **Eclipse**.
- **Complaint: colours.** Its colour-blind mode still leaves the gas colours hard to tell apart. Ours: nothing is told by colour alone.
- **Complaint: a thin late game and a slow, wordy tutorial.** Ours: Free play's **Ambitions** and eras, and short guide steps.

**The Last Starship** (Introversion Software, 2026) is also an inspiration, not a model, on the same terms. It's the closest to our view: a flat, top-down grid, with thick pale walls that show a little of their face, and large outlined objects standing on a plain floor. It also switches to a plain schematic. What its players say (Gamewise, 100 of its 1,806 Steam reviews, 62% positive, read on 2026-12-24), and what it means for us:

- **Praised: designing.** "I have very happily spent more time designing ships and stations than I have actually playing the game." Power, oxygen and pipes have to work, not only look right. Ours: the layout is the puzzle.
- **Praised: a simple, cohesive 2D look.** Flat and top-down can have charm without 3D.
- **Complaint: walls hide things,** and an early review found that drawing walls with a face in a top-down view made some places hard to build in. Ours: depth stays low, and never covers a cell that can be used.
- **Complaint: missing information.** Players can't find what a part needs. Ours: a part says what it is and needs where it's chosen and where it stands.
- **Complaint: little to do after 10 to 15 hours.** The same risk as Planetbase's, and the same answer.

## Player and structure

- **Role:** architect and engineer, with a light tycoon layer. Crew and money are pressures on the layout, not the main event.
- **View:** 2D top-down grid, one flat plane (no decks). 3D may come later once the direction is proven, which is why the simulation is kept separate from rendering ([ADR 0001](adr/0001-typescript-sim-core-separate-from-rendering.md)).
- **Time:** real time with pause and speed controls (pause, 1x, 3x, 10x) on a fixed, deterministic tick ([ADR 0002](adr/0002-deterministic-fixed-tick.md)).
- **Modes:** a long **campaign** that grows one station from a seed module, plus a **sandbox**. Hand-made scenarios can come later as content.

## Building

- **Modules** are rectangles on a square grid (1x1 node, 1x3 corridor, 2x3 habitat and so on). Each has **ports** at fixed points on its edges, and two modules join only where their ports line up. The ports at a module's two ends are in line (#351, rule M12a), so modules joined end to end run straight; they used to be at opposite corners, which stepped every station sideways. A station built before then keeps the ports it had. The game and Camera mode draw one layout, so neither moves a module to look better than the other: a narrow module still joins a wide one half a cell off its middle, in both.
- Inside, each module has **internal slots** for **equipment** (scrubbers, batteries, lab racks).
- Outside, each module has **hardpoints** for external equipment (solar panels, radiators, antennas). A hardpoint is **blocked** if another module is attached on that face.
- **Solar panels are three cells long** (#352, rule E2b), straight out from their hardpoint, in the game and in Camera mode. They used to fill one cell, several times too small for the power they make, and making them longer only in Camera mode would have shown a station the player hadn't built. The game shows the cells a panel needs before it's fitted, and what's in the way. So power now takes room, and a truss out in the open is worth more. A panel on an older station with no room to grow stays short, and still works.
- **Truss** is unpressurised: it carries power, heat and data but not air or crew, and has many hardpoints. It's the cheap way to hang panels and radiators away from living space.

## Resources and networks

Modules joined by ports form one shared **network** per resource. Each **connection** has a capacity limit, so bottlenecks are part of the layout. There's no hand-routing of pipes or cables ([ADR 0003](adr/0003-shared-networks-not-routed-conduits.md)).

| Resource | Made by | Used by | Tension |
|---|---|---|---|
| Power | Solar panels (sun only), batteries (store) | Almost everything powered | Orbital night: storage must cover the dark side |
| Heat | Everything powered, crew | Removed by radiators | An unbalanced loop warms every module on it; a little heat also leaks into directly attached modules |
| Air (O2 / CO2) | Oxygen generator / CO2 scrubber | Crew | Recycling below 100%, needs power |
| Water | Water recycler, resupply | Crew, oxygen generation | Recycling below 100% |
| Data | Lab racks | Sent to Earth by antennas | Stored on board until downlinked; in the full game, ground contact is only part of each orbit |

Only **pressurised** modules join the air network. Unlike the other resources, air isn't one shared pool: each pressurised module has its own O2 and CO2, and fans slowly mix it with attached modules, so a crowded habitat far from the scrubber goes bad first ([ADR 0005](adr/0005-per-module-air.md)). Water is pooled per network in tanks built into some modules. Food and **Spare parts** came later. Fuel for reboosts and radiation as resources are deferred: neither is in the game.

### Data

Lab racks make data only while powered and tended: each crew member tends two racks, so a full four-rack lab needs two crew. Data storage holds it and antennas send it to Earth, both needing power. Whatever has nowhere to go is lost and counted. Data has no limit at connections, like water. Ground contact is constant in the prototype; contact windows for part of each orbit come with the full game.

### Bottlenecks

Each **connection** carries only so much: the lower of its two modules' port ratings. Truss is the trunk (15 kW of power, 10 kW of heat), corridors are narrow (6 kW, 4 kW), and the other modules sit in between (8 to 12 kW, 6 to 8 kW). Power and heat are routed through those limits, so a station with power to spare can still leave modules short if everything funnels through one corridor, and radiators can't cool modules whose heat can't reach them. The power and heat overlays draw every connection filled by how much of it is in use, with bottlenecks in red; the Limits overlay (B) shows every connection at its busiest across power and heat, tags each bottleneck with what it limits (P, H), and marks modules left short of power. Air connections are fans that swap air by difference in concentration, so they never fill up and aren't shown. Water pipes have no limit ([ADR 0003](adr/0003-shared-networks-not-routed-conduits.md)).

### Power shortages

When a power network can't meet demand, equipment is **shed**, one item at a time, in priority tiers, like an ISS load-shed list ([ADR 0004](adr/0004-power-shortages-shed-by-priority.md)): science and comms go first, then cooling, then water, and the oxygen generator and the modules' own systems last. Each tier may run batteries down only to its own floor (50%, 30%, 15%, empty), so life support outlasts the labs through **eclipse**. Shed equipment restarts once sunlight alone covers it or the batteries are full. Priorities and floors are data; player-set priorities may follow if playtests ask for them.

### Reference figures (starting points, to be tuned)

Approximate real-world values to start balancing from. Every deviation goes in a "balance changes" list in this document. The rules new parts follow (units, resources, module and equipment rules) are in [content-rules.md](content-rules.md).

- Oxygen: about 0.84 kg per person per day. CO2 produced: about 1 kg per person per day.
- Water: roughly 3 kg per person per day for drinking and food, before hygiene.
- ISS-class water recovery: 93 to 98%. Prototype recyclers sit around 85 to 95%, with better ones as upgrades.
- Low Earth orbit: about 92 minutes per orbit, up to about 36 minutes in shadow (around 40%). Sped up so one orbit takes a couple of minutes at 1x.
- Sunlight at Earth's distance: about 1,361 W per m², of which older panels turn roughly 14 to 30% into power.

### Balance changes

Every place the game departs from the reference figures, and why.

- **Small water tanks.** Habitats hold 5 kg of water and life support modules 10 kg, a few bottles' worth. At real rates (about 3 kg per person per day, roughly 16 orbits a day) realistic tanks would only run dry after hundreds of orbits. With small tanks, 4 crew with no recycler run dry in about 20 orbits, so recycling matters within a sitting. _Provisional: see whether this feels right in play._
- **Low thermal mass.** Modules take about 300 kJ to warm by 1 °C per grid cell, far less than a real module's ~10 MJ/°C. This is so 1 kW of unshed heat reaches the yellow limit in about an orbit rather than a day.
- **Small radiators.** A radiator rejects 3 kW, against about 14 kW for an ISS radiator wing, to keep numbers at the prototype's scale.
- **Stylised data rates.** A lab rack makes 1 GB an hour, an antenna sends 3 GB an hour and data storage holds 20 GB. These are round numbers chosen so one antenna keeps up with three racks and a full lab fills storage in about five hours; real ISS science data volumes are far larger and vary wildly by experiment.
- **Crew rates are real**: 0.84 kg O2 used, 1 kg CO2 made and 3 kg water used per person per day, plus 100 W of body heat. CO2 builds to the yellow limit within a few orbits without a scrubber, as on the real ISS, where CO2 is the fast danger.

## Crew

The first version uses an abstract **headcount** per module: modules need N crew and crew need air, water and a habitat. Total crew is capped by habitat beds, and each module has room for a set number at once (habitat 6, lab 4, core node, corridor and life support module 2 each), which also limits where evacuated crew can go. Individual crew who walk around, with needs and repair jobs, come later.

## Failure

- Removing a module is instant and free, but refused while it has crew aboard or if the habitats left couldn't sleep everyone; move or reduce the crew first, so removal never strands anyone.
- Each module has thresholds for temperature, air (O2 and CO2), water and power. Crossing them raises a **yellow** then a **red** warning, and every current warning is listed in the alerts list.
- A module that stays red for a quarter orbit (about 30 s at 1x) goes **offline**. A countdown shows how long is left, and dropping back below red calls it off. While offline it makes, uses and stores nothing (on Standard its crew-mates can still drink what its water tank already holds, but the tank isn't refilled until it recovers), and its crew move to the nearest reachable modules that are online with nothing in red, filling each up to its room. If they don't all fit, the station is abandoned.
- Some conditions only count with crew aboard. Temperature always counts. Air and water only count when the module has crew, because they only harm people: an empty module with stale air shows a warning but doesn't count down.
- Power never takes a module offline by itself. A dark module is a red warning, and the harm comes through its effects: scrubbers stop, radiators stop.
- An offline module recovers automatically once every reading that counts is back below yellow. Repairs needing crew or spare parts come with the full game.
- **Difficulty** ([ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md)) decides what an offline module does to the networks it sits on. On **Standard** its hull still carries power, heat, air and water through to the modules beyond. On **Hard** it cuts them, splitting the station.
- The station is **abandoned**, the only game over, when crew must leave a module and nowhere fit is reachable. The banner says what drove them out.

## Campaign

_Designed in a design session on 2026-11-30, after the prototype proved the layout puzzle fun. Terms in **bold** are in the glossary; the economy is [ADR 0007](adr/0007-campaign-economy-money-and-public-interest.md), crew time [ADR 0008](adr/0008-crew-time-is-a-job-queue.md), difficulty [ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md)._

The **Campaign** grows one station in a chosen starting **Orbit**, through **Chapters** that end in a **Self-sufficient** station; play can continue after. It runs on the same continuous, deterministic clock as the sandbox (pause, 1x, 3x, 10x), and shares its simulation: campaign systems are simulation features that the **Sandbox** leaves switched off.

### Arc

| Chapter | Milestones | New |
|---|---|---|
| 1. Seed | Keep the 2 starting crew safe for 3 orbits; get a first launch to the station, then install something from it; finish a first commercial contract | Money, launches, installing, contracts |
| 2. Science station | Dock a lab and hook it up; pass four experiments at 60% or better (two before #204); grow to 4 crew (a second **Escape vehicle**) | Experiments; the airlock module; the robotic arm becomes available |
| 3. Open for business | Seal off and patch a first **Leak**; fit **Shielding** on the front; reach $5M an orbit of funding; come through the **Debris crossing** without being **Abandoned** | **Hatches**, **Leaks**, **Debris strikes**, **Spare parts**, **Shielding**, **Attitude**; **Controversial contracts** start |
| 4. Keep it running | Service a first piece of **Equipment**; put out a first **Fire** with **Extinguishers**; hold public interest at 70; come through a **Launch stand-down** without being **Abandoned** | **Wear**, **Service**, **Fires**, **Smoke**, **Extinguishers**, **Bursts**, the **Reserve** |
| 5. Breakthroughs | Deliver a **Breakthrough**; hold public interest at 80 for 5 orbits after it (85 before #204); reach Favoured **Standing** with a **Bloc**; have 2 scientists and 2 engineers aboard | **Crew roles**, **Breakthrough programmes** and the **Long run**, **Partners** as two rival **Blocs**, **Scrutiny**, **Disinformation**, **Escalation** |
| 6. Self-sufficient | Run a set number of orbits without a supply launch | The **Greenhouse**, the **Harvester** (abstract: delivers ice and ore on a schedule) and **Workshop**; Partner unlocks |

Chapters are data (briefing, milestones, a public interest reward, guided first steps). Milestones stay met once met; finishing a chapter raises public interest and makes the news, then opens the next chapter and redraws the contract board for it, so the board offers what the new chapter and the raised interest open (#217); a Programme's waiting step stays on it. Then the next briefing opens. Research contracts are offered from chapter 2. A save is kept from the start of each chapter.

### Starting station

A small working station that just holds 2 crew through eclipse: a **Docking hub** (a basic **Airlock**, with **Docking ports** east and west for spacecraft and module ports north and south), habitat, life support module (oxygen generator / CO2 scrubber, water recycler), truss with 2 solar panels, a battery, 2 radiators (one on the truss, one on the life support module: with only one, the life support module warns every eclipse), and one **Escape vehicle** docked at the hub's west docking port, leaving the east one free. Plus some **Money**, first **Supplies**, and a first contract offered. Exact contents may vary by orbit.

### Economy

- **Money** is the one currency. **Commercial contracts** pay lump sums on delivery. **Research contracts** pay little but earn **Public interest**.
- **Public interest** (0 to 100, starting near 30) sets **Funding**, paid every orbit as a base plus an amount per point. It rises with research results (more for higher quality), **Breakthroughs** that help people on Earth (medicine, technology), finished chapters and milestones; it fades slowly on its own and drops sharply with failures (modules offline, evacuations, failed research contracts) and **Controversial contracts**. **News** explains every event that moves it; the slow fade shows in the **Ledger** instead, so it doesn't fill the news every orbit.
- **Operating cost** each orbit, set by crew and modules, is paid from funding. Debt blocks purchases but never ends the game. It's one setting to switch off if playtests find it adds nothing.
- **Contracts** come from a board of 3 or 4 offers, some tied to the chapter. It gains one new offer each orbit; past 4, the oldest one not taken is withdrawn. Each chapter opens with a fresh board. A contract asks for the challenges' own holds and goals, timed from when it's accepted. Several can run at once, each with a deadline; missing one costs a fee (commercial) or public interest (research). **Controversial contracts** are rare, clearly flagged with their money and public-interest cost before accepting, never required, and covered by the news.
- **Unlocks** are made available by contracts, chapters and public interest, then developed for money before they can be bought: new modules (airlock, greenhouse, workshop), better equipment tiers, launch vehicles, the robotic arm, shielding. In the first build:

  | Unlock | Available | Develop |
  |---|---|---|
  | Airlock module | chapter 1 | $15M, 5 orbits |
  | Lab | chapter 2 | nothing: ready at once |
  | Robotic arm | chapter 2 | $40M, 8 orbits: fits external equipment with no crew, one job at a time, taking twice as long as a spacewalk |

### Science

Science is **Experiments** with a quality, not raw data. A contract's experiment needs rack-hours in a chosen lab under conditions (power never shed, temperature in a band, crew tending); quality is the share of run time every condition held; it passes above a mark (such as 60%) and is delivered when its data reaches Earth. Quality scales the reward. Run time counts while the experiment is assigned to a rack; it makes progress only while the rack is powered and tended, so a shed or untended rack costs quality and time. It can be paused or moved to another rack without losing progress. Once passed, it has its own results to send, held aboard in its lab: antennas on the lab's data network send them ahead of anything in data storage, and it's delivered when they're all sent, racks running or not. Two passed experiments send two lots (#220). A quiet, well-cooled, well-powered lab earns more: the layout puzzle applied to science. Vibration conditions and experiments needing particular lab equipment come later.

### Getting parts and people up

- **Launches** are vehicles with a mass limit and a price, flying in **Launch windows** (every few orbits in LEO, rarer elsewhere), arriving after a transit. Parts and supplies have mass; vehicle types unlock over time, up to heavy lifters that carry whole modules.
- **Crew** arrive on crew launches; their spacecraft stays docked as an **Escape vehicle**, taking a **Docking port**. Crew aboard can never outnumber escape seats (nor beds); a crew launch that would is refused when it's ordered, counting crew already on their way. A crew vehicle seats 4, as Crew Dragon does, and docks at a free docking port the player picks when the game asks (a **Decision**). If an older escape vehicle is docked, a second Decision asks whether to keep it (more seats, its port stays taken) or send it home empty (its port is freed); both stay until the player chooses. A crew launch can instead be a **Crew rotation**: after a quarter-orbit **Handover**, as many old crew go home in the old escape vehicle the player picks, freeing its port; anyone else aboard it moves out first (#218). A **Docking node** unlock in chapter 2 adds two more docking ports. The starting station has one escape vehicle. Abandonment means the crew leave in them, ending the campaign; earlier saves can be loaded (except on Hard): the game keeps a backup from each of the last 3 orbits.
- A cargo launch arrives as a **Cargo ship** that docks at a free **Docking port** the player picks; its food and water go to the **Cargo hold** at once, crew **Unload** its equipment as a job, and then it leaves. With no free docking port it waits in orbit, cargo safe; the planner warns ahead, counting every arrival and departure it can see coming (cargo ships, a Host contract's guests, a rotation's old escape vehicle) (#223), and a docked ship can be sent home early, losing what isn't unloaded.
- **Every docking port needs a clear way in** (#298, rule M12): its **Approach**, one cell wide and 3 cells straight out, as long as the longest ship. Any ship then fits any clear port, so nobody finds a port too small after paying for a launch. No module or external equipment goes in an approach, even while a ship is docked there; a module with docking ports goes only where its own approaches are clear; and approaches never overlap each other or a **Spin envelope**. Each refusal names what is in the way. While building outside the station, or choosing a port, approaches show in the docking ports' pink with chevrons pointing in, and an obstructed cell in red with a cross. Campaign modules can't be removed, so a docking port in an older save with something in its way still takes ships: the rule covers what is added from then on.
- Launched equipment and supplies wait in the **Cargo hold**. A launch is paid for when it's ordered, and can be changed or cancelled for a full refund until its window opens.
- Modules fly on a module carrier, one per launch, and wait in a dock queue until the player picks a free port. They **Dock** themselves there, one at a time, over about a quarter orbit. Modules with equipment slots (habitat, lab, life support module) then need a **Hook-up** spacewalk, queued as soon as they dock: until then air passes through the hatch but nothing else, and the module belongs to no other network.
- **Installing** internal equipment needs crew time inside; external equipment needs a **Spacewalk** by two crew from an airlock, taking longer the further the hardpoint is from it (about a third of an orbit, plus a little per grid cell). Crew outside still count as aboard their module for air: suits are charged from the station's supplies. The robotic arm, once developed, does external fitting without spacewalks, slowly, and later moves modules. It needs no airlock (#221).
- All this work is **Jobs** in a visible queue that crew take in turn; crew on a job aren't tending lab racks ([ADR 0008](adr/0008-crew-time-is-a-job-queue.md)). Each job is taken by whoever can reach it first: the nearest free crew member through the station's pressurised modules; installed equipment is reserved from the hold when the job is queued, and returned if it's cancelled.

### Supplies and self-sufficiency

- **Supplies** are water and food. **Food** is about 1.8 kg per person per day (the ISS figure including packaging), kept in the cargo hold; running short warns and then fails like water does.
- Self-sufficiency means a set number of orbits with no supplies launch: food from **Greenhouses** (water and power in, a little oxygen out), water from better recyclers and the **Harvester**'s ice, **Spare parts** from the **Workshop** using the harvester's ore.

### Damage

_From chapter 3, with **Wear** and **Debris strikes**. Real precedents: the Mir fire and the Spektr collision (1997), the slow leak in the ISS's Zvezda module, and a patched hole in a Soyuz (2018)._

- **Leaks** bleed air out of one module, faster for bigger holes. Crew find them (a **Job**, longer for small holes) and patch them (a Job using **Spare parts**).
- **Fires** burn oxygen and make heat and smoke, a new air warning with its own limits like CO2. They spread to attached modules through open **Hatches**. Crew put them out with extinguishers, a supply. Closing the hatches instead starves the fire, but the module burns out: **Offline** until repaired.
- **Hatches** on any **Connection** between pressurised modules can be closed, cutting it out of the air network. That's the main emergency response, and a layout puzzle: a module at the end of a branch is easy to seal off, a leaking hub cuts the station in two.
- **Causes**: **Wear** (worn equipment can catch fire), **Debris strikes** (leaks and damaged equipment), docking mishaps, and rare **Bursts** of a battery or pressure tank, which start a fire or a leak. Causes come from the campaign's seed, so a campaign stays deterministic.
- **The front matters**: most debris comes from the direction of travel. The player picks the station's **Attitude** (which side faces forward) when chapter 3 opens, so what faces forward and where **Shielding** goes are layout choices.
- **No one dies.** Crew always leave a damaged module through an open hatch, as in evacuation today. If they can't get out, the station is **Abandoned**.
- Easy has no damage but the first **Leak** and the first **Fire**, which teach; Hard has more. A sandbox switch for damage, and a damage challenge, can come later.

### Story and guidance

Text lives in data, like parts. **Briefings** from mission control open each chapter: its goal, why it matters, its milestones. **News** reacts to what happens and explains every change in public interest ("Your crystal-growth results feed a new cancer drug trial: public interest +12"; "Weapons-testing contract draws protests: −20"). Contract text says who is asking and why. Each chapter's first steps are guided like the first-play tour, with hints switchable off.

### Difficulty

Three levels ([ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md)): Easy has more funding, cheaper launches (as often as Standard's: every 2 orbits is as often as they can come), no **Debris strikes** after the first **Leak**, no failures from **Wear**, a slower fade of public interest and longer grace; Standard is as designed; Hard has less funding, launches 15% dearer and every 3 orbits, more debris and damage, shorter grace, offline modules that cut their networks, and a single overwritten save (ironman).

### Orbits

All three starting orbits are part of the design, each varying the economy (launch cost and windows, sunlight, cooling, radiation, contracts); only low Earth orbit is in the first builds. The others need new simulation (constant-sunlight heat rules, radiation) and will be detailed later:

- **Low Earth orbit**: cheapest launches and frequent windows (every 2 orbits: low Earth orbit's main advantage over higher orbits, whose rarer windows are a real cost of choosing them), about 40% of each orbit in darkness, drag would mean regular fuel for reboosts (deferred: the game has no reboosts or fuel).
- **Dawn-dusk sun-synchronous**: almost constant sunlight (few batteries), but one side always in sun makes cooling harder, and launches cost more.
- **Geostationary**: very expensive launches and rare windows, near-constant sun, more radiation, but lucrative communications contracts.
- Lunar orbit and Lagrange points later, as advanced options.

### Partners (later)

Contracts carry a fictional sponsor's name from the start. Later, sponsors become **Partners** (fictional agencies, companies and blocs) with a **Standing** each, deciding what they offer: contracts, launch vehicles, unlocks. Some contracts please one partner and annoy a rival; controversial contracts anger most. Public interest stays the single public measure. Fuller geopolitics (diplomacy, treaties, sanctions) is a candidate for expansions.

### Pace

Targets to tune toward: a chapter in about 30 to 60 minutes of real time (mostly at 3x and 10x), the campaign in about 4 to 6 hours; LEO launch windows every 2 orbits (5 felt like a needless penalty in the first campaign playtest); transit about 2 orbits; a spacewalk about a third of an orbit.

Measured by the campaign winnable test's autopilot (chapters 1 and 2 on Standard, seed 1; seeds 2 and 3 from #210, below):

| Date | Done by | Money left | What changed |
|---|---|---|---|
| 2026-11-30 | orbit 99 | $42.1M | launch windows every 2 orbits |
| 2026-12-01 | orbit 115 | $28.7M | docking: supplies come by cargo ship, waiting for a docking port and for crew to unload them |
| 2026-12-01 | orbit 112 | $30.2M | a board the station can meet, topped up every orbit |
| 2026-12-01 | orbit 131 | $47.6M | contracts generated from templates: bigger offers, sized to the station, but fewer the autopilot can take at once |
| 2026-12-02 | orbit 113 | $60.9M | story contracts back on the board, about one offer in four, and some rewards a choice (the autopilot takes the money) |
| 2026-12-02 | orbit 116 | $123.0M | complications on about a third of contracts; the autopilot never answers them, so this is the extra draw reshuffling which contracts come (the same with complications switched off) |
| 2026-12-02 | orbit 111 | $74.2M | sponsor standing: sponsors the autopilot keeps meeting offer bigger, better-paid contracts (the sponsor drawn first reshuffles which contracts come) |
| 2026-12-02 | orbit 119 | $85.5M | layout-based contracts on the board: the autopilot leaves those to the player, so fewer offers suit it |
| 2026-12-04 | orbit 119 | $19.8M | public interest fades faster the higher it is (#171): chapters 1 and 2 barely change (interest 69 at the end, against 70 before). Chapter 3 then finishes by orbit 168 with $115.7M and 77 interest (was $190.2M and 100), and chapter 4 by orbit 209 with $291.7M |
| 2026-12-04 | orbit 63 | $40.5M | chapter 2 pacing (#204): the Lab partnership pays 55% of the lab, the contract limit starts at 2, and chapter 2 asks for four experiments. Chapter 2 takes 56 orbits (was 113), with a decision in 24 of them (was 26 of 113) |
| 2026-12-04 | orbit 80 | $79.1M | an antenna on chapter 1's first cargo (#207): relay and imaging work fills chapter 2's wait for the lab. Chapter 2 takes 73 orbits, with a decision in 39 of them, and its longest wait is 4 orbits (was 7). The autopilot also keeps its power when shielding goes on, and stocks spares for the crossing, so chapter 4 no longer runs short |
| 2026-12-17 | orbit 80 | $79.1M | seeds 2 and 3 (#210): unchanged on seed 1, which now ends chapter 5 by orbit 219 with $61.5M (was 217 with $272.8M) |
| 2026-12-17 | orbit 80 | $79.1M | power fixes (#215): solar panels, batteries and shielding are never shed in a shortage. Chapters 1 to 4 barely move; chapter 5 ends with $43.4M on seed 1, $209.6M on seed 2, and by orbit 230 with $90.3M on seed 3 (was 218 with $78.2M) |
| 2026-12-17 | orbit 80 | $79.1M | heat sharing (#216): a module beside free radiators is no longer held to the share of the modules behind a bottleneck. Only seed 3 moves: chapter 5 ends with $90.4M (was $90.3M) |
| 2026-12-17 | orbit 80 | $79.1M | chapter order (#217): a new chapter's board is drawn at its own chapter and public interest, and chapter 5's Breakthrough programmes are on it from the first tick. Only seed 2 moves: chapter 4 ends by orbit 160 with $249.9M and 87 interest (was $468.7M and 99), and chapter 5 by orbit 209 with $261.9M (was 204 with $209.6M) |
| 2026-12-17 | orbit 80 | $79.1M | shelter, patches and shielding (#219): sheltering crew come back only through open hatches, a patch closes the leak it was paid for, and visitors don't shape the front. Every seed moves from chapter 3: seed 1 ends chapter 5 by orbit 217 with $101.9M, seed 2 by 206 with $181.9M, seed 3 by 218 with $119.5M (was 230 with $90.4M) |
| 2026-12-17 | orbit 78 | $59.0M | experiments' own results (#220): each passed experiment sends its own data, ahead of stored data, so research takes longer to deliver and every seed moves from chapter 1. Seed 3's chapter 5 took 116 orbits: after the Breakthrough the board offered almost no research and interest slid from 81 to 46. The autopilot now takes another programme's first step for interest once the Breakthrough is in, as a player chasing the last milestone would, and seed 3 ends chapter 5 by orbit 233 (63 orbits) |
| 2026-12-17 | orbit 64 | $38.6M | contract pay (#222): rush and controversial offers scale their fee, bonus and complication pay and keep the $5M cap on work already done, and generated sponsors no longer share names with the story's. Every seed moves; seed 1 reaches chapter 3 by orbit 64 and then waited 6 orbits for the crossing with only payload work on the board. The autopilot now hosts a payload that asks only for power and a link before the crossing, and every seed ends chapter 5 sooner: seed 1 by orbit 200 with $95.2M, seed 2 by 208 with $67.6M, seed 3 by 214 with $142.6M |
| 2026-12-24 | orbit 64 | $38.6M | the code review's fixes (#312 to #315) and the autopilot's new habits (#314, below): sponsors' launches wait out a stand-down. Every seed moves from chapter 4: seed 1 ends chapter 5 by orbit 203 with $112.9M, seed 2 by 222 with $229.1M, seed 3 by 224 with $296.0M |

**Real-play minutes (#204, #207, #210).** Measured from the same runs, counting an orbit with a decision at 2x (1 minute) and one without at 10x (12 seconds). Each cell is orbits, those with a decision, the longest wait, and about how many minutes:

| Chapter | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| 1. Seed | 6, 3, wait 1: 4 min (a tutorial) | wait 1 | wait 1 |
| 2. Science station | 57, 27, wait 4: 33 min | 68, 35, wait 5: 42 min | 71, 34, wait 5: 41 min |
| 3. Open for business | 49, 29, wait 3: 33 min | 49, 31, wait 3: 35 min | 50, 35, wait 3: 38 min |
| 4. Keep it running | 42, 30, wait 3: 32 min | 41, 33, wait 2: 35 min | 42, 31, wait 2: 33 min |
| 5. Breakthroughs | 48, 35, wait 2: 38 min | 57, 37, wait 4: 41 min | 54, 37, wait 4: 40 min |

On every seed chapters 2 to 5 sit inside the 30 to 60 minute target, and no chapter waits more than 5 orbits in a row: the winnable test fails if one does. A player who reads and plans spends longer than the autopilot on each decision.

**Seeds 2 and 3 (#210).** The test plays seeds 1, 2 and 3, one file each so they run side by side (about 2 minutes for all three). Where each ends:

| Seed | Chapters 1 and 2 | Chapter 3 | Chapter 4 | Chapter 5 |
|---|---|---|---|---|
| 1 | orbit 64, $38.6M | 113, $44.5M | 155, $224.0M | 203, $112.9M |
| 2 | orbit 75, $91.7M | 124, $223.6M | 165, $226.9M | 222, $229.1M |
| 3 | orbit 78, $64.9M | 128, $275.1M | 170, $454.4M | 224, $296.0M |

Every seed ends chapter 5 under #203's target of 3 module carriers ($330M). (Figures as of 2026-12-24.) Seed 3 runs richest from chapter 3 on. Five autopilot habits closed the gaps, all things a player would plainly do; the game's numbers are unchanged:

- **Met layout work from chapter 4 on.** It had taken layout-based work only in chapter 2, so seed 3 waited 8 orbits in chapter 4 with contract slots free and met offers on the board.
- **Work for what's already fitted, in chapter 3 too.** Seed 2 waited 7 orbits early in chapter 3 while relay and signals work for its fitted antenna sat on the board. Other layout work still waits for the crossing to be through: taken on before it, leaks and debris broke the holds, and the penalties bankrupted seeds 1 and 3.
- **A payload that needs only power and a link, before the crossing (#222).** Seed 1 met chapter 3's other milestones early and waited 6 orbits for the crossing, with only payload work on the board. A payload asking for power and a link is safe to host through debris; one asking for cooling still waits.
- **Another programme's first step after the Breakthrough (#220).** With each experiment's results its own to send, seed 3 reached the Breakthrough at lower interest and then found almost no research on the board, so interest faded away from 80 for 75 orbits while another bloc's first step sat there.
- **Experiments beside the Breakthrough.** The limit of two experiments counted the Breakthrough's steps, so seed 3's lab ran too few interest-paying experiments and interest held at 80 for 4 orbits, one short.
- **No visitors or payloads while launches are held (#314).** A sponsor's launch now waits out a stand-down, so every such contract taken during one came in the same window, wanting the same docking port, and filled the contract slots until then.
- **Another programme's next steps too (#314).** After the Breakthrough it took only another programme's first step, and on seed 3 then sat 6 orbits with nothing to decide while the second was on the board. It takes each step up to the Long run.

Seeds 4 and 5 still lose: seed 4 ends chapter 4 at −$3.7M and is abandoned in chapter 5, and seed 5 ends chapter 2 at −$0.2M and is abandoned in chapter 3.

**What kept chapter 4 alive (#207).** An early antenna had closed chapter 2's wait before, but chapter 4 ran out of money every time. The cause wasn't the antenna's $1.5M: the autopilot's shielding took a solar panel off the front and had nowhere to put it back, so the lab lost power, experiments stalled and income stopped. Seen from another run, a debris pass in the crossing opened three leaks with 90 kg of spares in hand. The autopilot now takes off what the station can best spare for shielding (a second antenna before a radiator, a solar panel last), makes room for power waiting in the hold, and keeps 160 kg of spares until the crossing is through. These are player habits, not balance changes: the game's numbers are as they were. On seeds 2 and 3, chapters 1 to 4 won too, but seed 3 had an 8-orbit wait in chapter 4 and chapter 5 didn't always hold interest; #210 closed both.

**Skip to next (#205)** is the safety net for the waits that are left. It sits beside the speed controls (key N), in the Campaign and the Sandbox, and runs the clock at 100× (about 1.2 seconds an orbit; slower on a big station, as fast as the simulation's own thread can run it) until something needs the player. It then drops back to the speed they were at and says why it stopped. It stops when a spacecraft arrives or finishes docking, an Offer arrives the station has room to take on (not a greyed-out one), a Milestone is met, a Warning turns red, a Decision is waiting, a Contract ends, an Experiment finishes its lab work, a challenge ends, a fire, leak or damage sets off an alarm, the debris crossing warns of its next pass, or launches are grounded by a stand-down or the Escalation (#224). It checks after every tick, so it never runs past one. It won't start while a module is red, a Decision waits, or a pop-up or briefing that must be answered is open, and a speed chosen by hand, or a pop-up pausing, ends it. A 7-orbit wait costs about 8 seconds.

An orbit takes 2 minutes at 1x, 40 seconds at 3x and 12 seconds at 10x, so 115 orbits is about 75 minutes at 3x for the two chapters, inside the target. The autopilot is quicker than a player who reads and plans, so real play runs longer.

### Demo

A free demo (#414, 2027-01-02) plays the **Campaign**'s first two **Chapters** in low Earth orbit, exactly as in the full game, at any difficulty.

- **It ends on the tick chapter 2 does.** The station has stepped into chapter 3 by then, and is saved there with its opening untouched, so the full game carries on as if it had never stopped. Time never runs on a game past that point, wherever it came from: played, imported, or kept by the full game.
- **The end is said once.** It shows the station, says what comes next and leads to the full game. After that the title doesn't offer the finished game; Load game says where it carries on.
- **What's left out says so where it would be**: the **Sandbox** and geostationary orbit read "In the full game".
- **It shares the full game's folder on the computer**, so there's nothing to move across: bought later, the full game opens with the demo's stations. So the demo lists the full game's stations too, and plays those that are still in its chapters.

### First campaign build

Full spec: [docs/specs/campaign-first-build.md](specs/campaign-first-build.md).

Chapters 1 and 2 in LEO on Standard: money, funding and operating cost; the contract board with commercial and research contracts and experiments with quality; public interest, news and briefings; cargo and crew launches with windows and transit; the cargo hold, docking ports, cargo ships and crew rotation, hook-up, spacewalks from the docking hub, and the job queue; food and water supplies; escape vehicle seats; developing the airlock module and robotic arm unlocks. Later: wear, debris, damage (leaks, fires, hatches) and spare parts; controversial contracts; greenhouse, harvester and workshop; other orbits; partners; Easy and Hard. It is the smallest slice that tests whether the economy loop is fun, as the sandbox tested the layout.

Built on 2026-11-30. The first automated run (now `campaignWinnable.testkit.ts`) finished both chapters by orbit 33 with $99M to spare, far faster than the target of 30 to 60 minutes a chapter: commercial contracts the starting station already met kept reappearing and paid $12M to $25M each, and experiments ran in racks fitted in the habitat before the lab arrived. Three changes followed:

- A contract the starting station already meets pays at most $5M: a first step, not a living. A rush or controversial offer keeps the cap, and scales its fee, bonus and complication pay with its reward (#222).
- A contract that's been met rests off the board for 12 orbits.
- Experiments run only in lab racks fitted in a lab.

The same run then finished by orbit 103 with $53M to spare: about 20 minutes at 10×, for a player who never hesitates. The campaign playtest then took about 35 to 40 minutes for both chapters (below). With launch windows every 2 orbits the run finishes by orbit 99 with $42M to spare.

## The prototype

The first milestone is a sandbox that answers one question: is the layout puzzle fun? Full spec: [docs/specs/prototype-sandbox.md](specs/prototype-sandbox.md).

- Low Earth orbit, free money, no contracts or launches, instant and undoable building.
- **Modules (6):** core node (ports on all four sides), habitat, life support module, lab, truss segment, corridor.
- **Equipment (8):** solar panel, radiator, battery, oxygen generator / CO2 scrubber, water recycler, lab rack, antenna, data storage.
- Day and night, heat, failures and warnings. Constant ground contact (contact windows come later).
- A few **challenges**, for example "keep 6 crew alive and 2 labs running through 10 orbits". Built as six: Shakedown, Night shift, Cool running, Science return, Long haul and Station keeping. A challenge starts from the station as it stands, and the design is locked until it ends: no placing, removing, fitting, undo or difficulty changes, though crew can still be moved. Its **holds** (crew aboard, lab racks working, every module below a temperature) must stay true for its length, with a quarter-orbit grace for lapses, kept shorter than eclipse so holds must last the night; its **goals** (data sent to Earth) must be met before time runs out. Abandoning the station fails it, and a result pauses the game. Every challenge is proven winnable by a test (`src/sim/winnable.test.ts`).
- Screen: build palette, overlay toggles for each network, module inspector, time controls, alerts list, day/night indicator. The Data panel said whether there was ground contact too, but it was always yes, so the line was taken out (#407).
- Autosaves in the browser, with export and import of save files to share layouts. Saves are versioned JSON checked in full on load, so a broken or hand-edited file is refused with a message. Undo history isn't saved.
- Published to GitHub Pages on each update.

## Look

The prototype's look was a clean schematic or blueprint style: flat shapes, clear colour coding per network, readable overlays, with prettier art once the game was proven. Decided on 2026-12-19, once six chapters and Free play were proven winnable by the playthrough, the station gets a real look:

1. **Direction: chunky real hardware.** A 2D top-down drawing on the same grid: real hardware (hull panels, thermal blankets, truss lattice), simplified and a little chunky, with lived-in touches. Medium dark outlines, low walls that show a little of their face, clear shadows, and few, big objects. It replaced technical illustration, the direction from 2026-12-19, on 2026-12-24: see **The station look, take two** below, which wins where an item here differs. Turning on an overlay switches the station to the schematic look, so the networks read as they do now. The game stays top-down; 3D is for **Camera mode**'s pictures only ([ADR 0011](adr/0011-3d-for-camera-mode-only.md)).
2. **Scope.** The station view and what's behind it come first. The panels keep their style, with small changes to match. Sound is designed separately, later.
3. **Behind the station.** Earth turning slowly below, a sun whose light follows the orbit, and stars. In **Eclipse** the view and the hulls darken and the lights in the rooms come on, so night is seen, not only read on the orbit bar. The grid shows only while building. The background stays dim enough that the station and its warnings stand out.
4. **What moves carries information.** Solar panels turn to the sun and go dark in eclipse; radiators glow brighter the more heat they dump; crew show as small figures in the module they're in (placed at first; since 2026-12-27 they move, see [Crew movement](#crew-movement-decided-2026-12-27)); spacecraft fly in to dock; lab racks blink while they work. Nothing moves only for decoration, with one exception since 2026-12-24: crew and tethered items drift slightly, because it shows they're in microgravity.
5. **Readability is protected.** Each network's colour, the docking ports' pink, and yellow and red for warnings stay reserved in the art: no hull or decoration uses them. Text keeps its current minimum size. A test checks the illustrated view against these colour rules, as the content tests check parts.
6. **Drawn in code, from data.** No image files: like equipment's shape and colour from its role (#107), each module's illustration comes from its size, role and ports, so a new part is drawn right with no art. [content-rules.md](content-rules.md) gains a look rule, checked by the content tests.
7. **Modules told apart by shape.** Each kind has its own silhouette and details: window ports and sleep-station hatches on a Habitat, a rack bay along a Lab, tanks and pipe runs on a Life support module, open lattice on a Truss segment, glazed panels lit in the grow lights' colour on a Greenhouse, a docking collar ring on a Spaceport, a curved rim on a Centrifuge ring. Labels stay, as small plates that Settings can hide. Changed (#270): figures on closed hulls looked pasted on, so a pressurised module is a cutaway, its roof off and its hull cut through round a lit deck. What's inside tells it apart: bunks and a galley in a Habitat, a glovebox bench in a Lab, tanks and pipes in a Life support module, planting beds under grow lights in a Greenhouse, a bench and fabricator in a Workshop, a waiting lounge in a Spaceport. Fittings turn with the module and never stand in a doorway. Joined modules open into each other through a short tunnel. A Truss segment and a Control centre hold no air, so they're seen from outside; they join through a bolted steel collar. So every module that holds air is a cutaway at every zoom, and every spacecraft is a closed hull (item 14). A one-cell room's hull is built out nearly to the edge of its cell, so a full crew and its fittings all fit. Superseded in part by [the station look, take two](#the-station-look-take-two-decided-2026-12-24): room colours, badges in place of painted names, and fittings for microgravity.
8. **Hardware colours.** Off-white thermal blankets for hulls, as on the ISS; cool greys for truss and fittings; dark steel for hatches and collars. No gold foil (too close to the warning yellow, as R4 found). Colour on the station comes from equipment: blue solar panels, glowing radiators. Built (#269): outside a module, solar cells in deep navy on a mast, white radiator panels, a dish or a shield plate; inside, a dark rack or box face with a lamp. Each says what it is (#270): a Prototype panel is two unrolled blankets and a Prototype radiator folds out like a screen; the open-data antenna is a flat array; the Deep-space dish is a big dish with its receiver on the second hardpoint; inside, battery cells, air vents, a water drum, a lab rack's drawers, storage blades or a treadmill. What they show follows the readings: solar panels turn to the sun through the orbit, swinging between face-on and edge-on from above, and go dark in Eclipse; a radiator glows a soft warm peach with the share of its heat network's capacity in use; a lab rack's lamp blinks while it works (powered and tended), stays lit when untended, and is dark when off, steady when motion is reduced. The schematic keeps each piece's network colour.
9. **Earth from above.** In low Earth orbit, Earth fills the background: oceans, land and cloud drifting slowly past, the line between day and night sweeping across at eclipse, city lights on the night side. In geostationary orbit, Earth is a whole, smaller disc that never moves, so the two orbits look different. All of it dimmed under the station. Built as the real Earth: NASA's Blue Marble by day and Black Marble's city lights by night, on a globe seen from orbit with its blue limb, cloud, haze and sun glint. The ground follows a 51.6 degree orbit, like the station's, with Earth turning about 23 degrees under it each orbit, so each orbit crosses new ground. The cloud is NASA's own cloud map, so it has the world's real patterns: a cloudy band at the equator, clear skies over the deserts, the storm belts of the forties and fifties and the low decks off the west coasts. It drifts with the prevailing winds (westward in the trades, eastward in the westerlies). It's only scenery and changes no rule. Beyond the limb is the real night sky (#290): no stars by day, when sunlit Earth and the station outshine them, as in ISS photos; at night the Yale Bright Star Catalogue's stars at their true places, brightness and colours, coming out over the first minutes of Eclipse and setting into the air at the limb, dimmer and redder; a thin green line of airglow over the night limb; and a faint Milky Way. The stars are fixed to the sky, which turns past the view once an orbit. The station looks across its orbit towards the orbit's pole, so the strip of sky over the limb holds only the northern winter stars round Capella, Aldebaran and the Plough, a few at a time, never the far southern sky. In geostationary orbit, always in sunlight, only a handful of the brightest stars show, faintly.
10. **The overlay switch.** About a 150 ms crossfade from illustration to schematic; instant when the player's system asks for reduced motion.
11. **A Look setting.** Settings offers Illustrated or Schematic: some players prefer the blueprint, and it suits slow machines. The schematic drawing is kept, not replaced. An **Earth detail** setting (#288) draws Earth at the screen's full sharpness (High, the default) or at half size for slower graphics (Low), with pictures of a quarter of the pixels: 3.4 MB to download instead of 11 (#319). They load the first time Earth is about to show: at once, as it is behind the Title screen (#356), whichever look is chosen for play. Earth's day map is NASA's 8192 × 4096 Blue Marble; the cloud map is as fine, from Solar System Scope, with its tops lit and shaded from the sun's side and soft shadows on the ground. (The first cloud map was only 2048 × 1024, and the crisp edges added to hide that made clouds look like flat cut-outs.)
12. **Tests.** A pure test checks every hull and decoration colour against the reserved ones, as the equipment look test does now; the pixel browser test checks that an overlay brings back the schematic; the performance benchmark checks a large illustrated station draws within its frame budget.
13. **Crew.** Small top-down figures, one per crew member, each with a shoulder patch in their role's colour (scientist, engineer, general; none of them a reserved colour). A crew member working a job stands at the part being worked on; on a spacewalk the figure goes out along the hull, as now. Visitors and tourists wear civilian colours. A module with more crew than fit shows a number instead. Built (#270): the crew wear pale blue, which shows on the deck, with a white patch before roles run, then teal for scientists and rust for engineers; visitors wear khaki and no patch; a spacewalk is two figures in white suits, tethered to the hull beside the hardpoint. A figure keeps clear of the furniture and the module's name, and a module's warnings and name are drawn over its crew. The number counts everyone in the module, crew and visitors, with those on a job there. The schematic shows no crew inside, and its spacewalker as before.
14. **Spacecraft.** Each kind has its own silhouette: a cone for a crew capsule, a cylinder with solar wings for a cargo ship, the module itself on a module carrier, a sleeker capsule for tourists. They fly in from off screen to the docking port while docking, filling as now, and fly off when they leave. Built (#271): spacecraft are closed hulls at every zoom, because there is nothing to manage inside one: no slots, beds, hardpoints or systems of its own. Each is drawn at a size that suits it, one cell wide so that they fit side by side at a Spaceport: 2 cells long for a crew capsule, a cargo ship and a visiting payload, and 3 for the tourists' ship. A capsule is a blunt cone on a trunk, and the station's own carry the **Mission patch**; a cargo ship is a cylinder with its solar wings folded along it; a payload rides strapped to a module carrier; the tourists' ship is long and sleek, with a row of windows. What matters shows outside: a small number for the people aboard, and a crew member at the hatch while they unload it. In step with the docking, each flies in along the line of its docking port, fast from far off and slowing to a stop, while its place at the port fills to show the time left. A module flies in the same way, pushed by a carrier that goes once it has docked; the robotic arm carries what it re-berths, so that stays at its port. A spacecraft's lights are lit as it comes in and blink when it is about to undock: a cargo ship once unloaded, or an escape vehicle chosen to take the old crew home. Then it flies off over a few seconds of real time, so it's seen at any speed. With reduced motion, arrivals and departures fade in place and the lights stay steady. The schematic draws them as before. The cells it covers are the size it's drawn (#298), in the schematic too, and the **Approach** keeps them clear.
15. **Damage uses the warning colours.** A fire flickers red-orange inside its module; smoke fills it with grey haze; a leak vents a jet of white mist from the hole; a debris strike flashes and leaves a scorch mark until repaired; Burnt out equipment is blackened; an Offline module's lights go out (built with the cutaway, #270: its rooms go dark, and what holds no air dims). The red status rings stay, so a warning reads zoomed out. Built (#272): the flames flicker over a red glow on the room; smoke thickens with its reading, but is always thin enough to see the crew and equipment through; a jet weakens as the air runs out; the hole has a scorch mark round it until it is patched, and Damaged external equipment one at its mount until it is repaired; a Burnt out module is charred inside, its hull sooty, until a Refit; an Offline module's hull is as dim as in Eclipse. The drawing never says more than the news: a small leak shows nowhere until crew find it, and its strike flashes only at the side of the station the news names. Flames and mist move in real time whatever the speed, stop while the game is paused, and hold still when motion is reduced, when a strike's flash is a steady mark. The schematic keeps its own flames and crosses.
16. **Wear.** Hulls and equipment grow slightly grimy and scuffed as they wear, and Service cleans them. It is subtle on purpose: the Wear overlay is where wear is read exactly. Built (#272): grime is a light brown-grey cast, in five steps from clean to worn out, with scuffs along a hull's walls. **Modules** don't wear, so a hull is as grimy as the equipment fitted on it is worn, on average.
17. **Detail by zoom.** Zoomed out: silhouettes, colours and warning rings. Middle: module detail, equipment and crew. Zoomed in: panel lines, window glow and rack lights. Big late stations stay readable and within the frame budget. Built (#273): zoomed out (50% and below, where names are gone too), each module is a closed roof of thermal blanket in its own outline, so the station reads as one shape against Earth, with its equipment, docking ports, damage and rings; in the middle (up to 100%), the cutaway, with its fittings, equipment, crew and names; from 100%, deck lines, scuffs and rack lights too, and windows that glow in Eclipse. The levels crossfade, or change at once when motion is reduced. Each level's drawing is kept while what it shows stands, so zooming back and forth draws nothing again, and crew moving or racks changing inside draw nothing again while the roofs are closed.
18. **The panels** _(lettering replaced 2026-12-26: [The panels in play](#the-panels-in-play-decided-2026-12-26))_**.** They keep their dark, monospaced blueprint style, gain a slightly translucent dark-glass background so the station shows through, and corners and borders matching the illustration's steel. Layout, text and sizes don't change.
19. **Building previews stay schematic.** A part being placed is drawn as a schematic outline over the illustration, with the grid showing, so what is planned reads apart from what is built. A place it can't go keeps today's warning colour.
20. **The Mission patch (#296).** The player names their mission and gives it a patch on the New game screen, in the **Campaign** or the **Sandbox**: a shape, a symbol, two or three colours and a name. A ready-made one is filled in, and Surprise me makes another, so starting a game never waits on it. It shows in the corner of the screen and on the briefing from Mission control, an exported game's file is named after the mission, and This game, on the **Pause screen**, changes it at any time. It's saved with the game, a save from before it gets a ready-made one, and no rule reads it. It is drawn in code from its data, like the rest of the look, with shapes and symbols of our own: no agency's or company's logo is copied or parodied. Its colours keep clear of the reserved ones. The station's own capsules carry it on their closed hulls (#271); the station's modules are cutaways, with no roof to put it on, and crew shoulders keep their role colours, because those carry information.

### The station look, take two (decided 2026-12-24)

The Illustrated look was accurate but plain, and hard for a new player to read: every room had the same grey deck, fittings were tiny, and the brightest things were ports and radiators. Settled in a design session with mock-ups ([spec](specs/station-look-take-two.md), #326):

1. **At a glance.** A new player can tell what each part is at a glance, and nothing relies on colour alone.
2. **Nothing drawn hides a slot, a port or a crew member.** The view stays top-down on the same grid, with low walls, shadows and raised objects.
3. **Room colours.** Each kind of room has its own floor colour, clear of the reserved colours: warm tan (Habitat, Centrifuge ring), pale white (Lab), slate (Life support), green (Greenhouse), clay (Workshop), plum (Spaceport), dark grey (Airlock), cream fabric (Expandable), and plain grey for nodes, hubs and corridors, so the working rooms stand out.
4. **Module badges.** A small picture on each hull says what it is, in place of a code such as HAB. The full name shows when a module is pointed at or selected, or always, if Settings says so. Built (#330): the badge sits on the first corner of the hull that's clear, top left if it can, and stays upright. The `[` and `]` keys step the selection from module to module. The Schematic look always shows its codes.
5. **Few, big objects.** Each room has a few recognisable things in it, and equipment is about twice as big where it fits.
6. **The station is the brightest thing on screen**: strong sun and shadows by day, glowing rooms in **Eclipse**.
7. **Microgravity.** Everywhere outside the **Centrifuge ring**, everything is strapped, clipped or fixed to a wall, and crew float at any angle: sleeping bags on the walls, foot loops and handrails instead of benches, no table with seats, no names on a "floor". Ordinary beds with pillows are only in the ring, which has partial gravity.
8. **Ports are plain hatches** while playing. The blue port marks and pink docking rings show only while building, or choosing where a spacecraft docks.
9. **Crew** are adults with true-to-life proportions and no faces, in relaxed floating poses. (A chunkier build with simple faces was mocked up too, and looked childish.) In the **Campaign** each keeps their own skin and hair, picked at random. They wear blue-grey with a role patch that differs in shape as well as colour; visitors wear khaki. Where not everyone fits, those who do are drawn, with a number for everyone inside.
10. **Spacewalkers** wear white, with red stripes on one of each pair, as on real spacewalks. The stripe is a brick red, clear of the warning red.
11. **Drift** _(crew: replaced 2026-12-27 by [Crew movement](#crew-movement-decided-2026-12-27))_**.** Crew and tethered items drift slightly, and are still when paused or with reduced motion.
12. **Zoomed out**, closed white roofs carry a wide band in the room's colour and the same badge.
13. **The build menu** shows a small picture of each part, its name, and a few words on what it does.
14. **Still drawn in code**, with no image files. It replaces the Illustrated look; Schematic, the overlays and building previews stay as they are.
15. **It runs no slower than the look it replaces**, measured on a laptop with integrated graphics.

**Settled while building** (#328 to #341):

- Equipment for hardpoints is bigger than its bracket and stays inside the cells it takes up (one, but for a solar panel: #352). A better version of a piece in a slot has a pale frame.
- Crew shrink a little in the tightest one-cell rooms, so that a full crew still fits clear of everything. In the ring they rest in its beds.
- A module's figure (OFFLINE, DOCKING) lies along the foot of its hull, and the number inside a crowded one over its top wall, so neither covers anyone. A hole never lands on a badge.
- Wear dulls a piece's metal and never a radiator's glow. Smoke at its thickest still lets crew and equipment show. Warning rings are thicker from far out.
- From far out the badge moves to the middle of the roof and grows, so it can be read at the smallest zoom on a 100-module station.
- The build menu lists Tools first, then modules, equipment for slots and equipment for hardpoints. What comes built into a module isn't listed, as it can't be fitted by itself.
- Checked in greyscale and as protanopia, deuteranopia and tritanopia show it: a Greenhouse's and a Workshop's floors look alike to some players, and their badges and what's inside still tell them apart.
- Each badge, person, piece of equipment in a slot and room's fittings is drawn once and shown as a picture wherever it appears. Drawn afresh each time, the new look took up to half as long again a frame as the old one ([measurements](../bench/baseline.md)). It's still all drawn in code, with no image files.

The other panels' style and small text had their own design session: see [The panels in play](#the-panels-in-play-decided-2026-12-26).

### Camera mode (decided 2026-12-24)

A pause-and-pose mode for taking pictures of the player's own station in 3D ([spec](specs/camera-mode.md), #327), built after the new look so that its shapes copy a finished design. A throwaway test showed it works.

- **Pictures only.** The game pauses, and nothing changed in camera mode affects the game or the save. It's in the Campaign, the Sandbox and Free play from the start.
- **It opens on the moment**: the station's real place over Earth, in its real light.
- **The player controls** the camera, Earth (dragged, or sent to a named place), the sun, the stars (real by default, with brightness, a nebula and its colour), and outlines on or off, then saves the image.
- **In the picture:** closed hulls with lit windows, external equipment, docked spacecraft, the **Mission patch**, and up to six astronauts placed outside. Interiors, fires, leaks and wear aren't drawn at first.
- **Later ideas:** filters, background blur, video.

**Settled while building** (#342 to #349, #351 and #352):

- **The picture matches the game.** Where they didn't match, the game changed too, so the picture is always the station the player built: wide modules' ports are in line (#351), and solar panels are three cells long (#352).
- In **Geostationary orbit** the first view is from high up, so that Earth, much further off there, is in it.
- A named place is put ahead of the station, where the camera sees it, not straight below, where the station would hide it.
- The stars have two buttons, **Real** and **Vivid**, and sliders for anything between.
- At night a little moonlight picks out the station, and radiators glow more dimly, so windows and lamps are what's bright.
- Astronauts are the size they are in the game against the modules.
- A saved picture has every pixel the screen has. While the camera moves, it's drawn at most twice as sharp as the page.
- Nothing is drawn unless something changes.
- If it can't be downloaded, can't start, or the graphics card gives up part way through, it closes, says which, and the game carries on.

### Title screen and menus (decided 2026-12-25)

The game should look like a game from its first screen ([spec](specs/title-screen-and-menus.md), #354). Until now it opened on a form over a running sandbox, with everything else in a list down the side.

- **A Title screen every time**, with Continue first and already selected, and no intro. New game, Load game, Settings and Credits follow. On a first visit New game comes first.
- **The player's own station is the picture behind it**: whole, in daylight, in the Illustrated look, without badges or arrows, while Earth drifts past and no time passes. The layout is the game, so it is the star. A new player sees a ready-made station built from real parts by the real rules. Not in 3D: that is for pictures only ([ADR 0011](adr/0011-3d-for-camera-mode-only.md)), and would promise a different game.
  Built (#356): the station is always shown at its best, whatever trouble it was left in: whole, docked, undamaged, in full light with its panels to the sun. It is fitted beside the menu and drawn once, so that a frame costs little more than the drifting Earth. Earth goes by at a quarter of the speed it does in play. The picture is always in the Illustrated look, whichever look is chosen for play, so Earth's pictures now load as the game opens. A game carried on from here runs at 1×, unless something waits to be answered.
  Built (#362): the ready-made station is put together by the same commands a player builds with, so it keeps to every rule, and it works: once its batteries have charged it runs with nothing short, too hot or stale. The first drawing of it did neither. Its greenhouse and Centrifuge had nowhere to send their heat, and a corridor and a life support module could pass on too little power to refill the batteries beyond them. The one built has a trunk of core nodes, wings of its own on the mast for the far end, and its hot modules beside radiators.
- **A Pause screen in place of the side menu**: Resume, Camera mode, This game, Settings, Save and quit to title. Esc cancels a tool or closes a window first. The corner panel shows the mission's patch and name; the Sandbox's building tools stay below it.
  Built (#360): the Pause screen is a card in the middle of the stopped game, which stays in sight round it. Each choice opens over it and comes back to it, Camera mode too. The game is saved as it opens, and the card says so, or says why it couldn't be. It won't open while a Decision waits for an answer: answer it, or put it off, first. Esc also reads on past a briefing or a challenge's result, whose only answer is a single button. New game, Load game and Import are on the Title screen alone, one step away through Save and quit. Going back to an Earlier point, there or from the abandoned station's notice, leaves the game paused on that orbit.
- **Several Saved games**, each saving itself, with its **Earlier points** inside it. There is no "save as" and no fixed limit, and the game never deletes one by itself. An imported file is another game. Hard still keeps one save. An abandoned station stays in the list, marked, and Continue skips it.
  Built (#355): each is kept in the browser's storage under a name of its own, with its latest save, its Earlier points and its line in the list apart, so the list never loads a station. The game kept before there could be several became the first, with its Earlier points; one that can't be read is set aside. When the browser runs out of room, a game's own Earlier points give way first, the oldest orbit before any chapter, and the player is told; if even the latest save won't fit, the one before it stays. After going back, later chapters stay until the game reaches one again, in case going back was a slip. The game being left is saved before another opens.
  Built (#357): the Load game screen lists them, the latest played first, with the chosen one's station in a picture that follows what it would start from. The Earlier points are there to choose at once, chapters in one row and orbits in another. Going back to one replaces the latest save, so the game asks first, unless the station was abandoned: then there is nothing to lose. Import adds a game and leaves the others alone. Load game opens only from the Title screen, so a game can't be deleted while it's being played.
- **New game in three steps**: Campaign or Sandbox, then difficulty and orbit with what each changes, then the mission's name and patch. Each has a ready-made choice.
  Built (#358): the two kinds of game each have a picture, a campaign's first station and the ready-made one. What each difficulty and orbit changes is worked out from the numbers the simulation runs on, so the words can't promise what the game doesn't do. The Sandbox offers only Standard and Hard, as money and debris are what make Easy easy, and it has no orbit to choose. Each kind of game remembers its own choices while the player goes back and forth, and nothing is created until Launch. A game's clock now waits until its station has been drawn, and its briefing with it.
- **One Settings screen** from both menus, with text size and reduced motion added.
  Built (#359): each setting shows every choice it has, and a choice applies at once: behind the screen the station or Earth changes with it. A setting holds for the visit even if the browser won't keep it. Credits has a screen of its own from the title: Earth's pictures, the clouds, the stars, the lettering and what draws them, each with its licence.
  Built (#361): Accessibility is a third group. **Text size** grows the words by 15% or 30%, in the menus and the panels alike, and everything that holds them grows in step, so the game keeps its proportions and nothing is cut off. Normal looks as the game did. 30% is the most at which every panel still fits a 1280×800 window. In a smaller one the menus scroll, and the panels in play get tight. **Motion** follows the device, or is reduced whatever the device asks for. Reduced holds still all that moves by itself: Earth behind the title, crew, flames, lightning, spacecraft and the change to an overlay as before, and now also what didn't heed it: the rings round a module in red and round a free docking port, which hold steady, and the news line, which no longer slides in.
- **The desktop version's window (#406).** Built: Settings has Screen first, Window or Fullscreen, and Alt+Enter switches between them anywhere. It opens as it was left, in size and place; if that screen is gone, in the middle of one that's there. It starts in a window the first time. The title offers Quit to desktop, and the Pause screen Save and quit to desktop. Closing the window does the same: the game is saved first, and if it can't be, the player is asked before anything is lost. None of this shows in a browser. To keep Settings in one view on a small screen, the desktop version has Accessibility above Sound on the right.
- **When something goes wrong (#408).** Built: if the graphics can't start, stop in play, or the game meets an error it didn't expect, the game is paused and saved, and one message says what happened, whether it was saved, and what to try. Graphics that come back within three seconds just draw again. The desktop version also keeps a log: its version, the computer's graphics card and what went wrong, without the player's name. It's at most two files of 256 KB, Settings opens its folder, and nothing sends it.
- **A Speed test (#417).** Built: in Settings, from the title only, so that anyone can say how the game runs on their computer. It plays the ready-made station at 1×, then the benchmark's 100-module one at 1× and 10×, and that again in 4K, as the game draws them with its usual settings. Every computer is asked for the same number of dots, 1920×1080's or 4K's, whatever its own screen has. Each scene is measured twice, the second time in reverse, and again if the window is left. 50 frames a second is smooth, 30 playable. The results say what may have spoiled them: running on battery, a processor that slowed down, graphics drawn without the graphics card. They go nowhere until the player copies or saves them, and nothing in them says whose computer it is. Saved games and settings aren't touched.
- **Licences (#409).** Built: Credits opens one text with everything in the game that other people made, and every licence in full. It ships with the game, so it can be read without the internet.
- **One place for descriptions** (#398): a line under every option made the menus long and hard to read. Now each screen has one strip near the bottom that says what the option pointed at does, or else the one last reached or chosen, so the keyboard and touch get it too. It keeps its size, so nothing moves.
  - Each choice has its own words, saying what changes for the player against the usual game, in plain sentences of 25 words at most. They are true to the rules: a difficulty's and an orbit's are still worked out from the simulation's numbers. Screen readers read the same words with the option.
  - What a player mustn't miss stays beside its option: Hard says "One save only", and Geostationary orbit says "Finish a campaign to unlock".
  - The menus are plain lists with square corners, without cards, gradients or bullet points.
- **The logo** (#422): EARTHSTAR stands on Earth's glowing edge. A small station is the crossbar of its last A: a lit module, a solar panel on each side, and a glint of light above and below. The same station over Earth's edge is the game's icon, drawn more plainly when it's as small as a browser tab's.
- **Lettering**: Chakra Petch for the logo, menus and headings. What's chosen is warm yellow, and always marked by more than colour.
- **The name** is Earthstar, chosen on 2027-01-01 (#422). The game was called Orbitwright until then, a name already used by another browser game. The user looked for both trademarks and games with the new one and found no clear problem; an old NES game, Destination Earthstar, is the nearest. What the game keeps in the browser and the label inside its saved files still say `orbitwright`, which players never see: changing them would lose their games and settings. Specs and decision records from before keep the old name.
- **Sound** had its own design session: see [Sound and music](#sound-and-music-decided-2026-12-26).
- **The whole flow was checked** (#363) by keyboard alone, from a first visit to deleting the last game. What that changed:
  - A key held down answers once. Holding Enter at the title went right through a new game and past its briefing, and holding Esc opened and closed the Pause screen over and over.
  - A briefing, a challenge's result and an abandoned station's notice take the focus as they come up, so they are read out, and Enter answers one with a single answer.
  - Continue works from the moment it shows. It had silently waited for the graphics to start.
  - A game just opened has its last story in the news line, which had stayed blank until something new happened.
  - Every word on these screens stands out from what's behind it by at least 6.8:1, the title's even over pure white. The panels in play manage 4.6:1 over the real Earth at its brightest. The accessibility guidelines ask for 4.5:1, and a test holds the screens to that.

What other games taught, from search summaries (no reviews were read this time): Continue belongs first and play should start fast; the best menus feel part of the game's world; Surviving Mars offers an easy start beside the detailed one; Space Haven's nested menus confuse its players, so ours go one level deep.

Look references, and what each teaches (Gamewise review analyses, 2026-12-19):

- **Stable Orbit** (2017): the closest game to ours, a realistic station above Earth. Its look was its strength: animated radiators, turning solar panels, a station "floating convincingly above Earth". Players left after 1 to 3 hours for want of content. Earth below and working hardware make a station feel real; our depth is what it lacked.
- **Space Haven** (2020; see **Inspirations**): pixel art seen at an angle, praised for atmosphere, faulted for hard-to-read colours and tiny text. Mood must not cost readability.
- **Starmancer** (2021): 3D shapes with pixel art, praised for a charming look and a clean, readable interface. The two go together.

### The panels in play (decided 2026-12-26)

The panels had fallen behind the menus: 9 to 12 px monospaced text, boxed tags in small capitals, and most of what they knew shown at once. Three versions were drawn over a late campaign station; clean lists with bars won over cards with dials and over one-line rows that put problems first, because everything keeps its place.

- **Scope**: style, text size and the layout inside each panel. Where each panel sits stays.
- **Feel**: the calm dark glass of the menus, with a few mission control touches such as gauges and status lights. No bezels or physical equipment.
- **Lettering**: Chakra Petch everywhere. Numbers that change keep a fixed width, so they don't jiggle. The font has no fixed-width digits of its own, so a small set of its digits was made with equal widths.
- **Sizes at Normal**: 13 px or more for anything read, 12 px for short labels such as key letters. Text size grows both.
- **Less at once**: each entry shows what a decision needs, and the rest opens when it's selected. No small capitals and no boxed tags: ordinary words in one quiet line.
- **Colour**: blue for what's chosen (the menus keep warm yellow). White when all is well, yellow for a warning, red for danger, each with a symbol. Green is for money coming in and conditions met. Money going out stays red, from the campaign playtest: the one red that isn't danger.
- **Status panel**: Money and Public interest in large figures, then one line per system, always in the same order. Only four have bars: Power (battery charge), Heat (cooling in use), Water and Food (how long they last, full at 10 orbits). Clicking a line shows its overlay; its key letter is at the end of the line. Limits and Wear are buttons below.
- **Contracts**: one open at a time, inside the list. Problems show on closed ones too: a condition not met, little time left, a controversial offer.
- **Launch planner**: what's on the launch first, then folded groups to add from, one open at a time. The vehicle, its load and the Order button always stay in view.
- **Module details**: name and state, problems in plain words, then Equipment (open at first), Crew and air, Power and heat, and Connections. The game remembers which was last open. An equipment row shows its name, wear and Service; clicking it opens Remove and its shedding priority in words.
- **Mission**: a bar for each ambition, the campaign record folded. **Research**: what can be developed first, finished items folded. **Money**: a line per orbit with its net, opening to the detail; News is a tab. **Crew** and **Cargo** take the same rows and buttons.
- **Building tools, notices, hints and pop-ups** take the lettering, sizes and colours, and keep their content and place.
- **When space is short** (1280×800, or larger text) and a module is selected, Money, Public interest and Reserve shrink to one line. The systems and warnings stay whole, and the module's details scroll.
- **Steam Deck**: readable at 1280×800. Controller support is a later decision.
- **Built** (#368 to #373), with these details added on the way: a module's problems sit at the top of its details, each with its fix; a Greenhouse's crop, a Workshop's order and a Control centre's settings come next, before the folded groups; data joins Power and heat. The news line along the bottom opens the News tab. Each window was worked with the keyboard alone at 1280×800 and at every Text size.

### Sound and music (decided 2026-12-26)

The game was silent. Chosen by ear from samples ([spec](specs/sound.md)).

- **Heard from inside the station.** Close up, the rooms on screen; zoomed out, mostly music. Space is silent, so docking and debris strikes are thuds through the hull.
- **The hum tells how the station is doing**: an offline module falls quiet, a known leak hisses, equipment due for Service rattles. It never says more than the game has, and nothing is told by sound alone.
- **Three alarms, none looping**: danger, warning and notice, as chimes. The most serious wins.
- **Buttons and building** are soft and mechanical. Moving the mouse is silent.
- **Music** is calm and warm, a simple tune on soft keys, with quiet between pieces, and grows tense in a crisis. No radio stations or voices.
- **Made in code, except the music**, which comes from a real composer under a licence that allows use in a game that's sold. Music made in code can set a mood, but isn't expected to hold up for hours.
- **Pausing** fades the hum and keeps the music. Speeding up changes no pitch. Camera mode has music and a shutter click.
- **Settings**: volumes for everything, music, the station, and alarms and buttons; silent in the background; M mutes.
- **Built** (#374 to #376): each sound is made on a thread of its own the first time it's needed, so opening a game waits for nothing. The hum is three voices shared by every module, fans, a pump and a whir, in a mix of its own for each kind, with a hiss for a known leak and a rattle for worn equipment. A module with no air in it is silent. A strike is felt 0.7 seconds before its warning. Volumes are sliders in steps of 10%, and the usual ones play each sound as it was made.
- **The music** (#377, #378): five pieces of YannZ's Indie Meditations, one for the title and four for play, and yd's Insistent for a crisis. Each of the five goes round twice, about three minutes, evened in loudness, and a game's first waits 10 seconds so the station is heard. Paused, music is at half. Trouble has to last 2 seconds to count, so a flicker at speed changes nothing. Insistent comes in over 8 seconds, goes on without quiet until things have been calm for half a minute, and leaves a minute of quiet. If it can't be fetched, the calm music drops to about a third instead. Sound is worked out 0.05 seconds ahead, which keeps its cost on a laptop too small to show.

### Crew movement (decided 2026-12-27)

The crew looked like stickers: they drifted half a pixel, and jumped from room to room. Three moving mock-ups were drawn on a real station, and the liveliest was chosen ([spec](specs/crew-movement.md)).

- **How they move**: arms and legs stir, hands work, and people push off and glide head first. Nobody walks.
- **Between modules, only when the game moves them**: a Job, the player's order, an evacuation or shelter. Off-duty crew stay in their own room, so the picture agrees with the headcount.
- **What they do is true**: scientists work at racks that are running, and people on a Job at its part. Everyone else floats, looks around or moves about.
- **Only the picture changes**: Jobs start and end as before. At faster speeds people hurry, and arrive within about two seconds.
- **Spacewalkers** come out of the airlock in use, go hand over hand along the hull, tethered, and go back in.
- **Arrivals and departures** go through the docking port. Spacecraft leave when they did.
- **Visitors and tourists** come out into the module they're docked to. They're still counted in their own spacecraft, the one exception to the headcount.
- **Sleep and exercise**: off-duty crew take turns in sleeping bags and on a working Exercise kit, for show.
- **Trouble**: they hurry to fires and shelter, keep away from flames, and stay by the door in smoke or bad air. Nobody is shown hurt.
- **Built** (#384 to #390): whoever is going home sets off about a sixth of an orbit before, picked by the rule that will send them, and hurries to the port if the spacecraft goes first. A room's crew always have first call on its space, so Visitors come out only where there's room left. Whoever has slept or exercised least goes next. "Bad air" is any smoke the player is warned of, or anything else about the air in the red. Crew sheltering pass through the hatches they shut behind them.
- **Seen from every side** (#395, 2026-12-27): drawn only from the front and spun round, they still looked like cut-outs lying on a floor. Now which side is seen follows what they're doing: their back at a rack, face down gliding, side on at the Exercise kit, their chest in a sleeping bag. Off duty they float loose, curled up or cross-legged, or hold on to a wall, roll slowly, and turn to talk to whoever is beside them. Their role's patch is on their back as well as their chest, so it can still be told at work. Each look is drawn once from 24 sides in one small picture.
- **Checked as a whole** (#391, 2026-12-27): with the autopilot playing campaigns and Free play, and on the 100-module station, at every speed, nobody is lost or doubled. It found that rooms with nowhere else to float to (a node, a docking hub, a Life support module) left people frozen: they now turn a little and settle another way every so often. Turns and rolls keep going the way they began, and a quick trip spreads them out, so nobody spins in an instant. On a laptop on battery the frame rate is what it was before crew moved; at 1× the graphics card does about twice the work, still about half of what 10× asks of it or less.
- **Still** when paused, and with reduced motion, where changing rooms is a quick fade. Only in the Illustrated look during play.

## Decided after the prototype was built

Settled on 2026-11-27, before the first playtest:

- **Challenges** start from your station as it stands; building locks until the challenge ends, crew stay movable; a quarter orbit of grace, shorter than eclipse (a half orbit was tried and let Night shift be won with no batteries).
- **Power stays cyan**, so yellow and red mean warnings only.
- **Shedding is item by item** within a tier ([ADR 0004](adr/0004-power-shortages-shed-by-priority.md)).
- **A new station's red "No power" alert stays**, as a prompt to build power first.
- **Balance numbers** (tank sizes, heat speed, connection capacities, data rates) are tuned after the playtest, not before; [the checklist](playtest.md) asks about each.
- **Next:** playtest, then update this document before designing the campaign or revisiting Godot.

## First playtest (2026-11-30)

The prototype played well end to end. Findings and what was done:

- **External equipment overlapped** when two modules' hardpoints faced the same empty cell. Fixed: external equipment now takes up the cell it faces ([content rule E2a](content-rules.md)).
- **Moving crew wasn't possible once every bed was taken**, and it wasn't clear why. Fixed: + moves a crew member in from the fullest other module when beds are full, and the inspector has a "Move here" picker.
- **Refusals didn't explain themselves.** Fixed: hint popups beside the control say why and what to try, on by default with a setting to turn them off; and a skippable first-play tour (power, battery, habitat, crew, air, cooling, a full orbit, overlays, a challenge), restartable from This game on the Pause screen.
- **A reward would make it more engaging.** For now, won challenges score points (fewer parts score higher; the goal challenge rewards speed) with personal bests. In the campaign, rewards become what the design already plans for **contracts**: money for parts and supplies, and more **launch** windows.
- **Standard felt easy, mostly because resources are unlimited** (building is free and instant). Once the campaign has finite money, supplies and launches, difficulty should become three levels, **Easy, Standard and Hard**, scaling those resources (and keeping Hard's "offline modules cut their networks", [ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md)).

## Campaign playtest (2026-11-30)

The first campaign build (chapters 1 and 2) played in about 35 to 40 minutes, near the target, counting time lost to a wrong choice of launch cargo. The briefing, the guide and the contracts worked. Money was reasonably plentiful: left as it is for now. Findings and what was decided:

- **The campaign's panels are one long scrolling list.** Games normally put them behind buttons. Decided: a bar of icon buttons along the bottom (Chapter, Contracts, Launches, Jobs, Development, Ledger and cargo), each opening one window at a time, with a badge when something needs attention.
- **It wasn't clear when a launch had arrived or a module had docked.** Decided: a notice when a launch arrives (with a Dock button for a module) and when docking finishes, and a badge on Launches while something waits.
- **Launch windows every 5 orbits felt like an unnecessary penalty.** Decided: every 2 orbits in low Earth orbit, as its advantage over higher orbits, with a timeline in the launch planner showing when it lifts off and arrives.
- **Money going out didn't read as negative.** Decided: shown as −$, in red.
- **The news wasn't clear.** Decided, for now: a ticker along the bottom for each new story, with the full history in the Ledger and news window. Revisit if it doesn't work.

## Second campaign playtest (2026-12-01)

The button bar felt natural, the ticker was readable, and launch timing felt right. Findings and what was decided:

- **Some button titles were unclear** ("Ledger" hid the cargo hold, where Install lives). Decided: Mission, Contracts, Launches, Crew, Research, Cargo and Money, with Cargo and Money as separate windows.
- **There was no visible way to cancel placing something.** Fixed: a bar says what's being placed with a Cancel button, and Esc, a right-click or opening a window cancels it.
- **Cargo vehicles should dock at a port the player picks, like modules, and stay while crew unload them.** Decided, with the starting node's east and west reserved for spacecraft as docking ports, crew rotation, 4-seat capsules and a docking node unlock: [docking spec](specs/docking.md).
- **Launch delays and weather** could make scenarios more interesting later: deferred. Later decided and built (#286): a localised thunderstorm over the launch site when a launch is scrubbed for weather, with lightning flashing in its cloud, bright by night and faint by day, a steady glow with reduced motion, and worked out only while the site is in view. Each vehicle has its site: Wallops (Light cargo), Kourou (Medium cargo), Baikonur (Module carrier) and Cape Canaveral (Crew vehicle). The storm builds 2 orbits before the window and clears an orbit after the launch flies; the news names the site; a fault scrub has clear skies. There's no forecast: it's scenery, and the rules are unchanged. Hurricanes, typhoons and cyclones roaming their real basins are an idea for a later update: tried in #285, a storm drawn or swirled by the shader never sat right in NASA's real cloud, so they'd want real satellite photos of storms laid in. Choosing between **space agencies**, each with its own launch sites and vehicles, is an idea for a later update or an expansion.

## Docking playtest (2026-12-01)

The layout around the docking hub made sense, and the cargo pop-up and unloading worked well. The penalty for over-booking launches felt fair, 4 seats per capsule felt right, and docking nodes made the game more interesting, adding something tangible to balance. Findings and what was decided:

- **Water launched beyond the tanks still showed as 15 kg.** Fixed: in the campaign the Water chip shows how long the water aboard lasts (how many kg until an orbit has measured it), and the detail shows the hold.
- **The guide's "step 3 of 3" didn't match what was left of the chapter.** Fixed: the guide counts milestones too, and once the first steps are done it lists what's still to do.
- **Battery charge was hard to see**, and it decides when modules shut down. Decided: the whole Power chip fills to the battery's charge, marked with the shedding floors, with the net gain or draw as its number.
- **Docking needs a visible progress meter.** Decided: a module fills with colour as it docks, and the same for every timed wait on a module (hook-up, unloading, handover), with the time left in its inspector.
- **Contracts need a visual progress meter, and an outcome people notice.** Decided: a bar per running contract and a light per hold; outcomes as notice cards (not modal), which stay until dismissed when a contract fails, and still go to the ticker.
- **Decisions should stop the clock.** Decided: a pop-up that needs a choice pauses the game, and the earlier speed returns after the choice or Later. A setting turns this off. One controller does all of it (#224): Decisions, the attitude, roles and shelter pop-ups (which follow the setting too), briefings and banners pause through it and give back the earlier speed when closed; a speed chosen meanwhile stands; and Space resumes the speed it was paused from, however it was paused. Pop-ups take one place in turn (#225): the shelter prompt first, then roles, then a docking or crew Decision; one that gives way isn't put off, and comes back once the place is free. A Decision's pop-up also waits while a briefing is being read or a build tool is in hand.
- **Before the lab, contracts were too sparse to earn a module launch**, which risks disengagement. Decided: the board offers only contracts the station could meet, topped up every orbit, with at most one greyed "needs a lab" teaser.
- **Contracts need more variety.** Decided: contracts generated from templates with realistic goals and sponsors, sized to what the station can do now: its own spec.
- **Ports are hard to tell apart without text.** Decided: docking ports drawn in their own colour (hot pink: amber, first tried, sat too close to the radiators' orange) as well as rings; free docking ports pulse while a spacecraft waits; and hovering any part shows its key figures (a port's kind and what it joins, a module's temperature, power and crew).
- **Crew rotation makes little sense without fatigue or health.** Decided: hidden in the planner until a later chapter adds long-stay effects; the code stays. Back in the planner from chapter 6, with Fatigue (#236).
- **Ports don't say what passes through them** (crew, air, airlock, cargo). Decided: a hatch between pressurised modules drawn as a double line, a truss joint as a plain bar, an airlock mark, and the hover readout naming what each joint carries.
- **The docking node and escape vehicle should be in the sandbox**, ready for disasters and damage there later. Decided: both placeable in the sandbox.
- **Large stations need zoom.** Decided: wheel, pinch and +/− keys, 25% to 200%, F to fit the station, labels fading when zoomed out.

These are specced in [the follow-ups spec](specs/playtest-followups.md); contract variety in [its own spec](specs/contract-variety.md).

## Built since the docking playtest (2026-12-02)

Everything decided at the docking playtest is built, plus contract variety and a round of restructuring. Ready for the next playtest ([checklist](playtest.md), sections 7 to 9).

**Playtest follow-ups** ([spec](specs/playtest-followups.md), #65): pink docking ports that pulse while a spacecraft waits; hatches, truss joints and airlock marks; a readout on hover for every part; the Power chip as the batteries' gauge; modules that fill as they dock, hook up or unload; a bar per running contract and a light per hold; outcome notices; decisions that pause the game; a board the station can meet, topped up every orbit, with one greyed teaser; water in the hold counted; the guide following the chapter; the docking node and escape vehicle in the sandbox; zoom and F to fit; crew rotation hidden until fatigue exists.

**Contract variety** ([spec](specs/contract-variety.md), #74):

- Contracts generated from 14 templates with fictional **Sponsors**, sized to the station, worded several ways.
- **Story contracts**, about one offer in four, some only in their chapter.
- **Reward choices** on about one commercial contract in four: money, public interest, or money off an unlock. Money off an unlock already under way or developed is paid as money instead, and the outcome notice shows what was paid (#222).
- **Complications** on about a third: an extension, a tighter demand or an urgent add-on, offered as a choice. None comes once an experiment has passed and is sending its results. A contract with holds runs its full time even when an add-on's data goal is met early: the holds are for its length (#220).
- **Standing** with each sponsor: new, trusted, favoured, for bigger and better-paid offers.
- Layout-based holds: equipment fitted and working, a module online, docking ports free, one module kept cool. Five templates use them, and a seventh sandbox challenge, **Broadcast**.

**Restructuring**, from two architecture reviews, with no change to play (the automated run still lands on orbit 119):

- one rule for when **Decisions** pause the game, which fixed three pause bugs;
- one module for how a contract ends (abandoning now shows an outcome notice) and one for filling the board;
- hold kinds, resources and equipment each described once, in a table, and judged once;
- contract cards and what a click means worked out without a browser, and tested;
- the campaign's tick as ordered stages, and its save read from a schema;
- the station read once per frame: a big station's frame went from about 5 ms to 0.5 ms, a tick from about 1.2 ms to 0.3 ms;
- the browser tests split by area and set up by name.

**Still to come** (updated 2026-12-19; chapters 1 to 6, Campaign complete, Free play and its late game, Easy and Hard with Hard's single save, and geostationary orbit are built): playtesting the late game. See "Free play's late game (design session, 2026-12-18)". See "Chapter 6 and after (design session, 2026-12-18)".



## Contract variety playtest (2026-12-02)

Chapters 1 and 2 again, with the checklist's sections 7 to 9. The briefing, launches, crew time and docking worked, and the pace was right. Money felt balanced, so the planned money check is dropped. The docking ship's choice of port or escape vehicle worked well, and docking ports should get harder in the late game, which is good. Contracts start off engaging but turn repetitive; experiments were easy to meet with enough batteries and solar; supplies never ran low; and public interest's effect wasn't clear. Findings and what was decided:

- **Pinch to zoom didn't work on a touchscreen** (only a trackpad's pinch was handled). Decided: one finger drags to pan, two fingers pinch to zoom.
- **Late in the game, a module couldn't be picked or launched** after closing and reopening the planner. A bug: the dropdowns kept showing the last vehicle and module while the planner had reset to light cargo and no module, so picking the shown option changed nothing. To fix, and switching vehicle should drop a module the new one can't carry.
- **A contract asked for a module colder than the station can make.** "Keep one module cool" could ask for 18 to 21 °C, but cooling only brings a module down to 21 °C. Decided: the target never goes below 22 °C. Finer control comes later, from a **Control centre** (see chapter 3 below).
- **The Power chip's text is hard to read with the lines behind it**, and at the chip's size the lines didn't say what they were for. Decided: the charge as a thin bar under the number, coloured by how much is being shed; the shedding floors only in the power detail, each labelled with what goes off there.
- **The bottom buttons could show progress.** Decided: Contracts fills for the contract closest to finishing and Launches for the next arrival, each with a count badge (red if a contract is failing), and hovering either lists every running contract or launch with its own bar.
- **The contract-complete card should go away by itself.** Decided: success cards fade after about 8 seconds; failure cards still stay until dismissed.
- **When a contract is failing, it isn't clear what's wrong.** Decided: a failing hold shows its current value against the target in red ("Lab 24.3 °C, needs below 23 °C"), and hovering it highlights the module.
- **It isn't clear where each orbit's money comes from.** Decided: the Money window breaks each orbit down: funding (with public interest's part in it spelled out) and contract payouts in; modules, crew, equipment, fees and launches out; with one line on what public interest does.
- **There should be a limit on running contracts.** Decided: 3 at once, raised to 5 by a chapter 2 unlock. Whether the limit should come from the station instead goes to the contracts design session.
- **What a contract needs isn't clear** (a lab, certain equipment). Decided: each offer gets a "Needs" line, each item ticked or crossed against the station as it is.
- **New contracts don't show every orbit** (the board only topped up below 3). Decided: one new offer every orbit, the oldest untaken one dropping off a full board of 4.
- **The launch planner covers the Contracts window, and closing it loses the launch.** Decided: the planner becomes the Launches window, and the launch being planned is kept until ordered or cleared.
- **The planner's list is hard to use**: crew near the bottom, no categories, and a module only after picking the module carrier. Decided: crew first, then a module, equipment grouped by role, then supplies; the planner picks the cheapest vehicle that fits, says which, and lets it be changed. Changing a launch ends once it lifts off or is cancelled (#223).
- **Left-drag should move the view**, rather than right-drag. Decided: a left drag on the station pans; a click without dragging still selects or places; right-drag still works.
- **Contracts become repetitive, experiments are easy, and public interest seems to do little.** Decided: a design session, "Contracts, take two", before chapter 3: what keeps contracts different over a long run, whether public interest should do more than set funding (sponsors, story contracts), where the contract limit comes from, and how experiments get harder.
- **What if crew and two ships arrive with no free docking port?** They wait in orbit, cargo and crew safe, until a port frees. Crew rotation still adds little until long stays have effects: left hidden as decided.
- **Launches would be better with images**, later in the pipeline.

**Next, in order** (decided 2026-12-02, after this playtest):

1. **Playtest follow-ups**: a spec and tickets for everything above, the three bugs first (pinch, the stuck planner, cold targets).
2. **Contracts, take two**: a design session, which can run while the follow-ups are built.
3. **Chapter 3, "Open for business"**, designed before it's built (a design session, then a spec, then tickets), as the campaign and docking were. It's the biggest change to the simulation since the prototype: new failure states, and closed hatches cutting the air network (which touches [ADR 0003](adr/0003-shared-networks-not-routed-conduits.md)). The first slice is **Hatches** and **Leaks**: sealing off a module is the layout puzzle at its sharpest. Fires, wear, debris, spare parts and shielding build on them; controversial contracts were designed with contracts, take two (below). The same session designs:
   - a **Control centre**, reaching what its data network reaches, that sets each system to Normal, Boost or Economy: boosted radiators reject more, draw more and wear faster (so one module can be run colder), and economy saves power at lower output;
   - **crew roles** to run it, such as commander, engineer and scientist (as in Kerbal Space Program), where an experienced engineer boosts further or with less wear. They would also give crew rotation a reason, bringing up the roles a station needs.
4. **Easy and Hard** after chapter 3: [ADR 0006](adr/0006-difficulty-decides-what-offline-modules-cut.md) already settles what they change, and they're best tuned once damage exists (Easy has none, Hard more).

Partners, other orbits, chapters 4 and 5, and long-stay crew effects follow.

## Contracts, take two (design session, 2026-12-03)

The session answered the playtest's four questions (what keeps contracts different, what public interest should do, where the limit comes from, how experiments get harder) and took in **Controversial contracts** from chapter 3. Specced in [contracts, take two](specs/contracts-take-two.md). Decided:

- **Four kinds of contract**, alongside commercial or research:
  - **Service:** keep something true.
  - **Build:** have something done by a deadline; met the moment it's done, and what's built stays.
  - **Host:** look after a **Visiting payload** or **Visitors** while docked.
  - **Experiment.**

  Service and Build contracts come from chapter 1, Experiment and Host contracts from chapter 2. One simple Host contract (a student payload) comes from chapter 1, as an introduction.
- **Sponsor tiers:**
  - **Local** offer always, **National** from public interest 40, **Flagship** from 65.
  - Bigger tiers pay more and ask more. Flagship experiments have a 2 °C band and a 70% pass mark.
  - This is what public interest visibly does, besides funding.
- **Each sponsor has a Leaning:**
  - the kinds it offers most;
  - whether it rewards speed, quality or reliability, with a bonus when met;
  - a voice of its own.

  The tone is gentle satire of types of institution (the billionaire's rocket company, the energy-drink brand, the agency that wants everything in triplicate), never of real ones, and never on controversial work: closer to Kerbal Space Program's warmth with a serious undertone.
- **New shapes:**
  - **Programmes:** 2 to 4 linked contracts. The next step waits 4 orbits, and finishing pays a bonus and raises standing.
  - **Rush offers:** about one orbit in eight. They're short, pay 1.5 times the usual (fee, bonus and complication pay too, under the $5M cap on work already done), and are withdrawn after one orbit.
  - **Retainers:** paid every orbit, with a 6-orbit minimum term. Ending early costs 3 orbits' pay; after the term it's free.
  - **Visitors:**
    - They need beds, air, water and food, and a module with only visitors aboard warns of them as a crewed one does. They come in their own capsule, which is theirs: its seats never count as the crew's escape seats, it's never offered to send home, and crew never go aboard, to shelter or otherwise (#218).
    - They pay 2 to 3 times a Service contract of the same length, plus 25% for a wish met.
    - Their offers show the investment and when it pays back.
- **New rewards:**
  - **Supplies, a free launch, or a crew member.** A crew member won rides on the next crew launch that isn't a rotation, in its spare seats: a rotation swaps crew one for one (#218).
  - **Keeping a hosted payload as a Prototype,** a part that can't be bought yet or is better than one that can. It's hard to earn: offered only by trusted National and Flagship sponsors, only on demanding payloads, and kept only after a clean stay.
  - **A whole module,** like BEAM, from one story contract.
- **Controversial contracts:**
  - **When:** from chapter 3 and public interest 40, offered more often the higher it is (about 1 offer in 10 at 40, 1 in 4 at 80).
  - **What they pay:** 2 to 3 times the money.
  - **What they cost:** on accepting, public interest and a level of standing with every Flagship sponsor.
- **Experiments are disturbed** by docking, undocking or unloading at or next to the lab, a spacewalk next door, or a crowded lab. Disturbed time counts against quality, and the card names the cause. Only work under way disturbs: an unload waiting for crew doesn't, and a spacewalk is judged at the airlock its crew go out from, not the nearest one (#220).
- **The contract limit** is two (one before #204), plus one for every 2 crew, plus 2 with Mission control. Everything counts against it.
- **The board and its cards:**
  - **Mix:** the board prefers a kind it isn't showing.
  - **The face:** an offer card shows title, sponsor, pay, flags and one Needs verdict.
  - **The detail:** the full Needs, payback, terms and leaning open on hover (pinned by a click) or a tap on touch, never hover-only.
  - **Running cards** stay as they are.
- **A Sponsors tab** in the Contracts window shows each sponsor's tier, standing, progress to the next level, leaning, and any cooling after controversial work.
- **Variety becomes a test:** at least 3 kinds in any 10 orbits, no template repeated within its rest, and at least 12 sponsors over 100 orbits of the autopilot.

Next: chapter 3's design session (below).

## Chapter 3 (design session, 2026-12-03)

Looked at FTL (doors and venting), Oxygen Not Included (layout decides how bad things get), RimWorld (a storyteller paces events), Frostpunk (a storm announced in advance) and Kerbal Space Program (crew roles). The real precedent for the finale is November 2021, when an anti-satellite test made a debris cloud and the ISS crew sheltered in their capsules each time the station crossed it. Decided:

- **Three slices, each its own spec:**
  - **3a, "Seal it off":** **Hatches**, **Leaks**, **Debris strikes**, **Spare parts**, **Shielding**, **Attitude** and the **Debris crossing**. Specced in [chapter 3a](specs/chapter-3a-seal-it-off.md).
  - **3b, "Wear and fire":** **Wear**, **Fires**, **Bursts** and extinguishers. Designed [below](#chapter-3b-design-session-2026-12-03) as a chapter of its own, chapter 4.
  - **3c, "Run it harder":** the **Control centre** (Normal, Boost, Economy) and crew roles.

  3b and 3c get their own design sessions once 3a has been played.
- **The finale is a forecast Debris crossing**, about 45 orbits after chapter 3 opens, with a countdown on the HUD and mission control's news growing more urgent. It's 3 passes about 2 orbits apart, each about a quarter orbit, with 4 to 6 strikes each.
- **Milestones:** seal off and patch a first **Leak**; fit **Shielding** on the front; reach $5M an orbit of funding (public interest 70, which controversial work pulls against); come through the crossing without being **Abandoned**.
- **Hatches:**
  - The player closes or opens a **Hatch** with a click, at once, even while paused.
  - A closed hatch stops air (the fans) and crew movement; power, heat and data still pass. Crew move only between pressurised modules on one air network (#218): never across a truss, out of a spacecraft still docking, or on Hard through an offline module. Closing a hatch sends the crew on the sealed side to the nearest modules beyond it with room, never into a burning module or one in red. [ADR 0005](adr/0005-per-module-air.md) gets an amendment; [ADR 0003](adr/0003-shared-networks-not-routed-conduits.md) is untouched.
  - Closing a hatch seals off the side the player clicked beside. Crew there move out through it first; it won't close if they'd have no way out. (Decided while building #154: a size-based rule moved crew into the side the player meant to seal.)
- **Leaks and Air pressure:**
  - Each pressurised module has an **Air pressure**, shown beside air quality and as a gauge on its drawing. A leak lowers it across every module its open air network reaches.
  - A small leak takes a three-module network to yellow in about half an orbit and red in about 1½. A large one reaches red in about a quarter orbit.
  - At red, crew leave and won't enter, and the module goes offline after the usual quarter orbit. A red module pulses on the build view.
  - The alert says "Air is being lost: red in about N orbits" for the part of the network affected, updating as hatches change it.
  - A small leak's module is hidden. The player hunts it by closing hatches and watching which side keeps falling, then a "Find leak" **Job** (about a tenth of an orbit per module) confirms or rules out a module. A large leak's module shows at once.
  - A "Patch" Job (about a fifth of an orbit) uses **Spare parts**: 20 kg for a small leak, 60 kg for a large one. A patched module fills back up over about half an orbit, free. A patch closes the size of leak it was paid for (a large patch can close a small one); if that leak has gone, the spare parts go back to the hold (#219).
- **Debris strikes:**
  - Each picks a side of the station (front 60%, each flank 15%, rear 10%), then a module face exposed on that side.
  - Most make a small leak, a few a large one, and some damage external equipment on that face, which stops working until a "Repair" **Spacewalk** (about a third of an orbit, 10 to 30 kg of spares) fixes it.
  - They're paced by a seeded **threat budget**, like RimWorld's storyteller: about one strike every 4 to 6 orbits, with quiet spells, outside the crossing.
  - Decided while building #158:
    - A small leak's news names only the side it came from ("a small leak on the station's front"), not the module, so the hunt still matters; a large leak or damaged equipment names the module.
    - Strikes have a generator of their own, so the board and contracts don't shift them, and start once an attitude is chosen.
    - A strike rolled as equipment damage on a face with nothing to damage makes a small leak instead (a truss face with nothing on it just glances off); a leak rolled on a truss damages its equipment instead.
    - Shielding is never damaged: it took the hit. Damaged equipment taken off rather than repaired is scrapped, not kept, so repairing is the way to keep it.
  - A first small leak comes a few orbits into the chapter, never in the hub and always in a module that can be sealed off, with guided first steps. Paced strikes start after it's patched.
  - Decided while building #159: the first leak comes 3 orbits after the chapter opens, or as soon as the front is chosen if that's later. "Can be sealed off" means every hatch around the module can be closed with its crew finding room elsewhere. The shielding milestone asks for every open front face *that has a hardpoint* to be shielded: a face with no hardpoint can't take shielding, so asking for every open front face could make the chapter impossible for some layouts. (Decided while building #160: a front with no such face meets it at once, rather than never.) The attitude pop-up waits for the briefing to be read.
- **Attitude:** the direction of travel shows as a faint arrow from chapter 1, as flavour. When chapter 3 opens the player picks which side faces forward, with a preview shading each module by exposure. Changing it later costs $8M and an orbit of manoeuvring with no launches or dockings.
  - Decided while building #157: a module face is **open** (strikes from that side can reach it) when nothing of the station stands beyond any cell of it along that line, so modules shade those behind them. A module's exposure in the preview is its worst open, unshielded face. Visiting spacecraft and escape vehicles aren't hit. The first choice is free. A turn is refused while a booked launch would lift off during it (move or cancel the launch first), and the arrow points east until an attitude is chosen.
- **Shielding** is external equipment covering one exposed face of a module and its equipment on that face. It stops three-quarters of strikes from doing damage, weighs 300 kg, costs $3M, and is fitted by spacewalk.
  - Decided while building #157: it covers the whole face its hardpoint is on, so a face with no hardpoint can't be shielded. It's orderable from chapter 3 (content rule E11).
- **Spare parts** are a supply launched by the kg at $0.02M per kg. Chapter 3 starts with 50 kg.
- **Shelter:** a pass's warning offers "Shelter crew". Sheltered crew wait in the **Escape vehicles**, can't be stranded and do no jobs, and come out when the pass ends.
  - Decided while building #160:
    - The countdown is a HUD row from the forecast to the last pass. The warning, a quarter orbit before each pass, pauses the game with a "Shelter crew" / "Keep working" prompt, after the chapter briefing if that's open; "Keep working" puts it away for that pass.
    - Crew come out only to somewhere fit: online, not burning, its air not red, not losing air if anywhere else will do, and reached through hatches that are open (the shelter's own open as the pass ends; hatches the player shut stay shut). If the hatches open only onto air that's red or losing, anyone with nowhere fit stays in the escape vehicle, hatches shut, until somewhere is ("Seal off or patch the leaks"): opening them would strand the very crew Shelter protects. If the air beyond is fine but every module there is full, the shelter still ends: the hatches open and they stay aboard the vehicle, breathing the station's air (#219).
    - Shelter goes only to escape vehicles the crew can reach through open hatches and that aren't burning or in red. A crew that would have to cross a closed hatch is refused with "open the hatches on the way" (#219).
    - The shielding milestone's front is shaped by the station's own modules and escape vehicles; visiting spacecraft and cargo ships don't count. An escape vehicle counts by its cell at the docking port: the rest of its length (#298) is no cover from debris. A face counts as shieldable only if one of its hardpoints is free to take shielding: a hardpoint blocked by a neighbour doesn't (#219).
    - Leak work (Find leak, Patch) reaches a module sealed off behind its own hatches: crew go in suited and shut the hatch behind them. Before, a patch waited behind a closed hatch, so "seal it off, then patch it" meant opening a holed module back onto the station and draining it.
    - No paced strikes from the first warning to the last pass: the crossing's own strikes are the threat then.
    - The campaign autopilot comes through chapter 3 by orbit 168, 49 orbits after chapter 2 (45 to the crossing, then its passes). It seals off every leak and patches it through the hatches, keeps a module holed more than once sealed, and shelters for each pass. It opens a patched module's hatches once its air is back, or sooner if crew cut off from life support behind it are short of air (#219: with crew no longer walking through closed hatches, seed 1's sheltering crew were otherwise stuck where CO2 built up). Money is plentiful by then ($190M): chapter 3's pressure is air and time, not cash.
- **Saves already in chapter 3** get the opening when they next load: the attitude choice, a fresh 45-orbit countdown and the starting spares.
- **Easy and Hard** wait for the difficulty work after chapter 3.

## Chapter 3b (design session, 2026-12-03)

Chapter 3 ends at the crossing, so 3b becomes **chapter 4, "Keep it running"**: looking after the station, then getting by alone. Specced in [chapter 3b](specs/chapter-3b-wear-and-fire.md). Decided:

- **Wear:** only **Equipment** wears, and only while it runs: about 60 orbits from new to fully worn (30 made servicing a job every orbit). Worn equipment works at full output. Nothing fails below half worn; past it the chance climbs to about 1 in 4 an orbit at full wear, and a failure leaves it **Damaged**, fixed by Repair. Chapter 4 opens with every piece at a seeded 20–50% wear; there's none before it, or in the sandbox and challenges.
- **Service** clears wear: crew time and 5 kg of **Spare parts**, a spacewalk for external equipment. Repair clears it too.
- **Wear stays with the piece (#230, decided 2026-12-17):** a piece taken off goes to the **Cargo hold** with its wear, and comes back with it when it's fitted again, so taking a piece off and on is no way round a Service. A worn piece in the hold can be serviced there before it's refitted: inside work for one crew member, the usual 5 kg of spares, no spacewalk. The hold shows each worn piece's wear, and an install takes the least worn piece of its type.
- **Fire:** when internal equipment that draws power fails, one time in three it also starts a **Fire** in its module; external equipment can't burn. A fire grows from small to large in about a quarter orbit, burns oxygen, adds heat and makes **Smoke**, an air reading that spreads like CO2, counts towards Offline and is scrubbed slowly. A large fire spreads through open **Hatches** after a further quarter orbit.
- **Putting it out:** **Fight fire** is a quick job using 1 **Extinguisher** on a small fire, 2 on a large one; crew go in even when it's sealed off, as for leak work. Sealing it off instead starves it in about a quarter orbit, leaving the module **Burnt out** until a **Refit** (about half an orbit, 40 kg of spares) brings it back and repairs what's inside. Chapter 4 opens with 4 extinguishers; more are $0.5M and 10 kg each.
- **Bursts:** batteries only for now (no pressure tank exists), likelier when worn or hot; a burst damages the battery and starts a fire.
- **When something goes wrong:** a fire starting pauses the game. Bursts, failures, leaks and debris damage drop the speed to 1×, only ever slowing it, never unpausing.
- **Pacing:** failures roll from wear on a seeded generator of their own, saved. A guided first fire comes 3 orbits in ("Put it out", shown once it starts, then "Service something"); paced failures wait until it's out.
- **The finale is a Launch stand-down, with no warning,** as real ones come: a launch fails at a seeded point 20 to 35 orbits in (the player's booked cargo launch if there is one, its cargo lost and half its price back from insurance), and every launch is grounded for a seeded 10 to 14 orbits ("about 12"). Booked launches inside it are refunded; anything in flight still arrives. The briefing says launchers fail, and the **Reserve** HUD row (orbits the station could last alone; yellow under 12, red under 6) keeps it fair.
- **Milestones:** service a first piece of equipment; put out a first fire with extinguishers; hold public interest at 70; come through the stand-down without being **Abandoned**.
- **Left out:** pressure tanks, docking mishaps, module wear, Easy and Hard tuning; the Control centre and crew roles stay in 3c.

Built (#164), and decided while building:

- **Internal equipment can now be Damaged and repaired**, as inside work: wear fails it like external equipment. Its repair prices join `REPAIR_SPARES` (data storage 10 kg, battery 15, lab rack 20, oxygen generator and water recycler 30). A damaged battery stores nothing.
- **Shielding doesn't wear**: it's passive, and never damaged (R7).
- **Durations:** a service inside is 120 ticks (a tenth of an orbit), an inside repair 240; outside, both take a spacewalk's time to that hardpoint.
- **Chapter 4 brings 30 kg of spare parts**, enough for a few services before the first launch.
- **Failure odds at full wear** are a hazard of 0.25 an orbit, so a fully worn piece fails within an orbit about 22% of the time.

Built (#165), and decided while building:

- **Smoke is measured in g per m³** (yellow 0.25, red 1), kept per module like the other gases and mixed by the fans. The CO2 scrubber clears 3 kg a day.
- **Fire sizes:** a small fire burns 50 kg of oxygen a day and makes 2 kW and 4 kg of smoke a day; a large one three times that. Bent well past a real cabin fire's pace so the player has time to act.
- **A fire's heat goes into its module's heat**, so the cooling loop carries it away while it can: a fire shows first as heat made, and as temperature only once cooling falls behind.
- **Fight fire takes its extinguishers when queued, by the fire's size then.** If a small fire grows large before crew reach it, one extinguisher only knocks it back to small, and it must be fought again.
- **The alerts list fires first**, and a fire is drawn as flames in its module's corner: one when small, three when large.

Built (#166), and decided while building:

- **A fire is sealed when no open air connection touches its module**; the starve clock starts then and resets if a hatch opens. Sealed, it starves after a quarter orbit, the same time a large fire takes to spread, so closing the hatches is a real alternative to extinguishers, at the module's cost.
- **A job gives back what it took when it can't go on (#221):** its parts, spares, extinguishers and fee, when the spacecraft it's on leaves, and a Service whose piece fails first is called off, as a Repair is needed now.
- **Burnt out damages every slot piece but Shielding**; hardpoints outside are untouched. The module stays offline whatever its temperature until a Refit: 40 kg of spare parts and half an orbit of crew work, reaching it through closed hatches like the other leak and fire jobs.
- **A battery's burst is rolled every tick it runs**, whatever its wear: about one in a thousand an orbit cool and new, plus up to 2% at full wear and 1% for each °C above 25. A burst damages it and, in a pressurised module, starts a small fire.

Built (#167), and decided while building:

- **The first fire picks a worn piece that draws power, never a battery**, in a pressurised module joined to the station's air; a crewed one first, else any (the starting habitat has no slots, so it's usually the life support module). The piece fails, fully worn, and a small fire starts there.
- **Paced failures and bursts are held from chapter 4's opening until the first fire is out**, as debris was for chapter 3's first leak. Wear still builds meanwhile.
- **Chapter 4's guide is Put it out, then Service something.** Chapter 4 had no guide checks before this, so its card never moved on; it does now.

Built (#168), and decided while building:

- **The Reserve counts services as wear builds**: every working piece needs a service (5 kg) each time it reaches half worn, about every 30 orbits, plus repairs owed for damaged pieces not yet queued. A burnt-out module is owed once, as its Refit (40 kg, which repairs what's inside), and nothing once the Refit is queued (#221). Extinguishers count the fires failures and bursts can be expected to start, and any fire burning that isn't being fought. With no extinguishers the Reserve is 0 and red: there is always some chance of a fire.
- **The Reserve row shows how long and what runs out first** ("8 orbits · spare parts"), from chapter 4.
- **The failing launch is the soonest cargo launch still on the ground**, whatever its window; crew launches and module carriers are never the one lost, only refunded if they fall inside the stand-down. With nothing of the player's booked, the news says a launcher failed with no cargo of theirs aboard.
- **Ordering is refused for the whole stand-down**, with the orbits left in the reason, and the HUD counts down to the return to flight.
- **A sponsor's launch for a Host contract waits too (#314)**, if it hasn't flown: it takes the first **Launch window** after launches return, and the contract runs longer by the same wait, so its deadline moves with it. A turn to a new **Attitude** and a supply strike hold it the same way, though a strike lets **Visitors** fly. The contract's card says when they arrive and why they're late, and an offer says it before it's accepted.
- **Pace:** the autopilot finished chapter 4 by orbit 209, 41 orbits after chapter 3, with $257M and 76 interest, after 23 services and 2 fires fought (2026-12-04). Its lowest Reserve was 4 orbits of spare parts at the chapter's opening: 30 kg doesn't go far on a grown station, which is the point.

## Chapter 5 (design session, 2026-12-04)

Chapter 5, **"Breakthroughs"**, is a new era of specialism: science at its peak, with the world's politics pressing on it. Looked at Mars Horizon (public support and rival agencies racing to milestones), Tropico (superpower relations), Frostpunk (a moral price for pragmatic choices) and Suzerain. The real precedents are the ISS after 2022: Russia's threats to withdraw, 36 OneWeb satellites stranded at Baikonur by sanctions, and disinformation from the agency's own head. Decided:

- **Scope:** **Breakthroughs**, **Crew roles**, a steeper interest fade, and **Partners** arriving as two rival **Blocs**. The **Greenhouse** moves to chapter 6 with the Harvester and Workshop, where food self-sufficiency is the goal. The **Control centre** (3c's Normal, Boost and Economy) and long-stay crew effects such as fatigue are deferred.
- **Why geopolitics:** a steeper fade alone is a passive drag. Who the station works for is the dilemma that makes high interest hard to hold.
- **Public interest fades faster the higher it is:** 0.2 points an orbit below 50, plus 0.05 for each point above 50 (1.2 at 70, 2.2 at 90). Holding 90 takes a research result every few orbits. The autopilot re-measures chapters 1 to 4 after the change.
- **Breakthrough programmes:** each bloc's Flagship sponsor offers one, a **Programme** of three experiments, each offered once the last is met and each passing at 70%. Only one runs at a time, and taking it is working for that bloc.
  1. 4 orbits in a ±3 °C band.
  2. 8 orbits in a ±2 °C band with no **Disturbance**.
  3. The **Long run**: 16 orbits at ±2 °C, never shed through eclipse. It can't be paused or moved once started, nor its rack removed (#220); a break costs quality rather than restarting it.

  Each step makes the lab's layout matter more: cooling, then quiet, then power through eclipse. A Breakthrough gives +25 interest and the Flagship sponsor's money.
- **Crew roles:** a crew member is a scientist or an engineer, chosen in the launch planner and shown on the crew picker. A scientist tending a rack adds 25% to its run speed. An engineer is 25% faster on Service, repair, Patch, Find leak, Fight fire and Refit. Either can do any work, with no penalty. A rotation is how the mix changes. When chapter 5 opens, a pop-up has the player assign roles to the crew aboard.
- **Blocs:** two fictional blocs, never real countries, with names and voices in data. When chapter 5 opens, the campaign's **National** and **Flagship** sponsors are split between them by the seed, keeping their **Standing**. **Local** sponsors stay neutral.
  - **Rivalry:** meeting a contract for one bloc lowers the rival's Standing by half a level. Neutral sponsors cause none. Controversial contracts keep their cost with every Flagship sponsor.
  - **At Favoured**, a bloc offers its own launch vehicles at 20% off. Partner unlocks wait for chapter 6.
- **Launch vehicles gain a maker:** a bloc or a neutral commercial one.
- **World events,** seeded, never in the chapter's first 5 orbits, and never on Easy:
  - **Scrutiny:** a bloc is under scrutiny for 6–10 orbits, and the news says why, such as a weapons test or a border crisis. Each of its running contracts costs about 1 interest an orbit, abandoning one costs no Standing, and its new offers show the interest cost up front. The first comes about 6 orbits after the player accepts a programme and hits the chosen bloc, to teach the dilemma. After that, one every 15–20 orbits, on either bloc.
  - **Disinformation:** a bloc whose Standing falls to its lowest drains about 1 interest an orbit for 8 orbits. Delivering any research result cuts it short.
  - **Escalation:** once in the chapter, after the long run starts, the bloc the player didn't choose has its launchers grounded for 4–8 orbits. It works like the **Launch stand-down**, but partial: booked launches on those vehicles are refunded, and neutral vehicles cost more meanwhile. The planner never picks a grounded vehicle, and picks by the price the player pays (#223).
- **Milestones:**
  - Deliver a Breakthrough (its long run at 70% or better).
  - After a Breakthrough, hold public interest at 80 or more for 5 orbits in a row (#203: only once one is delivered; #204: 80, was 85).
  - Reach Favoured Standing with a bloc.
  - Have at least 2 scientists and 2 engineers aboard.
- **Opening:**
  - The briefing frames the new era and introduces the blocs.
  - The roles pop-up assigns the crew aboard.
  - The guided steps are **Assign roles**, **Choose a programme**, then **Start its first experiment**.
- **Defaults:**
  - Saves already past chapter 4 get the opening when they load.
  - The autopilot proves the chapter winnable, aiming at about 40–50 orbits, and records its pace.
  - Easy and Hard stay deferred.

Built (#172), and decided while building:

- **A module's crew stays its headcount, with how many are scientists beside it**; the rest are engineers. Nothing that counts crew (beds, seats, air, food) changed.
- **The station keeps its count of scientists**, so crew moved by an evacuation, a shelter or a hatch keep their roles: after every command and each tick the scientists are put back where the crew are, labs first (#218).
- **The pop-up is a count of scientists**, starting at half the crew, rather than a toggle per person: crew are anonymous headcounts, so only the mix matters.
- **A job takes a free engineer when one can reach it**, from anywhere on the station, before a scientist nearby: scientists keep to their racks. A spacewalk with an engineer on it counts as engineered.
- **Scientists tend a module's first racks**, two racks each, as crew always have.
- **On a rotation, the crew aboard the old vehicle go first, then engineers, then scientists.** To send scientists home, move them into the old vehicle before the handover. The launch planner has a Scientists row from chapter 5.

Built (#173), and decided while building:

- **The blocs are the Aster Accord and the Talon Compact.** The split is worked out from the seed whenever it's needed, so saves don't store it: the cast's and the story contracts' National and Flagship sponsors, each bloc dealt half the Flagships and half the Nationals. A cast name that's also a story sponsor's (Kestrel University) is that story sponsor, and Local.
- **A bloc's Standing is the best Standing among its sponsors met.** Favoured with a bloc means one of its sponsors is Favoured.
- **Half a level is a strain.** Standing stays new, trusted or favoured; a sponsor strained by the rival's work drops a level the next time, and its own contract met clears the strain. A sponsor at new has nothing to lose. The Sponsors tab says when one is strained.
- **Makers:** the light cargo vehicle and the crew vehicle are commercial; the medium cargo vehicle is the Aster Accord's and the module carrier the Talon Compact's. The discount comes off the vehicle, not its cargo, and launch credit covers the discounted price.

Built (#174), and decided while building:

- **The programmes are Bone Regrowth (the Aster Accord) and Flawless Alloy (the Talon Compact).** Each is offered by its bloc's Flagship sponsor, the first by name for the seed, so a save needn't store it.
- **A programme's steps are research contracts on the board**, kept there by a stage of their own: board turnover never withdraws them, and an old save gains them. Only the step under way is offered for the running programme; the other bloc's first step stays on the board, its Accept disabled with the reason.
- **Taking the first step counts as working for the bloc**: the rival bloc's sponsors are strained then, not when the Long run is delivered. Each step met pays as a contract; the Long run met adds the Breakthrough's +25 interest and money on top.
- **A step not met ends the programme**; its sponsor offers the first step again after 12 orbits. Abandoning a step counts as not meeting it.
- **The Long run can be placed and moved freely until it first runs**; after that it can't be paused or moved. Its card counts down the orbits of rack time left and warns when the lab nears the edge of its band or a spacecraft is waiting to dock.

Built (#175), and decided while building:

- **No Scrutiny comes until a Breakthrough programme is first taken on.** The first then comes 6 orbits later, on that programme's bloc; each later one 15–20 orbits after the last ends, on either bloc, drawn from the world's own generator. Only the first is pinned to a bloc.
- **Scrutiny's cost is per contract**: 1 interest an orbit for each of the bloc's contracts running, the Breakthrough step included, taken a little each tick. Abandoning one of them costs no Standing, but its fee is still due.
- **"Standing falls to its lowest" means a bloc's Standing (the best of its sponsors) dropping from trusted or favoured to new.** A bloc the station never worked for starts at new and never falls, so it never runs Disinformation. A drop in the chapter's first 5 orbits is noticed once they're over.
- **A research result is any research contract met**: it ends every Disinformation campaign at once.
- **Offers and running contracts of the bloc under scrutiny say so on their cards**, with the cost and the orbits left; the HUD has a Scrutiny row and a Disinformation row while they last.

Built (#176), and decided while building:

- **The Escalation is scheduled when the Long run is taken on**, 2–8 orbits later, seeded, on the rival of the programme's bloc, for 4–8 orbits. It comes once a campaign.
- **Grounded vehicles are greyed out in the launch planner**, saying why, and ordering one is refused; commercial vehicles show their 25% premium. Booked launches on the grounded vehicles that haven't flown are refunded in full, launch credit included.
- **Interest held is counted continuously**, not orbit by orbit: from the tick interest reaches 80 (85 before #204) until it drops below. The milestone shows how many of the 5 orbits are done, or the interest now.
- **Pace:** the autopilot finishes chapter 5 by orbit 251, 42 orbits after chapter 4, about 28 minutes at 3×. It assigns half the crew as scientists and moves them into the lab, runs the Aster Accord's programme step by step (the Long run through every eclipse), keeps a reserve, and comes through the Escalation. Interest held at 85 is met soon after the Breakthrough's +25. A player who leaves engineers tending the lab finds racks untended whenever upkeep calls them away: in the first try the chapter took 154 orbits.

Built (#200), from the design critique's finding that nothing in chapter 5 needed a layout change:

- **A Breakthrough programme's later steps run hot.** The rack running step 2 gives off 1.5 kW more heat, and the Long run's 3 kW more, while it's powered; the first step none. The heat comes from the rack, so there's nothing new to place: the layout has to carry it to the radiators.
- **The offer says so first.** Its Needs ask for "cooling for 3 kW more at the lab", judged with everything on the station running, not at a quiet moment in eclipse when shed equipment makes less heat, and with every radiator working, though eclipse may shed some (#220). The band is met by any lab with a rack in it at that temperature, not only the warmest lab (#220).
- **The readout says where the heat is held back.** A module whose cooling can't keep up shows it in its inspector, and the running step's card says why: a full connection named, or the loop's radiators too few.
- **Pace:** the autopilot's chapter 4 station (9 kW of radiators for a 7 kW load, the lab's hardpoints taken by a radiator and shielding) can't carry the Long run. It waits for a truss of three radiators, about 5 orbits, and finishes chapter 5 by orbit 255, 46 orbits after chapter 4 (was 42). Before it learned to wait, it took the Long run in eclipse, failed it, and took 96 orbits.

Built (#201): Scrutiny gets a crew answer, the **Independent review**.

- **A Job, paid up front.** While a bloc is under Scrutiny and the station runs one of its contracts, a running card of that bloc offers it: $5M now, and one crew member's time in the station's own pressurised module with the most crew, never a spacecraft, which could leave with it (#221). Once done, the bloc's contracts cost no interest for the rest of the spell. One per spell; a review still under way when the spell ends is called off and refunded, as is one cancelled.
- **2 orbits of crew time, not the 6 crew-hours first suggested.** At 92-minute orbits, 6 hours is 4 orbits, more than half the shortest spell, leaving little to save. About 3 hours (2 orbits) leaves the review worth doing early, and still costs a crew member who isn't tending racks or doing upkeep.
- **The news names it** when Scrutiny begins, and the running card says when a review is under way or has cleared the station's name.
- **Pace:** the autopilot orders one whenever it can (2 in chapter 5) and still finishes by orbit 255.

Built (#202): Disinformation gets a layout answer, the **Open-data antenna**.

- **New equipment with a role of its own.** It publishes the station's results openly: while it's fitted on a hardpoint, powered and on a module that's online, Disinformation drains nothing. It sends no data, so with no Disinformation it does nothing. It draws 0.3 kW at tier 4, like the comms, so a station short of power sheds it in eclipse, and the drain comes back then.
- **An unlock gates it.** The **Open-data** unlock comes with chapter 5 ($30M, 4 orbits); until it's developed, the antenna is left out of the launch planner and a launch carrying it is refused. Unlocks can now gate equipment as well as modules.
- **Its cost is room.** By chapter 5 the autopilot's station has no free hardpoint and no spare power: the antenna needs a truss of its own, with solar panels to run it, or the Long run's rack is shed through eclipse. The autopilot launches one (a truss with the antenna and two solar panels), docked where its hardpoints face open space, and finishes chapter 5 by orbit 255.
- **The news names it** when Disinformation begins.

Built (#203): late pressure, on interest and on money.

- **Diminishing gains.** Each rise in public interest lands in full up to 70, then shrinks in a straight line to half its size at 100. Losses never shrink, and the Breakthrough's +25 is exempt: news everyone hears. The news shows a shrunk rise with what it would have been, such as "+5 interest (+8, less at high interest)".
- **Why 70 and half, not 50 and a quarter.** The ticket's first numbers (full at 50, a quarter at 100) also shrank chapter 4's climb to 70: the autopilot's interest fell below the National tier, its offers dried up, and chapter 4 took 179 orbits instead of 41. A quarter at 100 also meant nothing held 85 after a Breakthrough: steady research at a 4-crew station adds about 1 point an orbit there, against a fade of 2. Starting at 70 leaves chapters 1–4 as they were.
- **The hold (at 85 then, 80 since #204) counts only after a Breakthrough.** Chapter 4's closing bonus and a couple of results carried chapter 5's opening above 85 for 6 orbits, which would have met the milestone before any Breakthrough. It now says "After a Breakthrough, …" and its progress line says the count waits.
- **Specialists cost $0.5M an orbit**, twice a generalist: from chapter 5, every seat goes to one. Module upkeep stays at $0.1M: at $0.15M, chapter 2 took 20 orbits longer and the chapter 5 station ran out of money.
- **Pace and money.** The autopilot finishes chapter 5 by orbit 257, 48 orbits after chapter 4, with $260M (it was $514M before #200–#203): less than three module carriers. A player at chapter 5 now picks work for interest or for money: the autopilot keeps one contract slot for other work and the rest for research, and buys one truss of solar panels and radiators as the programme starts, so the hot steps and the Long run's eclipses are covered.

Built (#204): chapter 2 pacing. Chapter 2 was mostly fast-forwarding: 113 orbits, 87 of them with no decision, saving about $185M for the lab and then again for its racks.

- **The Lab partnership opens chapter 2.** A story contract (Kestrel University) on the fresh board that opens the chapter, and never drawn otherwise: keep 2 crew aboard for 4 orbits, and it pays 55% of the lab's cost (module and module carrier) as launch credit. The ticket said half; 55% was the user's call, to bring the lab a few orbits sooner. Launch credit comes off a vehicle's price, so it stays under the carrier's $110M. The lab now arrives about orbit 22 instead of about 60.
- **The contract limit starts at 2**, not 1: a 2-crew station runs 3 contracts, so the board's work fills the waits. Contracts with layout holds the station already meets (paying guests, a press visit, a visiting vehicle), and hosted payloads, are what fills them.
- **Chapter 2 asks for four experiments**, not two. With the waits gone it took about 40 orbits, under the 50 to 70 aimed for; four experiments make it 56, all spent working.
- **Chapter 5's hold is at 80, not 85.** The shorter campaign reaches chapter 5 about 60 orbits sooner, with less interest and Standing behind it. The autopilot delivered the Breakthrough but never held 85 afterwards: the Breakthrough landed it at about 82 to 86, and the fade took it back down. Before #204 it passed only because the Breakthrough came at 65 interest and landed at 91. At 80 it holds soon after, as #203 meant.
- **Pacing is measured.** The winnable test records the orbits in which the autopilot makes a real decision (re-placing an experiment and toggling a hatch don't count) and reports each chapter's orbits without one and its longest wait. It fails over 5 orbits, or 7 in chapter 2.
- **The one long wait** is early in chapter 2, orbits 9 to 15: the credit is in, two contracts are running, and nothing on the board fits a station with no lab and no antenna. An antenna on chapter 1's first cargo closes it, but then chapter 3 ends with too little money for chapter 4's first wear failures. Left for a follow-up.
- **The autopilot plays more like a player**, which the shorter campaign needed: it moves crew into an empty lab from wherever they are if the habitat is offline (it only looked in the habitat, so the racks went untended); it keeps 100 kg of spare parts through chapter 3 (60 wasn't enough to patch a large leak and two small ones from one debris pass); it patches small leaks first; it turns down controversial work from chapter 4, when interest is a milestone; and in chapter 5 it takes public interest where a reward offers the choice.
- **Pace and money.** Chapters 1 and 2 are done by orbit 63 (was 119), chapter 3 by 112, chapter 4 by 154, and chapter 5 by 199, 45 orbits after chapter 4, with $206.5M: still under three module carriers (#203).

## Chapter 6 and after (design session, 2026-12-18)

Everything left in the design after chapter 5, settled before any tickets. Decided in rounds; later rounds fill in numbers.

Round 1:

- **Chapter 6, Self-sufficient, is the last chapter.** Completing it shows a **Campaign complete** screen with the run's record, then the player may carry on in **Free play**: the same station, no more milestones.
- **Only supplies launches break self-sufficiency.** A launch carrying food, water, **Spare parts** or **Extinguishers** resets the count. Launches of crew, modules or equipment alone may still fly, so the player can still grow and rotate.
- **Fatigue** arrives in chapter 6: it rises the longer crew stay aboard, past a threshold it slows their **Jobs**, and a **Crew rotation** clears it. One number, one effect, so rotation matters again without a health model.
- **The Control centre** stays, as a chapter 6 **Unlock** developed like any other. It is a module that sets each system it reaches over the data network to Normal, Boost or Economy; Boost costs extra **Wear**. No per-crew skill bonus.
- **Other orbits come after the first campaign.** Geostationary is the only new one, offered at New campaign once a campaign has been completed. Dawn-dusk, lunar orbit and Lagrange points stay deferred.
- **Scrubbed launches**: weather or a technical fault slips a launch to the next window, with news; nothing is lost. Seeded like other causes: never on Easy, sometimes on Standard, more often on Hard, from chapter 2.
- **Easy and Hard get one tuning pass after chapter 6**, measured by the autopilot on each difficulty: Easy is won with a wide margin, Standard stays as it is, Hard is won by the autopilot on at least one of the three seeds.
- **Partner unlocks**: each **Bloc**'s Favoured **Standing** brings a discount on one chapter 6 unlock and one exclusive, better tier of a piece of equipment.

Round 2 (numbers are starting points for the tuning pass):

- **The run is 30 orbits.** Its count starts once a **Greenhouse** has harvested, the **Harvester** has delivered and a **Workshop** is built; a supplies launch lifting off sets it back to zero. The milestone reads "12 of 30 orbits without a supplies launch".
- **Chapter 6's milestones**, in order: a first harvest from a Greenhouse; a first Harvester delivery; first **Spare parts** made in a Workshop; the 30-orbit run.
- **Greenhouse**: a module (developed, launched, docked, hooked up) that takes power, water and heat rejection and gives food, a little oxygen and takes in some CO2. One feeds 2 crew. The first crop takes 4 orbits, then food lands in the hold every orbit. A full orbit without power or water kills the crop, which starts again. A heavy power draw makes its place on the power and thermal networks matter. No tending job.
- **Harvester**: a chapter 6 **Unlock** with no module. Every 6 orbits it docks at a free **Docking port** with 60 kg of water (as ice) and 40 kg of **Ore**. With no free port it waits an orbit, then leaves without delivering, with news: keep a port free.
- **Workshop**: makes Spare parts from Ore, kg for kg, about 5 kg an orbit, while powered with a crew member aboard. "Make an extinguisher" is a Job using 10 kg of Spare parts. No separate better-recycler unlock.
- **Fatigue is per crew member**: each counts their orbits aboard; from 40 they are fatigued and their Jobs take 1.5 times as long. A **Crew rotation** sends home the crew the player picks. The Crew panel shows each person's orbits aboard. Crowding doesn't speed it, for now.
- **Control centre**: the setting is per module, in the inspector, and applies to every piece of Equipment with an output (life support, recyclers, Greenhouses, the Workshop) on its data network; never experiment racks or antennas. Boost: output, draw and wear +25%. Economy: output −25%, draw −40%, wear halved. Needs power, not crew.
- **Scrubbed launches**: 0% of launches on Easy, 10% on Standard, 20% on Hard; never twice in a row for one launch; never during a **Launch stand-down**. The news gives the reason. Contract deadlines are not extended.
- **Geostationary**: the same six chapters. Launches cost twice as much (3 times before tuning, #245), windows every 8 orbits; no **Eclipse**; radiators lose a fifth of their capacity to the sun (a third before tuning); **Fatigue** rises 1.5 times as fast (radiation); half the **Debris strikes**; a new contract kind, **Relay contracts**, pays for keeping antenna downlink spare for a run of orbits.
- **Partner unlocks**: the Aster Accord gives the Greenhouse at half its development cost and an exclusive Closed-loop recycler (98% water recovery); the Talon Compact gives the Workshop at half cost and an exclusive Hardened life support (half the wear).
- **Campaign complete** shows orbits taken, difficulty, seed, money at the end, peak public interest, contracts completed, Breakthroughs and the Favoured bloc, kept as a personal best per difficulty, and says geostationary is now open at New campaign. **Free play** keeps the board, wear and damage, with no milestones.
- **Chapter 6's unlocks** (Greenhouse, Harvester, Workshop, Control centre) are all offered when it opens, developed for **Money**; prices come from the tuning pass, and Partner discounts apply if already Favoured.

Round 3:

- **Fatigue starts at 0 for everyone when chapter 6 opens**; later crew start at 0 when they arrive. It applies in the campaign from chapter 6 and in **Free play**, never in the sandbox or challenges. Threshold: 60 orbits aboard on Easy, 40 on Standard, 30 on Hard, checked in the tuning pass.
- **Supplies arriving from Earth set the run back to zero**, by launch or as a contract's reward in kind; from chapter 6 the board stops offering supplies as a reward, so it can't catch the player out.
- **What the new modules hold**: the Greenhouse has no slots and no crew; the Workshop has 1 crew place and makes parts only while someone is in it; the Control centre has no slots and no crew and must be on a data network.
- **Built-in pieces**: the Greenhouse's grow lights and the Workshop's fabricator are **Equipment** that wears, fails, can catch fire and is serviced like any other, which makes Boost a real trade-off.
- **Chapter 6 opens like the others**: a briefing ("Earth can't fly food up forever"), guided first steps (develop the Greenhouse, dock and hook it up, develop the Harvester and keep a port free, the Workshop), and a public interest reward on completion before **Campaign complete**.
- **No story contract up front.** The autopilot's pacing count decides whether chapter 6 needs one.
- **Tested by the three-seed playthrough to Campaign complete**: the autopilot develops and places the Greenhouse, Harvester and Workshop, keeps a port free, staffs the Workshop, rotates its most fatigued crew and stops supplies launches. Chapter 6 aims for 45 to 60 orbits, with the pacing count covering it.
- **Geostationary starts with twice the money**, and the tuning pass also has the autopilot win Standard geostationary on at least one of the three seeds.
- **Crew become records**: [ADR 0009](adr/0009-crew-carry-a-record-each.md).
- **Specs and tickets**: one spec for chapter 6 (with Fatigue, the Control centre and Partner unlocks), one for scrubbed launches, one for geostationary and the tuning pass. Tickets, under one parent issue: scrubbed launches; crew records; Fatigue; Greenhouse; Harvester; Workshop; Control centre; Partner unlocks; chapter 6 opening, run, Campaign complete and Free play, proven winnable; Easy and Hard tuning; geostationary.

Built (#234): **Scrubbed launches**, as rule R18. A launch reaching its window rolls once, from the seed and its own number: 10% on Standard, 20% on Hard (none on Easy, which came with #244). A scrubbed launch flies at the next window with everything aboard and is marked "scrubbed once" in Launches; the planner says launches can slip whenever they can. In the three-seed playthrough only seed 2 changed: chapter 5 done by orbit 213 (was 208), 48 orbits after chapter 4, with $105.2M.

Built (#235): **crew records** ([ADR 0009](adr/0009-crew-carry-a-record-each.md)), the prefactor for **Fatigue**. Each crew member in the campaign has a record (an id, a role once roles run, when they came aboard, their module) that follows the modules' counts; the longest aboard move or leave first. A rotation can name who goes home (`choose-going-home`); the picker for it comes with Fatigue. No change in play: the three-seed playthrough is unchanged.

Built (#236): **chapter 6 opens, with Fatigue**, as rule R19. Chapter 6, "Self-sufficient", follows chapter 5 with its briefing and a two-step guide; its milestones come with the self-sufficient run (#242), so until then it can't finish. From its opening each crew member counts orbits aboard (from the opening, or from when they came aboard if later); at 40 on Standard (30 on Hard) they're fatigued, and a job a fatigued crew member works on takes 1.5 times as long. The most rested crew in a module take its jobs first. The inspector lists who is aboard each module, for how long, and who is fatigued; the jobs list says "working: crew fatigued, slower"; the news explains Fatigue the first time anyone is fatigued (that's its hint: hint pop-ups are for refused actions). Crew rotation is back in the planner from chapter 6, and the rotation pop-up lists the old crew, most fatigued first, to pick who goes home; anyone not picked goes longest aboard first. The three-seed playthrough is unchanged (it stops at chapter 5's end).

Built (#237): the **Greenhouse**, as rule R20, a chapter 6 unlock ($40M, 5 orbits). A 2×2 pressurised module with no crew room (M3's one exception) whose single slot holds its built-in **Grow lights** (E12: never ordered, fitted or taken out; they wear, fail, burn and are serviced like any piece). The lights draw 3.5 kW at priority 2, the heaviest draw aboard, so a Greenhouse needs more solar, batteries for the eclipse, and radiators: on the starting station it overheats or sheds in eclipse. While they run and its water network has water, the crop grows, drinks 2 kg a day, gives 0.4 kg of oxygen a day and takes in 0.5 kg of CO2; the first crop takes 4 orbits, then 0.23 kg of food (2 crew's) lands in the hold every orbit. A full orbit without power or water kills it, with news. The inspector shows the crop's progress, its food and why it has stopped. Chapter 6's first milestone is the first harvest; the last chapter's milestones now stay met rather than finishing it, until Campaign complete (#243).

Built (#238): the **Harvester**, as rule R21, a chapter 6 unlock with no module ($35M, 4 orbits). From when it's developed, every 6 orbits it arrives as an uncrewed craft waiting for the player to dock it at a free **Docking port**, like a cargo ship; docked, its 60 kg of water and 40 kg of **Ore** go to the hold at once and it leaves shortly after. Left waiting an orbit, it leaves without delivering, with news. Launches shows its next visit and deliveries so far, and warns when no port is free; the Money window shows Ore in the hold. Chapter 6's second milestone is the first delivery. Every chapter's guided steps now have a check for being done (chapter 6's were missing), tested.

Built (#239): the **Workshop**, as rule R22, a chapter 6 unlock ($45M, 5 orbits). A 2×2 pressurised module with one crew place whose single slot holds its built-in **Fabricator** (2 kW, E12). While the fabricator runs and someone is in it, it turns **Ore** from the hold into **Spare parts**, kg for kg, 5 kg an orbit; the inspector shows what it's making, the ore left (and how many orbits of work that is) and why it has stopped. "Make an extinguisher" in its inspector queues a half-orbit job that takes 10 kg of Spare parts now (back if cancelled) and puts an **Extinguisher** in the hold. Chapter 6's third milestone is the first spare part made, with a guide step "Build a Workshop" (done once one is joined with someone in it).

Built (#240): the **Control centre**, as rule R23, a chapter 6 unlock ($30M, 4 orbits). A 1×2 unpressurised module with no crew and no slots that draws 0.4 kW. Any module on the data network of a working Control centre (hooked up, online) that holds equipment with an output (making air, recycling water, growing food, making spare parts) gets a Control row in its inspector: Normal, Boost or Economy, saved with the module. Boost scales that equipment's output, power draw and wear by 1.25; Economy by 0.75, 0.6 and 0.5. Racks, antennas, power and cooling are never changed. Off the network, or with the Control centre offline or gone, a module runs at Normal and the inspector says why. No milestone or guide step: it's a tool, not a goal.

Built (#241): **Partner unlocks**, as rule R24. Each Bloc names the chapter 6 unlock it halves while Favoured (the Aster Accord the Greenhouse, the Talon Compact the Workshop) and its exclusive: the Closed-loop recycler (98% recovery, $25M, 4 orbits) and Hardened life support (an oxygen generator that wears half as fast, $25M, 4 orbits). The half comes off before money won from contracts; Favoured after paying gives nothing back. Exclusives show in Research from chapter 6 as locked, "needs the Aster Accord at Favoured", and once developed stay developed if Favoured is lost. Their pieces are ordered like any other once developed.

Built (#242): **the self-sufficient run**, as rule R25, chapter 6's last milestone: 30 orbits in a row with no supplies from Earth. It starts counting once a Greenhouse has harvested, the Harvester has delivered and a Workshop is joined (until then its milestone reads "Starts with a first harvest and a Workshop", and so on), and shows "N of 30 orbits without supplies from Earth". A launch carrying any food, water, spare parts or extinguishers sets it back to zero as it lifts off, with news; crew, modules and equipment alone don't. The launch planner warns before booking one ("the self-sufficient run goes back to zero (12 of 30 orbits so far)"), and from chapter 6 the board offers no supplies as a reward in kind. **Tuning:** the chapter couldn't be paid for. Chapter 5 ends with $95M to $143M (late pressure keeps it under three module carriers), but chapter 6 needs about $600M: three unlocks, two module carriers with a Greenhouse and a Workshop, and a truss of radiators and solar panels (the grow lights and fabricator draw 5.5 kW, and their heat takes the end of the chain offline without it). With no Breakthrough left to hold it, public interest fades and funding with it. So chapter 6 opens with a one-off **Grant** of $450M from Earth, said in its briefing and shown in the ledger. The three-seed playthrough now plays chapter 6 to its last milestone: it develops all three unlocks, docks the Greenhouse at the end of the chain and the Workshop beyond it, a cooling truss beside them, staffs the Workshop, hosts no guests (a port stays free for the Harvester), books no supplies once the run can start, and orders a crew rotation when Fatigue comes. Seed 1: 44 orbits; seed 2: 45; seed 3: 44, at the low end of the 45 to 60 aimed for, with the pacing count's longest gap 2 orbits.

Built (#243): **Campaign complete and Free play**. Finishing chapter 6 gives its public interest reward and news ("The campaign is complete"), then records the run on the campaign, saved with it: orbits, difficulty, seed, money at the end, peak public interest (kept as the campaign goes), contracts completed, the blocs whose Breakthroughs were delivered and those Favoured at the end. The **Campaign complete** screen shows the record and the personal best on that difficulty (fewest orbits, kept in the browser beside the sandbox bests). Carry on in Free play closes it for good: the same station, with the board, wear, damage and Fatigue still running and no milestones, and Mission says so. Hard's single save is still to be built (the design's ironman save), so there's nothing extra to keep. The line about geostationary orbit comes with it (#245). The three-seed playthrough plays to Campaign complete, carries on and plays 10 orbits of Free play.

Built (#244): **Easy, Standard and Hard in the campaign**, rule R26. New campaign has a difficulty choice (Standard by default), kept by the campaign, saved with it and shown in the mode label; the sandbox still offers Standard and Hard. Every number a difficulty changes is in `DIFFICULTIES`, as a multiplier against Standard, which is all ones and today's values, so Standard's three-seed playthrough is unchanged line for line. As tuned:

| Lever | Easy | Standard | Hard |
|---|---|---|---|
| Funding | ×1.25 | ×1 | ×0.9 |
| Launch vehicle price | ×0.8 | ×1 | ×1.15 |
| Launch windows | every 2 orbits | every 2 orbits | every 3 orbits |
| Paced debris strikes | none | 1 every 4 to 6 orbits | 15% more often |
| Strikes per crossing pass | none | 4 to 6 | 4 to 7 |
| Failures from wear (and the fires they start) | none | ×1 | ×1.25 |
| Battery bursts | none | ×1 | ×1.25 |
| World events | none | yes | yes |
| Public interest fade | ×0.7 | ×1 | ×1 |
| Warning grace before Offline | 450 ticks | 300 ticks | 260 ticks |
| Offline cuts networks | no | no | yes |
| Scrubbed launches (R18) | none | 10% | 20% |
| Fatigue (R19) | 60 orbits | 40 | 30 |

Easy keeps the chapters' teaching events, the first leak and the first fire, so every milestone can still be met, and wear still builds so Service has something to do; worn pieces just never fail. Its launch windows can't come oftener than a launch's transit (2 orbits), so Easy's launches are cheaper rather than more frequent. A slower interest fade was added for Easy in tuning: on seed 3 the autopilot delivered its Breakthrough and peaked at 91 but couldn't hold 80 for 5 orbits in a row.

**The tuning pass.** The autopilot takes a difficulty and plays Easy and Hard on the three seeds as six more slow tests. First runs, with Hard at 0.85 funding, 1.25 launch prices, 200 ticks of grace and 5 to 7 strikes a pass, abandoned every Hard seed, in chapters 3 and 4, for water or air pressure: on Hard a module that goes offline cuts its networks, and the autopilot's habit of sealing a leaking module off behind its hatches let it bleed to red alone. Hard's numbers were eased to those above, and the autopilot learned two things a Hard player would: patch a small leak with the hatches open, the whole station's air buying the time; and, in chapter 6, order the Workshop and its cooling truss in the same window, docking the truss beyond the Workshop. Docked at the end of the chain past life support, the Greenhouse and Workshop make 6.3 kW that can't flow back up through life support's 6 kW connections, so life support overheated and, offline on Hard, could never cool. Standard's autopilot is untouched.

Results (orbit each chapter was done by, money then and public interest), as of 2026-12-24:

| | Chapters 1–2 | 3 | 4 | 5 | 6: Campaign complete |
|---|---|---|---|---|---|
| Easy, seed 1 | 75, $270.6M, 87 | 124, $582.5M | 166, $710.4M | 211, $1333.0M | **254**, $1069.1M |
| Easy, seed 2 | 44, $69.1M, 79 | 93, $337.9M | 134, $532.5M | 177, $1153.8M | **220**, $851.1M |
| Easy, seed 3 | 69, $71.8M, 79 | 118, $198.9M | 161, $247.9M | 304, $1195.0M | **348**, $878.4M |
| Standard, seeds 1, 2, 3 | see above | | | | **246** ($53.0M), **268** ($243.6M), **268** ($150.0M) |
| Hard, seed 1 | 78, $125.0M, 76 | 127, $343.7M | 169, $332.2M | 211, $707.4M | **254**, $17.3M |
| Hard, seed 2 | 101, $75.7M, 72 | 150, $55.0M | 191, $33.3M | abandoned at orbit 251 for air pressure, before a Breakthrough | |
| Hard, seed 3 | 100, $58.5M, 79 | 149, $170.3M | 192, $247.2M | 237, $700.0M | **281**, $38.1M |

Easy is won on all three seeds, from 48 orbits sooner than Standard to 80 later (the autopilot's pace is set by milestones, not money; on seed 3 its Long run missed its quality bar twice, and the programme starts again each time), with $850M to $1,070M to spare at the end (Standard: $53M to $244M); Hard on two of three, 8 to 13 orbits later than Standard, with chapters 1 and 2 done by orbit 78 to 101 against Standard's 70 to 80. Paces stay within the 5-orbit gap on Easy and on Hard's won seeds (Hard seed 2's chapter 2 had a gap of 8). Hard's single overwritten save (ironman) came after, in #248.

Built (#245): **Geostationary orbit**, rule R27. New campaign offers it once a campaign has been completed (until then the choice is shown locked and says why); the campaign keeps its orbit, saves it and shows it in the mode label, and Campaign complete keeps a separate personal best for it. Every number an orbit changes is in `ORBITS`, as a multiplier against low Earth orbit, which is all ones and today's values. As tuned: launches cost twice as much (the design said 3 times; at 3 the autopilot's lab, $410M with its carrier, took chapter 2 to 200 to 280 orbits, so launches were softened to 2), windows come every 8 orbits, twice the starting money, no Eclipse ("Always in sunlight"), radiators reject four fifths as much (the design said two thirds; see below), Fatigue comes 1.5 times as fast, half the paced debris and crossing strikes, a Host contract's guests wait for the longer window, and **Relay contracts** (a Telecom sponsor's commercial service, chapter 1 on) pay for a run of orbits with antenna downlink kept spare. The chapter 1 briefing adds a paragraph on the orbit.

**Tuning.** The autopilot plays Standard geostationary on the three seeds as three more slow tests. It brings two more radiators in chapter 1 and no batteries, restocks water as well as food, skips visitors, fits a radiator first whenever a loop runs near capacity (buying a truss of them when there's no hardpoint free), and when chapter 3's shielding needs a front hardpoint gives up batteries, then radiators, before solar panels or the antenna. With radiators at two thirds, shielding took 4 of the station's 10 hardpoints and left no room for two solar panels, an antenna and enough radiators; a $265M truss is out of reach on chapter 4's money, so every seed stalled in chapter 4 as experiments lost power. At four fifths, two seeds win:

| Geostationary, Standard | Chapters 1–2 | 3 | 4 | 5 | 6: Campaign complete |
|---|---|---|---|---|---|
| Seed 1 | 107, $82.0M, 81 | 159, $142.8M | 200, $157.7M, 34 | 265, $570.9M | abandoned at orbit 377 for CO2 |
| Seed 2 | 115, $47.9M, 73 | 235, $127.4M | 276, $250.2M | 323, $600.5M | **378**, $143.2M |
| Seed 3 | 147, $68.0M, 72 | 220, $115.2M | 263, $312.7M | 297, $722.9M | **354**, $1.4M |

Geostationary takes 86 to 110 orbits longer than low Earth orbit on Standard, most of it in chapters 2 and 3, waiting for 8-orbit windows and saving for dearer launches.

Built (#248): **Hard's single save**, as part of rule R26 (`singleSave` in `DIFFICULTIES`, Hard only). A Hard campaign's one autosave is overwritten as it plays: it keeps no save from each chapter's start and no backups of recent orbits, and starting one clears an earlier campaign's. Abandoned, it says the campaign is over and offers nothing to go back to; a reload shows the abandoned station. Export is off until Campaign complete, its button saying why, so no copy can be kept to go back to either; Import made another game of a file only from #355; until then it loaded over this one, once the player confirmed. New campaign's Hard choice says so, the mode label adds "one save", and Free play keeps the same save. Easy, Standard and the sandbox keep their chapter saves, backups and Export.

## Free play's late game (design session, 2026-12-18)

Free play after Campaign complete kept the board, wear, damage and Fatigue running, with nothing to aim for. Planetbase's reviews name a repetitive late game as a top complaint (see Inspirations). Decided, in the [Free play late game spec](specs/free-play-late-game.md):

- **Ambitions lead, with eras underneath.** Free play is still reached only through Campaign complete, on the station the player built. There's no endurance score: Free play ends only as the campaign does, with abandonment.
- **Ambitions:** eight, all shown in Mission and met in any order, with no deadline. Each is recorded with the orbit it was met, and pays a public interest boost and news, but no money, since money piles up in Free play. They're the same on every difficulty and orbit:
  1. **Full house:** 12 crew aboard at once.
  2. **Research campus:** lab racks working in 3 labs at once.
  3. **Cut the cord:** 100 orbits in a row with no supplies from Earth.
  4. **Even hand:** both blocs at trusted or better at once, held for 20 orbits (10 until the playthrough showed it met almost at once). Both at favoured would be close to impossible with rivalry.
  5. **Well rested:** 50 orbits with no crew fatigued.
  6. **Firehose:** 200 GB sent to Earth within 10 orbits (about a dish fed by four full labs; 500 GB was beyond any station, a dish alone sending about 300 GB in 10 orbits).
  7. **Grand hotel:** 8 visitors hosted at once.
  8. **Weathered it:** a whole debris season with no module going offline.
- **Eras:** each lasts 50 orbits, announced 10 orbits ahead in news and Mission, as the crossing is. They're drawn in a seeded order from a deck of six, with quiet gaps of 0 to 20 orbits between them. They rotate and never stack: variety, not decline.

  | Era | What changes |
  |---|---|
  | Launch boom | launches cost 0.7× |
  | Launch slump | launches cost 1.4× |
  | Bloc ascendant | one bloc's contracts pay 1.5× |
  | Debris season | paced strikes come twice as often |
  | Science rush | experiments pay 2×, other contracts 0.8× |
  | Supply strike | no cargo launches for 8 orbits mid-era |

  Easy leaves out the debris season and the supply strike. Geostationary orbit uses the same deck, with its own multipliers on top.
- **Capstone projects,** through Research from Free play's first orbit. Each turns an existing system into a new layout puzzle:
  - **Centrifuge** ($250M, 12 orbits; the Talon Compact halves it while Favoured). It has two parts:
    - **Spin hub:** a 1×2 zero-g module that doesn't rotate. It joins the station along the spin axis and carries crew, power, heat, air and water through to the ring. It holds the spin motor, drawing 3 kW, and has no beds, slots or hardpoints.
    - **Ring:** in the top-down view it's drawn edge-on, as a 1×7 bar across the hub's far end. It has 8 beds in partial gravity, and no slots or external equipment, because it rotates.
    - **Envelope:** nothing may be placed within a cell of the ring, or beyond it along the axis. That's a 3×9 space kept clear at an end of the station.
    - **Delivery:** two module carrier launches. The ring docks only to a hub and spins up over 4 orbits after joining, offline but not red meanwhile.
    - **Effect:** crew sleeping in the ring gain Fatigue at half the rate, and fatigued crew there recover over 10 orbits instead of having to go home.
    - **Disturbance:** "spin" disturbs any lab joined to the hub, or one module further away.

    Real partial-gravity rings are about 12 to 15 m across (Nautilus-X), 5 to 7 cells. A real 3D ring can come with decks or 3D.
  - **Deep-space dish** (the Aster Accord halves it): external, taking two hardpoints on a flank face only, never the front. It adds 20 GB/h of downlink, against an antenna's 2 to 3. It draws 3 kW, and its heat needs a radiator on the same module. It's at risk outside like anything else.
  - **Spaceport** (neither bloc discounts it): a module with 4 docking ports and no beds or slots. Visitors docked there need beds on the modules joined to it. It brings **Tourism contracts**: Host contracts for 4 to 8 visitors that pay well, but cost public interest if visitors are caught in an evacuation.
  - The **Orbital fuel depot** stays deferred: reboost and fuel would be a new system, not a capstone.
- **Exercise kit** ($20M, 3 orbits of Research, Free play only, so chapter 6 stays as tuned):
  - **Size:** 1 internal slot, drawing 0.6 kW, its heat going to its module.
  - **Effect:** each kit serves 3 crew. With enough kits for everyone aboard, Fatigue comes at 0.75×. It stacks with the ring, to about 0.4×.
  - **Disturbance:** "exercise" disturbs the lab it's fitted in, or labs joined to its module. ISS exercise machines (T2, CEVIS, ARED) are known for shaking the station, and need vibration isolation for microgravity science.
  - **Wear:** it wears like other equipment.
  - **A "gym"** is just a module holding kits.
- **Record:** the Campaign complete record and the save gain the Ambitions met, with their orbits, and the orbits spent in Free play. There's no separate best: Ambitions aren't a race.
- **Stations already in Free play** join the late game when they load. Ambitions count from that moment, none are met in hindsight, and the first era is announced 10 orbits ahead.
- **Proof:** on each of the three seeds, the autopilot meets at least one Ambition and lives through one era change.

Built (#252 to #257), and decided while building:

- **Ambitions** (#252, rule R28) are listed in Mission with their progress, and the record keeps those met with their orbits.
- **Eras** (#253, rule R29) are shown in Mission with the orbits left, and announced 10 orbits ahead. A supply strike stops cargo launches mid-era, and the planner says why. Easy leaves out the debris season and the supply strike.
- **The Exercise kit** (#254, rule R30) is in Research from Free play's first orbit. A kit counts as in use while it serves crew, and its shaking disturbs a lab in or joined to its module.
- **The Centrifuge** (#255, rule R31): spin-up is a wait, not offline, and the ring's beds and rest work only while its hub is online. The Talon Compact halves it while Favoured.
- **The Deep-space dish** (#256, rule R32) goes on a flank face only. In the sandbox, or before an attitude is set, any face will do. A manoeuvre that turns it to the front or rear stops it, as does having no radiator on its module. The Aster Accord halves it. **Firehose** asks for 200 GB within 10 orbits, not 500: a dish alone sends about 300 GB in 10 orbits, and the station's other downlink can't make up the rest.
- **The Spaceport** (#257, rule R33) has two module ports in line (#351), north and south, with its four docking ports on its flanks. With one module port, only the one module it joined could hold its visitors' beds, and no module has 8. It sits in line: station, Spaceport, then a module of its own for its visitors. Tourists arrive in one spacecraft, up to 8 aboard.

Built (#258): **Free play proven.** The playthrough carries on past Campaign complete until one era has ended and another begun and an Ambition is met, at most 140 orbits. The Free play autopilot keeps chapter 6's player and develops the Exercise kit. It buys spare parts from Earth only below 60 (a large patch's worth), and services nothing below that, keeping them for leaks. Without that, the self-sufficient station ran its parts down on services, a leak went unpatched, and it was abandoned about 70 orbits in. Easy, Hard and geostationary won seeds carry on through one era change too. Results as of 2026-12-24, with Even hand held for 20 orbits:

| Run | Campaign complete | Free play to | Ambitions met (orbit) | Next era began |
|---|---|---|---|---|
| Standard, seed 1 | 245 | 323 | Even hand (283) | 322 |
| Standard, seed 2 | 267 | 345 | Even hand (312) | 344 |
| Standard, seed 3 | 267 | 345 | Even hand (344) | 335 |
| Easy, seed 1 | 254 | 331 | Well rested (328) | 330 |
| Easy, seed 2 | 220 | 297 | Even hand (239), Well rested (294) | 296 |
| Easy, seed 3 | 348 | 416 | Even hand (367) | 415 |
| Hard, seed 1 | 254 | 331 | Even hand (318) | 330 |
| Hard, seed 3 | 281 | 349 | Even hand (307) | 348 |
| Geostationary, seed 2 | 378 | 455 | Even hand (397) | 454 |
| Geostationary, seed 3 | 354 | 422 | none | 421 |

What the runs show, for tuning:

- **Even hand came first on every run at first, so it's now held for 20 orbits, not 10.** Both blocs already trust the station by chapter 6's end. Held for 10 it was met 9 to 68 orbits into Free play; held for 20 it's met 19 to 77 orbits in, Easy seed 1 meets Well rested first, and geostationary seed 3 meets none before the next era. The table is from the 20-orbit runs.
- **Cut the cord takes a quiet station.** Buying spare parts restarts the run, so the autopilot gets 2 to 70 orbits of it, never 100.
- **The Exercise kit has no home on the chapter 6 station.** Its only free slots are in or joined to the lab, where a kit's shaking would disturb experiments, so in low Earth orbit the autopilot develops it but fits none. A player would build a module for it; the autopilot doesn't. Well rested was met only on Easy, where fatigue comes later.
- **Hard, seed 1 now lasts in Free play.** Until 2026-12-24 a debris season's leaks outran its spare parts and money, and it was abandoned for air pressure about 75 orbits in. Nothing was tuned for it: Hard is still meant to be able to end like that.
- **No capstone was built by the autopilot.** Their prices ($120M to $250M) sit above what the chapter 6 station keeps once it's paying its way, so they're a player's long plan, as intended.

## Achievements (agreed 2027-01-02)

There are 26 **Achievements** for Steam (#418), listed in `src/sim/achievements.ts`: one for each chapter, challenge and Ambition, and five harder feats (a campaign on Hard, one in geostationary orbit, both blocs' Breakthroughs in one campaign, Night shift in 15 parts or fewer, and a Centrifuge spun up).

- **Left out:** totals, which ask for repetition; speed records, which reward rushing a game about layout; losing the station, which on Hard costs the campaign; and trying out a feature.
- **Each is read from what a save or a personal best already keeps**, so an older saved game earns what it had already done when it's opened. A new one should be too.
- **Earned the same without Steam or the internet:** the game keeps its own list beside the saved games, and tells Steam of all of it at each start.
- **Any difficulty counts** unless the description says otherwise. Easy has no debris seasons, so Weathered it can't be earned there.
- **The `id` is Steam's name for it**, so it never changes once released. Each has to be entered in Steamworks under that name, with its name, description and icon.
- **To prove in full games before release:** both blocs' Breakthroughs in one campaign, and every Ambition but Even hand and Well rested, which the autopilot has met.

## Deferred

Revisit after the prototype has been played:

- Decks or 3D.
- Full campaign detail: contract list, tech tree, manufacturing and mining, events.
- Crew as individuals to direct, with needs or travel time that matter. Seeing them move was decided on 2026-12-27.
- Hand-routed conduits, if shared networks feel too abstract.
- A real name.
- Long-stay health effects beyond **Fatigue**.
- Dawn-dusk sun-synchronous orbit, lunar orbit and Lagrange points.
