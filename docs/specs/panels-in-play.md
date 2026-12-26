# The panels in play

_Status: built ([issue #366](https://github.com/rhysiboy-jpg/station/issues/366)), as tickets #368 to #373. From the panels design session (2026-12-26). Vocabulary follows GLOSSARY.md._

## Problem Statement

The menus now look like a game, and the panels used while playing don't. Their text is monospaced and mostly 9 to 12 px, with headings in spaced small capitals and boxed tags. They show nearly everything they know at once: a Habitat's details run to about 30 lines, and each contract to five or six. A player has to read a lot of small text to find the one thing that matters.

## Solution

The panels take the menus' lettering and calm dark glass, with nothing smaller than 12 px. Each shows what a decision needs, and opens the rest when asked. Everything keeps its place on the screen and in its list. Colour is kept for what needs attention, so a quiet panel means a healthy **Station**.

## User Stories

### Reading

1. As a player, I want every word I need to read at 13 px or more, so that I don't strain.
2. As a player, I want the panels in the same lettering as the menus, so that it feels like one game.
3. As a player, I want changing numbers to stay still, so that they don't jiggle as I read them.
4. As a player, I want the Text size setting to grow the panels too, so that one choice covers the game.
5. As a player on a small window, I want every panel to fit or scroll, so that nothing is cut off.
6. As a player, I want plain sentences in place of tags and capitals, so that I don't have to decode them.

### The status panel

7. As a player, I want Money and Public interest in large figures, so that I can check them at a glance.
8. As a player, I want one line per system, always in the same order, so that I learn where to look.
9. As a player, I want bars only where a level means something, so that I can trust them.
10. As a player, I want the Power bar to show the batteries' charge and where equipment starts being **Shed**, so that I can see a shortage coming.
11. As a player, I want a healthy system in plain white, so that yellow and red stand out.
12. As a player who can't tell some colours apart, I want warnings to carry a symbol, so that colour is never the only sign.
13. As a player, I want to click a system to see its **Overlay**, and see its key beside it, so that I can learn the shortcut.
14. As a player, I want money going out in red, so that it reads as money lost.

### Contracts and launches

15. As a player, I want each running **Contract** to show its name, sponsor, pay, time left and progress, so that I can compare them.
16. As a player, I want one contract open at a time, so that the list stays short.
17. As a player, I want a condition I'm not meeting to show without opening the contract, so that I don't lose one unawares.
18. As a player, I want an offer's warnings to show before I open it, so that I'm not caught out.
19. As a player planning a **Launch**, I want what's already on it first, so that I can check it.
20. As a player, I want parts to add in folded groups, so that I can find one without a long scroll.
21. As a player, I want the vehicle, its load and the Order button always in view, so that I know what I'm about to pay for.

### Module details

22. As a player, I want a **Module**'s problems first and in words, so that I know what to fix.
23. As a player, I want the rest in a few folded groups that show their main figure while closed, so that I may not need to open them.
24. As a player, I want the group I last opened to be open on the next module, so that I can compare modules.
25. As a player, I want each piece of **Equipment** to show its **Wear** and a Service button, so that upkeep is one click.
26. As a player, I want removal and shedding priority one click further in, so that I don't press Remove by accident.

### The other windows

27. As a player, I want a bar for each **Ambition**, so that I can see which is closest.
28. As a player, I want what I can develop listed before what I have, so that Research shows choices first.
29. As a player, I want one line per orbit in Money, opening to its detail, so that I can see the trend.
30. As a player, I want News in a tab of its own, so that it isn't under the ledger.
31. As a player building, I want the tools and parts where they are now, so that I don't have to relearn them.

### Access

32. As a keyboard player, I want to open, close and use every row without a mouse.
33. As a player using a screen reader, I want each row to say whether it's open and what its bar means.
34. As a player, I want a row I've opened to stay open while its numbers change, so that I don't lose my place.

## Implementation Decisions

- **One small set of parts** serves every panel: heading, line with a value, bar, folding row, stepper, button, warning. The windows are put together from them, so they can't drift apart.
- **Lettering** is Chakra Petch, already shipped. It has no fixed-width digits, so a small font of its own digits, each given the same width, sits in front of it for numbers that change.
- **Sizes** are 13 px or more to read and 12 px for short labels at Normal, in units that grow with Text size.
- **Bars** in the status panel: Power is battery charge with the shedding floors marked; Heat is the share of cooling in use; Water and Food are orbits left, full at 10. Air, Data and Crew have none. Their figures come from what the simulation already reports, not from rules restated in the panels.
- **Colour**: blue for chosen; white, yellow with a symbol, red with a symbol for state; green for money in and conditions met; red for money out. Each network keeps its own colour on its icon only.
- **Clicking a system's line** toggles its overlay, as its tile does now. Crew and Food have no overlay. Limits and Wear are buttons under the list.
- **Folding.** Which contract, launch group and module group is open is the panel's own state, kept while numbers change and not saved with the game. The module group is remembered between modules for the visit.
- **Module details** order: name and state; problems, with what fixes them beside them (a fire, a leak, a burnt out module, docking or cargo waiting); the module's own work, if it has any (crop, workshop, control); then Equipment, Crew and air, Power and heat (with data), and Connections.
- **Short of space** means the module's details would have less than about 300 px at Normal. Then, while a module is selected, Money, Public interest and Reserve take one line.
- **What's shown moves, not what's known**: everything the panels can tell today is still there, at most one click further in.
- **The mute symbol** from the sound spec sits beside the speed buttons.

## Testing Decisions

Good tests check what the player can read and do, not the markup.

- **What each panel says** is tested without a browser, in the modules that already turn a station into words. This is the main seam, and it exists.
- **Folding** is tested as pure state: one open at a time, kept while numbers change, forgotten when its entry goes.
- **Browser tests** cover the status panel, a contract, a launch and a module by mouse and by keyboard, at 1280×800 and at every Text size. Existing ones keep what they check.
- **Three checks hold for every panel**: no text under 12 px, nothing cut off, and the contrast the menus' test already asks for.
- **Drawing cost**: a tick with nothing changed still touches nothing on the page, and the benchmark is run on a laptop before and after.

## Out of Scope

- Moving panels, or letting the player move them.
- Controller support.
- New information or new rules.
- Translations.

## Further Notes

- The mock-ups: [the chosen version](panels-in-play/chosen.jpg), [the launch planner and a module's details](panels-in-play/launches-and-details.jpg), and the two not chosen, [cards with dials](panels-in-play/cards.jpg) and [short lines](panels-in-play/short-lines.jpg). They set the direction, not the spacing.
- Where the mock-ups and this spec differ, the spec wins. The chosen version shows bars on every system and healthy figures in green, and Money and Public interest in small figures. The launch planner's picture shows money out in grey; it is red.
- Valve asks for text of at least 9 px at 1280×800 on the Steam Deck, and recommends 12.
