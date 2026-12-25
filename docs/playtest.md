# Playtest checklist: prototype sandbox

_First run on 2026-11-30: findings and fixes are in [design.md](design.md#first-playtest-2026-11-30). Use this checklist again for the next session._

_The prototype exists to answer one question: **is the layout puzzle fun?** This checklist is for a 60 to 90 minute session. Terms in **bold** are defined in [GLOSSARY.md](../GLOSSARY.md). Spec: [prototype-sandbox.md](specs/prototype-sandbox.md)._

Write down what you **did**, what you **expected**, and what **happened**. Surprise is the most useful thing to record, whether it's good or bad. Don't fix anything mid-session: note it and keep playing.

## Before you start

- [ ] Open https://rhysiboy-jpg.github.io/station/ in a private window, so there are no saved games. This checklist is for the Sandbox: New game, then Sandbox.
- [ ] Note the date and the latest commit on `main` (the commit list on GitHub shows it).
- [ ] Have somewhere to take notes, and a timer.
- [ ] If someone else is playing, watch without helping. Note where they get stuck, and only step in after 2 minutes of being stuck.

## 1. Cold start (10 minutes, no guidance)

Can a new player work out the basics from the screen alone?

- [ ] Within 2 minutes, did they place a **Module**? Did the green or red preview make sense?
- [ ] Did they find **R** to rotate, and work out why a module wouldn't connect (its **Ports** must line up)?
- [ ] Did they fit internal **Equipment** in a **Slot** and external equipment on a **Hardpoint**? Was "point at the empty cell beside one" clear?
- [ ] Did they notice the red "No power" alert on the core node? Did it help or confuse them? _(kept on purpose: check it helps)_
- [ ] Did they find the inspector by clicking a module, and the crew **+** button?
- [ ] Did they find the overlay keys (**P H O U T**) unprompted?

Notes:

## 2. Challenges, in order (40 to 50 minutes)

Start each challenge from the **Challenge** panel. Play at 1x until the station seems stable, then 10x. For each one, fill in a row:

| Challenge | Won? | Attempts | Minutes | What failed, in the game's words | Was the reason clear? (y/n) | Fun? (1 to 5) |
|---|---|---|---|---|---|---|
| Shakedown | | | | | | |
| Night shift | | | | | | |
| Cool running | | | | | | |
| Science return | | | | | | |
| Long haul | | | | | | |
| Station keeping | | | | | | |
| Broadcast | | | | | | |

While playing each one, watch for:

- [ ] **Night shift:** did the battery floors (labs stop at 50%) come across as a rule you could plan around, or as a surprise? Did the battery bar's floor marks and the "Off: battery below 50%" reason get noticed?
- [ ] **Cool running:** did heat build-up feel like a problem you could see coming? Was it a puzzle (where to put radiators, which connections carry heat) or just "add radiators"?
- [ ] **Science return:** did crew tending (2 racks per crew member) and antenna rate shape the layout, or was data an afterthought?
- [ ] **Long haul:** did water ever run short? With 5 and 10 kg tanks, did recycling matter? _(balance)_
- [ ] **Station keeping:** was it winnable? How long did the build take, and was the build itself the fun part or a chore?
- [ ] **Broadcast:** 2 antennas working, the lab online and below 23 °C. Did keeping one module cool while the rest ran warmer change where you put things?

Notes:

## 3. Free build (15 minutes): the layout puzzle itself

Start a new **Sandbox** game (**New game…**) and build something ambitious: 6 or more crew, 2 labs, and a full life support loop.

- [ ] **Packing against surface.** Did tight packing ever cost a hardpoint (shown **Blocked**) that you wanted? Did you change a layout because of it?
- [ ] **Truss.** Did hanging panels and radiators on truss away from living space feel like a real choice?
- [ ] **Bottlenecks.** Did a narrow connection (a corridor, 6 kW of power and 4 kW of heat) ever limit you? Did the red connection in the power or heat overlay show you where, and did you understand the fix?
- [ ] **Heat leakage.** Did a hot module next to a habitat ever matter?
- [ ] **Air per module.** Did crew far from the scrubber get worse air than those near it? Did that change where you put people?
- [ ] **Load shedding.** When power ran short, did the right things stop (science first, life support last)? Did the "why it's off" reasons make sense? Equipment is now shed one item at a time: did what stopped, and in what order, make sense?
- [ ] **Failure.** Did a module go **Offline** at least once? Did the countdown give you time to react? Did crew moving out make sense? Did it recover the way you expected?
- [ ] **Difficulty.** Try one failure on **Hard**, where an offline module cuts its **Networks**. More interesting, or just harsher?

**The judgement** (answer these honestly):

- [ ] Did where things go matter as much as what you built? Give one example where it did and one where it didn't.
- [ ] Was there a moment of "oh, I should have put that there"? Describe it.
- [ ] Did you want to rebuild a station to do it better?
- [ ] What was the most tedious part?
- [ ] At 10x, did watching it run hold your attention?

Notes:

## 4. Readability

- [ ] Could you tell every network apart by colour (power cyan, heat orange, air mint, water blue, data violet)? Power is cyan so that yellow means warnings only: did that read well?
- [ ] Did yellow and red always read as warnings, and never get confused with a network?
- [ ] Was the alerts list useful, or noise?
- [ ] Was any text in the panels hard to read, too small, or wrapped badly?
- [ ] At your screen size, did anything overlap or need scrolling that shouldn't?

Notes:

## 5. Pace and strictness

- [ ] Heat: about 1 °C per orbit for each kW of unshed heat. Too fast, too slow, or right? _(balance)_
- [ ] Challenges: a hold can slip for a quarter orbit (about 30 s at 1x) before failing, so it must last the night; a result pauses the game. Did that feel fair?
- [ ] Challenges start from your station with building locked until they end (crew can still move). Did the lock feel right, or did you want to fix things mid-challenge?
- [ ] Connection capacities and data rates: anything that felt arbitrary or never mattered? _(balance)_

Notes:

## 6. Saves and robustness

- [ ] Reload mid-game: did the station come back with "Welcome back"?
- [ ] Export a station, start a new one, then import the file: is it identical?
- [ ] Import something that isn't a save, such as any other `.json` file: is there a clear message, with the game unharmed?
- [ ] Undo after a reload does nothing (history isn't saved): did that bother you?
- [ ] Play 20 orbits or more at 10x on a big station: any slowdown or stutter? Note the module count.

Notes:

## 7. Campaign: is the economy loop fun? (45 to 60 minutes)

The first campaign build is chapters 1 and 2 in low Earth orbit on Standard ([spec](specs/campaign-first-build.md)). The question this time is whether the economy loop is fun, the way the sandbox tested the layout puzzle. Start a **New game…** and choose **Campaign**, then play until chapter 2 is finished or 45 minutes have passed.

- [ ] **The briefing and guide.** Did the briefing say what to do and why? Did the guided first steps help, or get in the way?
- [ ] **Money.** Did you ever have to choose between two things you wanted? Was money ever tight, or always plentiful? _(balance: the automated run now finishes both chapters by orbit 119 with $85.5M to spare; the contract variety playtest found money balanced)_
- [ ] **Contracts.** Did you read the board, or just accept everything? Did any contract change how you built the station? Were any free money for doing nothing?
- [ ] **Launches.** Did waiting for a window and for transit feel like planning ahead, or just waiting? Did the mass limit ever matter?
- [ ] **Crew time.** Did installs and spacewalks competing with lab racks for crew ever matter? Did you reorder the job queue?
- [ ] **Docking.** Did choosing a port feel like a layout choice? Did the hook-up wait make sense?
- [ ] **Experiments.** Did quality depend on your layout (power at night, temperature, tending)? Did you pause experiments through eclipse?
- [ ] **Supplies.** Did food or water ever run low? Did you notice before it warned?
- [ ] **Public interest and news.** Did you watch public interest? Did the news explain why it moved?
- [ ] **Pace.** How long did each chapter take, in minutes and orbits? The design aims at 30 to 60 minutes a chapter.
- [ ] **The judgement:** is the economy loop fun? Yes, no, or "yes if...".

| Chapter | Minutes | Orbits | Money at the end | Notes |
|---|---|---|---|---|
| 1. Seed | | | | |
| 2. Science station | | | | |

Notes:

## 8. Docking ports and visiting spacecraft (20 minutes)

_From the [docking spec](specs/docking.md). Play on from the campaign, or start a new one._

- [ ] **Two kinds of port.** Could you tell the docking ports (rings) from the module ports (bars) without reading anything? Did a refused placement explain itself?
- [ ] **The docking hub start.** Did the starting layout make sense: the escape vehicle west, the east docking port free? Did you build north and south from the hub?
- [ ] **Cargo ships.** When one arrived, did the pop-up make the choice clear? Did the preview help? Did you use Later, and could you find the ship again in Launches?
- [ ] **Unloading.** Did unloading compete with other jobs for crew time in a way you noticed? Did the inspector tell you when the ship would leave?
- [ ] **Running out of ports.** Did a spacecraft ever wait in orbit? Did the planner's warning come early enough to act on? Did you send a ship home early, and was losing its cargo fair?
- [ ] **Crew arrivals.** Was the keep or send-home pop-up clear? Which did you choose, and why? Did 4 seats per capsule feel right?
- [ ] **Crew rotation.** Did you order one? Did the pop-up make clear who leaves, when, and which port frees? Did the quarter-orbit handover feel too short, or too long?
- [ ] **The docking node.** Did you develop it, and when? Where did you put it, and did it change how you grew the station?
- [ ] **Air through truss.** Did you see the warning for a module joined only through truss? Did it stop a mistake?
- [ ] **The judgement:** do docking ports make the layout more interesting, or just add waiting? Yes, no, or "yes if...".

Notes:

## 9. Contract variety and decisions (20 minutes)

_From the [contract variety spec](specs/contract-variety.md) and the [follow-ups spec](specs/playtest-followups.md). Play on from the campaign._

- [ ] **Variety.** Over a few boards, did the offers feel different from each other, or samey? Did the sponsors' names start to mean something?
- [ ] **Sized to the station.** Did offers ask for things just within reach, a step beyond, or out of reach? Did any make you build something you wouldn't have?
- [ ] **Story contracts** (tagged Story). Did you notice them? Were they more or less interesting than generated ones?
- [ ] **Reward choices.** When a contract offered money, interest or money off an unlock, which did you take, and why? Was it a real choice?
- [ ] **Complications.** When one came, did you take the new terms or carry on? Did the pause help? Did any feel unfair?
- [ ] **Standing.** Did you notice a sponsor become trusted or favoured? Did it change which offers you took?
- [ ] **Layout contracts** (antennas fitted, a module online, docking ports free, one module cool). Did they make the layout matter? Did keeping ports free ever clash with a cargo ship arriving?
- [ ] **Progress and outcomes.** Did the bar and hold lights tell you whether a contract was on track? Did the outcome notices land, without being noise?
- [ ] **Decisions pausing.** Did the game pause when it should, and resume when you answered, dismissed with ✕ or pressed Later? Did it ever stay paused when you didn't expect it?
- [ ] **Readouts and the Power gauge.** Did hovering parts answer questions you had? Did the Power chip's fill make battery charge readable?
- [ ] **Big stations.** With zoom and F, was a large station easy to work with? Any slowdown at 10×?
- [ ] **The judgement:** do contracts now give the campaign enough to do between launches? Yes, no, or "yes if...".

Notes:

## Bugs and rough edges

| What happened | Steps to reproduce | Severity (blocker, annoying, cosmetic) |
|---|---|---|
| | | |

## After the session

- [ ] Answer the judgement: **is the layout puzzle fun?** Yes, no, or "yes if...". One paragraph.
- [ ] Update the balance changes list in [design.md](design.md) with every number that should change, and why.
- [ ] Settle anything the session raised, and record what's hard to reverse as ADRs. Balance numbers were left for this playtest on purpose.
- [ ] File bugs as GitHub issues.
- [ ] Record the findings in [design.md](design.md), as the earlier playtests are.
- [ ] Decide what comes next: tuning money and contracts, or chapter 3 ([design.md](design.md#built-since-the-docking-playtest-2026-12-02) lists what's still to come).
