# Station

A browser game about designing and running a space station, where the layout of connected components is the core puzzle.

## Language

### Building

**Station**:
Everything the player has built: a set of **Modules** joined at **Ports**, with their **Equipment**.
_Avoid_: Base, colony, ship

**Module**:
A fixed-size rectangular hull piece placed on the grid, such as a habitat, lab or **Truss** segment.
_Avoid_: Room, building, block, part

**Port**:
A fixed point on a **Module**'s edge where it can join another **Module**'s **Port**. Unless it's a **Docking port**, it's a module port: new **Modules** join only there.
_Avoid_: Docking point, socket, connector

**Docking port**:
A **Port** kept for spacecraft, such as **Escape vehicles**: they **Dock** only there, and no **Module** may join at one or stand in its **Approach**. Drawn as a ring.
_Avoid_: Docking point, berth

**Approach**:
The clear way in that every **Docking port** needs: the cells straight out from it, as many as the longest spacecraft is long. Nothing is built or hung there, even while a ship is docked.
_Avoid_: Docking corridor, keep-out zone, clearance

**Docking hub**:
The campaign's first **Module**: a node with **Docking ports** east and west and module **Ports** north and south. It can't be ordered or removed; the ordinary core node can be ordered, as a junction.
_Avoid_: Docking node (that's the unlock with extra docking ports), starting node

**Docking node**:
A small **Module**, developed as an **Unlock** in chapter 2, with two **Docking ports** and two module **Ports**. It joins the **Station** at a module port and gives visiting spacecraft more places to **Dock**.
_Avoid_: Docking adapter, docking hub (that's the campaign's first module)

**Connection**:
Two aligned **Ports** joined together. Each has a capacity limit per **Network**. It is a **Hatch** or a **Truss joint**.
_Avoid_: Link, joint, edge

**Hatch**:
A **Connection** between two **Pressurised** **Modules**: crew and air pass through it, as well as power, heat and data. Drawn as two thin lines across the gap. Closing it cuts the **Connection** out of the air **Network**, sealing off a **Leak** or a **Fire**.
_Avoid_: Door, bulkhead, airlock (that's a module crew go outside from)

**Part readout**:
A small card that names whatever is under the pointer (a **Module**, a **Port** or a piece of **Equipment**) and its key figures in words, leading with the overlay showing.
_Avoid_: Tooltip (fine in code), hover card

**Look**:
How the **Station** is drawn, chosen in Settings: **Illustrated** (real hardware, with Earth below) or **Schematic** (the blueprint: flat shapes, one colour per **Network**). An overlay always shows the schematic.
_Avoid_: Skin, theme, graphics mode

**Module badge**:
The small picture on a **Module**'s hull that says what kind it is, such as a moon for a Habitat, so that nobody has to learn codes. Not to be confused with the **Mission patch**, which is the player's own emblem.
_Avoid_: Logo, module icon

**Camera mode**:
A paused view of the player's own **Station** in 3D, for taking pictures. The camera, Earth, the sun and the stars can all be changed, and none of it affects the game.
_Avoid_: Photo mode, 3D mode

**Title screen**:
What the game opens on: the logo and the main choices, over the player's latest **Station**. No time passes there.
_Avoid_: Main menu, home screen, start screen

**Pause screen**:
The menu over a stopped game, opened with Esc. Not to be confused with pausing time, which leaves the **Station** open to build on.
_Avoid_: Game menu, station menu, options

**Truss joint**:
A **Connection** involving an unpressurised **Module** (**Truss**): it carries power, heat and data, but no crew or air. Drawn as one solid bar.
_Avoid_: Strut, mount

**Bottleneck**:
A **Connection** that limits what reaches the **Modules** beyond it: with a bigger connection, more would get through.
_Avoid_: Choke point, jam

**Pressurised**:
A **Module** that holds air and crew. Only pressurised modules join the air **Network**.
_Avoid_: Sealed, habitable

**Truss**:
An unpressurised **Module** that carries power, heat and data and has many **Hardpoints**.
_Avoid_: Frame, scaffold, girder

**Equipment**:
A component fitted into a **Slot** or onto a **Hardpoint**, such as a battery, radiator or lab rack.
_Avoid_: Item, device, part, component

**Slot**:
An internal place inside a **Module** that holds one piece of internal **Equipment**.
_Avoid_: Bay, socket

**Hardpoint**:
An external place on a **Module**'s face that holds one piece of external **Equipment**, such as a solar panel. It is **Blocked** when another **Module** is attached on that face.
_Avoid_: Mount, external slot

**Blocked**:
The state of a **Hardpoint** covered by an attached **Module**, making it unusable.

### Simulation

**Resource**:
Something that is produced, stored and consumed: power, heat, air, water and data in the prototype, with food added in the **Campaign**.
_Avoid_: Material, commodity

**Supplies**:
The consumables crew live on that must be **Launched** from Earth until the station can make them: water, food, **Spare parts** and **Extinguishers**.
_Avoid_: Provisions, consumables (in player-facing text)

**Network**:
The set of **Modules** sharing one **Resource** through their **Connections**. A **Station** has one network per resource per connected group.
_Avoid_: Grid, loop, circuit (except in player-facing text where "power grid" reads naturally)

**Tick**:
One fixed, deterministic step of the simulation. Speed controls change how many ticks run per second.
_Avoid_: Frame, turn, update

**Orbit**:
One full trip around Earth, split into **Day** and **Eclipse**. Also the unit challenges are measured in.

**Eclipse**:
The part of an **Orbit** spent in Earth's shadow, when solar panels make no power.
_Avoid_: Night (fine in UI text), dark side

**Geostationary orbit**:
The high orbit a campaign can start in once one campaign has been completed, as against low Earth orbit. No **Eclipse**, dearer and rarer launches, weaker radiators, faster **Fatigue**, less **Debris**, and **Relay contracts**.
_Avoid_: GEO (fine in code), high orbit

**Downlink**:
Sending stored data to Earth through an antenna.

**Shed**:
Switched off to save power. In a shortage, **Equipment** is shed by priority tier, lowest first, and restarts once there is enough power again.
_Avoid_: Brownout, load-dump

**Headcount**:
The number of crew assigned to a **Module**. Crew are abstract in the prototype.
_Avoid_: Population, staff

### Failure

**Warning**:
A **Module** crossing a threshold (temperature, air, power), shown as yellow then red.
_Avoid_: Alert (the alerts list shows warnings)

**Offline**:
A **Module** that has failed past red: it stops working and its crew move to an attached **Pressurised** module until conditions recover. A module burnt out by a **Fire** stays offline until repaired.
_Avoid_: Broken, destroyed, dead

**Difficulty**:
A setting with three levels, Easy, Standard and Hard, chosen when a **Campaign** starts and kept for it; the sandbox offers Standard and Hard. In the Campaign it scales **Money**, launch prices and **Launch windows**, failures from **Wear**, **Debris strikes**, battery bursts, world events, how fast **Public interest** fades, and warning grace. A Hard **Campaign** keeps one save, overwritten as it plays: no going back. On Hard an **Offline** module also cuts every **Network** it sits on.
_Avoid_: Mode (the **Sandbox** and **Campaign** are modes)

**Abandoned**:
The whole **Station** evacuated, which is the only game over. In the **Campaign** the crew leave in the **Escape vehicles**.

### Game structure

**Sandbox**:
A free-building mode with no economy pressure. The prototype is a sandbox.

**Campaign**:
The long mode that grows one **Station** in a chosen starting **Orbit** type, through **Chapters** ending in self-sufficiency. It shares the **Sandbox**'s simulation and adds money, **Launches**, **Contracts** and **Installing**.

**Demo**:
The free version: the **Campaign**'s first two **Chapters**. Its **Saved games** carry on in the full game.
_Avoid_: Trial, lite version

**Mission patch**:
The emblem the player's game flies under: a shape, a symbol and two or three colours, with the mission's name. Chosen when a game starts, from a ready-made one, and changed from the **Pause screen**. It's for looks only, and changes no rule. Not to be confused with patching a **Leak**, which is crew work.
_Avoid_: Logo, badge, "patch" alone

**Saved game**:
One **Station** kept from visit to visit, with its **Mission patch**, its latest state and its **Earlier points**. It saves itself as it's played. A player can have several.
_Avoid_: Slot (that's for equipment), profile, save file (for the game itself)

**Earlier point**:
A moment a **Campaign**'s **Saved game** can go back to: the start of a **Chapter**, or one of the last few **Orbits**. Hard keeps none.
_Avoid_: Backup, checkpoint, restore point

**Chapter**:
A stage of the **Campaign**, completed by reaching its **Milestones**, such as "first crew" or "a working science station". The last is a self-sufficient station; after it comes **Campaign complete** and **Free play**.
_Avoid_: Level, act, era

**Milestone**:
A target that completes part of a **Chapter**, such as "keep 4 crew aboard" or "send 100 GB to Earth".
_Avoid_: Goal (that's a **Challenge**'s), objective

**Money**:
The **Campaign**'s one currency, spent on parts, **Supplies** and **Launches** and earned from **Contracts**.
_Avoid_: Credits, cash, budget (for the balance)

**Challenge**:
A goal set in the **Sandbox**, such as "keep 6 crew alive and 2 labs running through 10 orbits".
_Avoid_: Mission, objective, quest

**Hold**:
A condition a **Challenge** or **Contract** needs to stay true for its whole length, such as "4 crew aboard". Some ask about how the station is built: equipment fitted on hardpoints and working, a module online, docking ports free, or one module kept cool while the rest may run warmer. A short lapse is forgiven.
_Avoid_: Requirement, constraint

**Goal**:
Something a **Challenge** needs reached before its time runs out, such as "send 30 GB to Earth".
_Avoid_: Objective, target

**Contract**:
A request from a sponsor in the **Campaign**, offered on the contract board, that asks for specific capabilities or results within a number of **Orbits**. A **Commercial contract** pays **Money**; a **Research contract** earns **Public interest**. Missing or abandoning one costs a penalty. Either can grant tech unlocks.
_Avoid_: Mission, order, job

**Offer**:
A **Contract** on the **Contract board** that hasn't been accepted yet. It shows its **Needs**, and is either accepted or **Withdrawn**.
_Avoid_: Listing, proposal

**Contract board**:
The **Offers** a **Station** can choose from. One new offer arrives each **Orbit**; on a full board, the oldest is **Withdrawn**.
_Avoid_: Job board, market

**Withdrawn**:
What an **Offer** is when its sponsor takes it back before it's accepted.
_Avoid_: Dropped, expired, removed

**Contract limit**:
The most **Contracts** that can run at once: two, plus one for every two crew aboard, plus two with **Mission control**. An offer can't be accepted while that many are running.
_Avoid_: Cap, slots

**Needs**:
What an offer on the contract board asks of the **Station** to be met, such as "a lab" or "2 crew", each shown as met or not as the station is now.
_Avoid_: Requirements, prerequisites

**Contract template**:
One kind of real station work, as data: the sponsor who would ask, what it can demand as ranges, its length, titles, a few shapes of brief, and how its reward grows with difficulty. **Contracts** after the first board are generated from templates, sized to the station.
_Avoid_: Contract type, mission template

**Story contract**:
A hand-written **Contract**, with its own sponsor and words, offered alongside generated ones: about one offer in four. Some come only from a certain chapter. The starter that opens the first board is one.
_Avoid_: Special contract, scripted mission

**Reward choice**:
A choice some **Contracts** offer when they're accepted: their **Money**, **Public interest** instead, money off developing an unlock, a reward in kind (supplies, money off a launch, or a crew member), or keeping a **Visiting payload** as a **Prototype**. It is paid as chosen when the contract is met; a kept payload needs a stay with no **Hold** ever broken.
_Avoid_: Bonus, reward option

**Prototype**:
**Equipment** kept from a **Visiting payload**: a part that can't be bought yet, or a better one than can. Hard to earn, and never the easy choice early on.
_Avoid_: Loot, prize, sample

**Expandable module**:
A small inflatable storage module, kept from a story **Host contract** that tested it. It can't be ordered; the robotic arm berths it at a module port.
_Avoid_: BEAM (in the game's words), inflatable

**Complication**:
A change to a **Contract** partway through, offered as a choice: run it longer, meet a tighter demand, or send more data in a hurry, each for more pay. The old terms hold until the player takes the new ones or carries on. A contract has at most one.
_Avoid_: Twist, event, mid-contract change

**Sponsor**:
The fictional agency, company or university a **Contract** is for. A campaign has its own small cast, drawn once from its seed, so the same names keep coming back.
_Avoid_: Client, customer

**Sponsor tier**:
How big a **Sponsor** is: **Local** (small firms and universities), **National** (agencies and big companies) or **Flagship** (prestige programmes). The bigger tiers only offer once **Public interest** is high enough, and pay the most.
_Avoid_: Sponsor level, rank (that's **Standing**)

**Standing**:
How a **Sponsor** regards the station: new, trusted or favoured. Meeting one of their **Contracts** raises it a level; failing or abandoning one lowers it. A trusted or favoured sponsor offers bigger contracts, better paid. Later, a **Partner**'s standing also decides what else it offers, and some contracts raise one partner's standing and lower a rival's.
_Avoid_: Reputation, relationship, relations, loyalty

**Decision**:
A choice the game waits on the player for: where a spacecraft docks, whether an old escape vehicle goes home, or whether to take a **Complication**'s new terms. Pauses the game until answered or put off, if the setting says so.
_Avoid_: Prompt, pop-up, choice

**Outcome notice**:
A card that says how a **Contract** ended: what it paid, or what it cost and why it failed. A failure's card stays until dismissed.
_Avoid_: Result popup, toast

**Partner**:
A **Sponsor** that offers more than **Contracts**: launch vehicles and **Unlocks** too, decided by its **Standing**, with rivals among the other partners. Partners arrive in chapter 5, as **Blocs**.
_Avoid_: Faction, nation

**Bloc**:
A **Partner** that stands for a group of countries, with a rival bloc: working for one lowers the other's **Standing**. Sponsors outside the blocs are neutral.
_Avoid_: Nation, country, superpower, faction

**Partner exclusive**:
An **Unlock** of better **Equipment** that one **Bloc** offers only while it's at Favoured **Standing**: the Aster Accord's Closed-loop recycler and the Talon Compact's Hardened life support. Each Bloc also halves the price of one chapter 6 Unlock while Favoured.
_Avoid_: Bonus item, reward

**Scrutiny**:
A spell of some **Orbits** when the world turns against a **Bloc** for something it has done, such as a weapons test. While a bloc is under scrutiny, working for it costs **Public interest**, and walking away from its **Contracts** costs no **Standing**. An **Independent review** answers it.
_Avoid_: Sanctions, scandal, bad press

**Independent review**:
A crew **Job** that clears the **Station**'s name while a **Bloc** is under **Scrutiny**: once it's done, that bloc's running **Contracts** stop costing **Public interest** for the rest of the spell. One per spell.
_Avoid_: Audit, press tour, inquiry

**Disinformation**:
A campaign of false stories against the **Station** by a **Bloc** that thinks little of it, draining **Public interest** until the station's results answer it. A working **Open-data antenna** stops the drain.
_Avoid_: Propaganda, fake news, smear

**Open-data antenna**:
External **Equipment** that publishes the **Station**'s results openly, so **Disinformation** drains nothing while it works.
_Avoid_: Public antenna, PR antenna

**Escalation**:
A crisis between the **Blocs** that grounds one bloc's launch vehicles for some **Orbits**: a partial **Launch stand-down**.
_Avoid_: War, conflict, embargo

**Service contract**:
A **Contract** to keep something true for a number of **Orbits**, judged by its **Holds**.
_Avoid_: Hold contract, maintenance contract

**Build contract**:
A **Contract** to have something done by a deadline, such as two antennas fitted and working. It's met the moment it's done, and what was built stays.
_Avoid_: Construction contract, delivery contract

**Relay contract**:
A **Contract**, only in geostationary orbit, to keep antenna downlink spare for others' signals for a number of **Orbits**.
_Avoid_: Comms contract, broadcast contract

**Host contract**:
A **Contract** to look after a **Visiting payload** or **Visitors** while they're docked: keeping a payload powered, cool and in touch with Earth, or giving visitors a bed each. Its sponsor launches them free.
_Avoid_: Hosting job

**Experiment contract**:
A **Contract** to run an **Experiment** in a lab rack and send its results.
_Avoid_: Lab contract

**Programme**:
Two to four linked **Contracts** of different kinds from one **Sponsor**, each offered once the last is met. Finishing the whole chain pays a bonus and raises **Standing**.
_Avoid_: Campaign (that's the whole game), quest chain, series

**Rush offer**:
An **Offer** flagged urgent: short, well paid, and **Withdrawn** after one **Orbit** if not taken.
_Avoid_: Urgent contract, emergency job

**Retainer**:
A **Service contract** that pays a little every **Orbit** while its **Holds** are met, with no end date. Ending it early costs a fee; after its minimum term, either side can end it freely.
_Avoid_: Subscription, standing order

**Visitor**:
A person a **Host contract** brings for a few **Orbits**, such as a researcher, a journalist or a tourist. They need a bed, air and food like crew, but do no **Jobs**, and leave in their own spacecraft. They pay well, because housing them costs.
_Avoid_: Guest, tourist (for all visitors), passenger

**Wish**:
Something **Visitors** would love, such as a working lab: met at the end of their stay, it pays a bonus. Never required.
_Avoid_: Request, demand

**Leaning**:
What a **Sponsor** prefers: the kinds of **Contract** it offers most, and whether it rewards speed, quality or reliability.
_Avoid_: Personality, preference, trait

**Commercial contract**:
A **Contract** from private industry that pays **Money** on delivery: experiments for companies, testing new parts, hosting payloads.
_Avoid_: Private contract

**Research contract**:
A **Contract** for open science that pays little or no **Money** but earns **Public interest**.
_Avoid_: Science contract (both kinds can involve science)

**Breakthrough**:
A prestigious result that helps people on Earth, such as a new medicine or technology: the last **Experiment** of a **Breakthrough programme**, delivered. It earns a large rise in **Public interest**.
_Avoid_: Discovery, achievement

**Breakthrough programme**:
A **Programme** of about three **Experiments** from a Flagship **Sponsor**, each asking more of the lab than the last, ending in a **Long run** that makes the **Breakthrough**.
_Avoid_: Breakthrough line, research chain

**Long run**:
An **Experiment** that must run unbroken for many **Orbits**, the last of a **Breakthrough programme**.
_Avoid_: Marathon, endurance test

**Controversial contract**:
A **Commercial contract** for work many people object to, such as weapons testing or surveillance, from a defence or surveillance **Sponsor**. It pays a great deal of **Money**, but accepting it costs **Public interest** and **Standing** with every Flagship sponsor. It's always optional. The more public interest a station has, the more often they're offered: there's more to spend.
_Avoid_: Evil contract, black-market job

**Experiment**:
A piece of science a **Contract** asks for: so many hours of lab work under conditions such as steady power and a set temperature, free of **Disturbance**. Its quality, from 0 to 100%, is how well those conditions held while it ran, and scales its reward. Its results still have to be sent to Earth.
_Avoid_: Research (for a single experiment), study

**Disturbance**:
Activity that spoils an **Experiment** while it lasts: a spacecraft docking or unloading at or beside its lab, a **Spacewalk** from a module beside it, a crowded lab, and in **Free play** a **Centrifuge** spinning or an **Exercise kit** in use nearby.
_Avoid_: Vibration, noise, interference

**Visiting payload**:
A **Sponsor**'s small module or experiment that docks at a **Docking port** for a set number of **Orbits**, using the **Station**'s power, cooling and data, then leaves.
_Avoid_: Guest module, cargo

**Public interest**:
How much the public cares about the **Station**. It rises with **Research contract** results, fades without them, falls with failures, sets the **Funding**, and unlocks some upgrades. The higher it is, the faster it fades and the less each result lifts it; a **Breakthrough** lifts it in full.
_Avoid_: Reputation, fame, prestige

**Operating cost**:
The **Money** a **Station** costs to run each **Orbit**, set by its crew and **Modules** and paid from **Funding**. Debt blocks new purchases but never ends the game.
_Avoid_: Upkeep, running cost, expenses

**Ledger**:
The record of the last few **Orbits**: where each orbit's **Money** came from and went (**Funding**, **Contract** payouts and fees, **Launches**, developing **Unlocks**, crew and **Modules**), and how far **Public interest** moved.
_Avoid_: Accounts, balance sheet

**Job**:
A piece of work waiting for crew time, such as an **Install**, a **Hook-up**, an **Unload** or a **Spacewalk**. Crew take jobs in turn, and a crew member on a job isn't tending lab racks.
_Avoid_: Task, order

**Briefing**:
Mission control's message at the start of a **Chapter**, saying what it's for, why it matters and its **Milestones**.
_Avoid_: Cutscene, mission text

**News**:
Reports of what the **Station** has done and how the world reacted, which explain every change in **Public interest**.
_Avoid_: Log, feed (fine in UI text)

**Fabricator**:
The **Workshop**'s built-in **Equipment**: it turns **Ore** into **Spare parts** while someone works in the Workshop, and wears, fails and burns like any other piece, but comes only with the module.
_Avoid_: 3D printer, machine

**Greenhouse**:
An unlockable **Module** that grows part of the crew's food, using water and power and making a little oxygen.
_Avoid_: Farm, garden

**Grow lights**:
The **Greenhouse**'s built-in **Equipment**: they light its crop, draw heavily, and wear, fail and burn like any other piece, but come only with the module.
_Avoid_: Lamps, LEDs

**Harvester**:
An unlockable craft that brings ice and **Ore** from a nearby body to the **Station** on a schedule, docking at a free **Docking port**. It isn't flown by the player.
_Avoid_: Miner, mining ship

**Workshop**:
An unlockable **Module** that makes **Spare parts** from the **Harvester**'s **Ore**, and **Extinguishers** from spare parts.
_Avoid_: Factory, fabricator

**Ore**:
Rock the **Harvester** brings, kept in the **Cargo hold** until the **Workshop** turns it into **Spare parts**.
_Avoid_: Minerals, regolith

**Self-sufficient**:
A **Station** that runs for a set number of **Orbits** without any **Supplies** **Launch**: food from **Greenhouses**, water from recycling and the **Harvester**, **Spare parts** from the **Workshop**. Launches of crew, **Modules** or **Equipment** alone don't break it. Reaching it completes the last **Chapter**.
_Avoid_: Independent, autonomous

**Campaign complete**:
The screen shown when the last **Chapter** is finished, with the run's record.
_Avoid_: Victory, ending

**Free play**:
Carrying on with the same **Station** after **Campaign complete**, with no more **Milestones**. Its late game is **Ambitions**, met against the changing conditions of **Eras**.
_Avoid_: Endless mode, post-game

**Ambition**:
A long-term goal in **Free play**, such as 12 crew aboard at once, met in any order with no deadline. Meeting one raises **Public interest** and is kept in the run's record.
_Avoid_: Achievement (that's Steam's mark for meeting one, among others), goal (fine in UI text), quest

**Achievement**:
A mark on the player's Steam profile for something worth being proud of: a **Chapter** finished, a **Challenge** won, an **Ambition** met and a few harder feats. It changes nothing in the game.
_Avoid_: Trophy, badge

**Era**:
A stretch of 50 **Orbits** in **Free play** with one change to the world, such as cheaper launches or a debris season, announced 10 orbits ahead. Eras come one at a time and never stack.
_Avoid_: Season (except the debris season era itself), event, phase

**Centrifuge**:
A **Free play** build in two parts: a zero-g **Spin hub** that joins the **Station**, and a **Centrifuge ring** that spins around it, with beds in partial gravity. It needs a clear space at an end of the station.
_Avoid_: Gravity ring, wheel, spinner

**Spin hub**:
The **Centrifuge**'s part that doesn't rotate: it joins the **Station** and carries crew, power, heat, air and water through to the **Centrifuge ring**.
_Avoid_: Bearing, axle

**Centrifuge ring**:
The **Centrifuge**'s spinning part, where crew sleep in partial gravity and **Fatigue** comes slower and wears off.
_Avoid_: Gravity module, spin module

**Spin port**:
The port at the **Spin hub**'s far end, where the **Centrifuge ring** joins. Nothing else joins one.
_Avoid_: Axis port, ring port

**Spin envelope**:
The clear space a **Spin hub** keeps around where its **Centrifuge ring** goes: a cell around the ring, nine cells across and three deep. Nothing else may be built in it.
_Avoid_: Exclusion zone, clearance

**Spin-up**:
The few **Orbits** after a **Centrifuge ring** joins while it comes up to speed. Its beds can't be used until it's done.
_Avoid_: Warm-up

**Deep-space dish**:
A large antenna, built in **Free play**, on a flank face, with many times an antenna's downlink and a heavy power draw.
_Avoid_: Big antenna, radio telescope

**Spaceport**:
A **Free play** **Module** with four **Docking ports** and nothing else, for hosting many **Visitors** at once.
_Avoid_: Second docking hub, terminal

**Tourism contract**:
A **Host contract** from **Free play** for four to eight paying **Visitors**. It pays well, and costs **Public interest** if they're caught in an evacuation.
_Avoid_: Holiday contract, hotel contract

**Exercise kit**:
**Equipment** in a slot, built in **Free play**, that crew train on: with enough for everyone aboard, **Fatigue** comes slower. Its use is a **Disturbance** to labs nearby.
_Avoid_: Gym (fine in UI text for a module full of them), treadmill

**Fatigue**:
How worn down a crew member is from a long stay aboard, counted in **Orbits** aboard. Past a threshold their **Jobs** go slower. Sending them home in a **Crew rotation** ends it.
_Avoid_: Tiredness, stress, health

**Control centre**:
An unlockable **Module** that sets each system it reaches over the data **Network** to Normal, Boost or Economy. Boost adds **Wear**.
_Avoid_: Control room, bridge, Mission control (which is on Earth)

**Scrubbed launch**:
A **Launch** that weather or a fault holds on the ground until the next **Launch window**. Nothing is lost.
_Avoid_: Delay, cancelled launch

**Launch site**:
Where a **Launch** vehicle lifts off from on Earth: each vehicle has one. A launch held for weather has a thunderstorm over its site.
_Avoid_: Spaceport (a module), pad, base

**Unlock**:
A new **Module**, **Equipment**, upgrade or **Launch** vehicle made available by a **Contract**, **Chapter** or **Public interest**. It must then be developed for **Money** before it can be bought.
_Avoid_: Tech, research (as a verb for this)

**Mission control**:
An **Unlock** in the second **Chapter** that raises the **Contract limit** by two: a capability on Earth, developed like any other, never a **Module** on the **Station**. Not the Control centre, which is a module.
_Avoid_: Control room, ops centre

**Funding**:
The **Money** paid to the **Station** every **Orbit**, set by **Public interest**, on top of what **Contracts** pay.
_Avoid_: Income, budget, salary

**Grant**:
**Money** paid once when a **Chapter** opens, for the projects it asks for: chapter 6's pays for becoming **Self-sufficient**.
_Avoid_: Bonus, gift

**Launch**:
Delivery of **Modules**, **Equipment** and **Supplies** from Earth, limited by cost, cargo and launch windows.
_Avoid_: Resupply (for parts), shipment

**Launch window**:
A time when a **Launch** can lift off: every few **Orbits** in low Earth orbit, rarer in higher orbits.
_Avoid_: Slot (slots hold equipment)

**Manifest**:
What a **Launch** carries: **Equipment** and **Supplies**, each with a mass. A launch vehicle has a mass limit.
_Avoid_: Payload (later, a commercial payload is hosted on the station), load

**Escape vehicle**:
A crew spacecraft docked to the **Station**, ready to take its crew home. Crew arrive in one on a crew **Launch**, and it stays docked, taking up a **Docking port**. Crew aboard can never outnumber the escape vehicles' seats. The **Campaign** starts with one.
_Avoid_: Lifeboat (fine in UI text), capsule

**Cargo ship**:
An uncrewed spacecraft that brings a cargo **Launch**'s **Supplies** and **Equipment**. It **Docks** at a **Docking port**: its food and water go to the cargo hold at once, crew **Unload** its equipment, and then it leaves, freeing the port.
_Avoid_: Supply ship, freighter, resupply vehicle

**Crew role**:
What a crew member specialises in, chosen when they launch: a scientist tending lab racks gets more from **Experiments**; an engineer does **Service**, repairs and other upkeep **Jobs** faster. Either can do any work.
_Avoid_: Class, profession, job (a **Job** is a task)

**Crew rotation**:
A crew **Launch** whose new crew replace as many of the old: once their **Escape vehicle** has docked and the **Handover** is done, the old crew go home in an old **Escape vehicle** the player picks, freeing its **Docking port**.
_Avoid_: Crew swap, crew change

**Handover**:
The quarter orbit after a **Crew rotation**'s new **Escape vehicle** docks, while old and new crew are both aboard.
_Avoid_: Overlap, transition

**Unload**:
The **Job** of moving a docked **Cargo ship**'s **Equipment** into the cargo hold: inside work for one crew member who can reach it, taking longer the heavier the equipment.
_Avoid_: Unpack, offload

**Dock**:
How a launched **Module** or spacecraft joins the **Station**: it flies itself to a free **Port** of its kind the player picks (a **Docking port** for a spacecraft) and attaches over a short time.
_Avoid_: Berth (that's done by a robotic arm), attach

**Hook-up**:
The **Spacewalk** that connects a newly docked complex **Module**'s power, heat, water and data lines to the **Station**, before they work.
_Avoid_: Outfitting, plumbing

**Airlock**:
A small **Pressurised Module** that **Spacewalks** start from. Work takes longer the further it is from an airlock. The core node and the **Docking hub** serve as basic ones.
_Avoid_: Hatch (a **Hatch** is the door on a **Connection**)

**Cargo hold**:
Where launched **Equipment** and **Supplies** wait on the **Station** until they're **Installed** or used.
_Avoid_: Inventory, storage (storage is data storage or batteries)

**Install**:
To put a launched part into service on the **Station**, which takes time and crew: working inside for internal **Equipment**, a **Spacewalk** for external **Equipment**.
_Avoid_: Build, construct (in the **Campaign**; the **Sandbox** places instantly)

**Spare parts**:
**Supplies** used to patch a **Leak** and repair **Equipment** worn out by **Wear** or damaged by a **Debris strike**. The **Station** starts chapter 3 with a few; more come by launch, by the kg.
_Avoid_: Spares, components

**Wear**:
The ageing of **Equipment** as it runs. Worn equipment works as well as new, but is ever more likely to fail, leaving it **Damaged**, until it's **Serviced** or repaired. **Modules** don't wear.
_Avoid_: Degradation, decay

**Service**:
Crew looking after a piece of **Equipment** before it fails: a **Job** using a few **Spare parts** that clears its **Wear**. Cheaper and quicker than repairing it once it's **Damaged**; external equipment is serviced on a **Spacewalk**. A worn piece in the **Cargo hold** keeps its wear and can be serviced there, inside.
_Avoid_: Maintenance (fine in flavour text), overhaul

**Damaged**:
**Equipment** that has failed, through **Wear**, a **Burst** or a **Debris strike**: it does nothing until crew repair it with **Spare parts**.
_Avoid_: Broken, destroyed

**Debris strike**:
Space debris hitting a **Module**, damaging its **Equipment** or making a **Leak**. Most comes from the **Station**'s front, the direction of travel. **Shielding** reduces the risk.
_Avoid_: Impact, meteor

**Attitude**:
Which way the **Station** points as it flies: which of its four sides faces forward, into most **Debris strikes**. The player picks it when chapter 3 opens; changing it later is a manoeuvre that costs **Money** and takes an **Orbit**.
_Avoid_: Orientation, heading, rotation (that's how a single module is turned)

**Shelter**:
Crew waiting out a pass of a **Debris crossing** in the **Escape vehicles**. Sheltered crew can't be stranded, but do no **Jobs** until they come out.
_Avoid_: Hide, safe room

**Debris crossing**:
A forecast stretch when the **Station**'s orbit passes through a cloud of debris, several times over a few **Orbits**, with far more **Debris strikes** than usual. Mission control warns of it well ahead, so the station can prepare.
_Avoid_: Debris storm, meteor shower

**Shielding**:
External **Equipment** fitted on one side of a **Module**, which makes **Debris strikes** on that side less likely to do damage. It matters most on the front of the **Station**.
_Avoid_: Armour, whipple (fine in flavour text)

**Leak**:
A hole in a **Module** that lets its air out, faster the bigger it is. Crew must find it, then patch it with **Spare parts**; until then its **Hatches** can be closed.
_Avoid_: Breach, puncture, depressurisation

**Air pressure**:
How much air a **Pressurised** **Module** holds, shown beside its air quality. A **Leak** lowers it across every module the leak's air **Network** reaches, so closing **Hatches** shows which side the hole is on.
_Avoid_: Atmosphere, cabin pressure

**Fire**:
A **Module** burning, started by worn **Equipment** or a **Burst**. It grows while it has oxygen, uses that oxygen, adds heat, makes **Smoke**, and once large spreads through open **Hatches**. Crew put it out with **Extinguishers**; sealing it off starves it, but leaves the module **Burnt out**.
_Avoid_: Blaze

**Smoke**:
What a **Fire** puts into the air: an air reading, like CO2, that spreads across the open air **Network** and can take **Modules** **Offline**.
_Avoid_: Fumes, soot

**Extinguishers**:
**Supplies**, launched by the unit, that crew use to put out a **Fire**: more for a large fire than a small one.
_Avoid_: Fire suppressant, foam

**Burnt out**:
A **Module** whose **Fire** was starved by sealing it off: **Offline**, with the **Equipment** inside **Damaged**, until crew refit it with **Spare parts**.
_Avoid_: Gutted, destroyed

**Refit**:
Crew bringing a **Burnt out** **Module** back into service: a long **Job** using **Spare parts**, which also repairs the **Damaged** **Equipment** inside it.
_Avoid_: Rebuild, restore

**Launch stand-down**:
A stretch of several **Orbits**, starting without warning when a launch fails, when every launch is grounded, so the **Station** must get by on its **Reserve**.
_Avoid_: Grounding (fine in news text), launch freeze, embargo

**Reserve**:
How many **Orbits** the **Station** could last with no launches at all: the shortest of its food and water **Supplies**, **Spare parts** and **Extinguishers**, allowing for the **Wear** it can expect.
_Avoid_: Buffer, stockpile, margin

**Burst**:
The rare, sudden failure of a battery, likelier when it's worn or hot, which leaves it **Damaged** and starts a **Fire** in its **Module**.
_Avoid_: Explosion, rupture, blast

**Spacewalk**:
Two crew working outside the **Station**, out of an **Airlock**, to **Install** or take off external **Equipment**. Slower and riskier than work inside; a robotic arm, once unlocked, can take some of it on.
_Avoid_: EVA (fine in UI text)
