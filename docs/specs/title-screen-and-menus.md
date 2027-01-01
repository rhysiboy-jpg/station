# Title screen and menus

_Status: built ([issue #354](https://github.com/rhysiboy-jpg/station/issues/354)), as tickets #355 to #363; what changed while building is in [design.md](../design.md#title-screen-and-menus-decided-2026-12-25). [Its speed on a laptop](../../bench/baseline.md#363-the-title-screen) is measured. The descriptions were reworded and moved to one place on each screen afterwards ([#398](https://github.com/rhysiboy-jpg/station/issues/398))._

_From the start screen and menus design session (2026-12-25). Vocabulary follows GLOSSARY.md._

## Problem Statement

Orbitwright doesn't look like a game when it opens. A new player's first sight is a form, over a sandbox that is already running and already showing a red "No power" alert. Later, everything that isn't playing (saving, settings, picture credits, a new game) is folded into a list down the side, mixed with the building tools. There is one saved game, and starting another replaces it.

## Solution

The game opens on a **Title screen**: the logo and a short menu, over the player's own **Station** above Earth. During play, Esc or a small Menu button opens a **Pause screen** in place of the side menu. A new game is set up in three short steps. Several **Saved games** are kept side by side, each with its **Mission patch**, and nothing the player does on a menu can lose one without asking.

## User Stories

### Opening the game

1. As a returning player, I want Continue first and already selected, so that one press puts me back in my station.
2. As a returning player, I want Continue to show the game's patch, name and orbit, so that I know what I'm going back to.
3. As a player, I want no intro and no wait before I can choose, so that opening the game is quick.
4. As a player, I want to see my own station behind the menu, whole and in daylight, so that the first thing I see is what I've built.
5. As a player, I want the station there to be a portrait, with no badges, arrows, warnings or panels, so that it looks its best.
6. As a player, I want Earth to drift slowly behind it, so that the screen feels alive.
7. As a player, I want no time to pass on my station while I'm on the title screen, so that nothing goes wrong there.
8. As a new player, I want to see a handsome ready-made station, so that I know what I could build.
9. As a new player, I want New game first, with no Continue or Load game, so that I'm not offered things that don't exist.
10. As a player whose latest station was abandoned, I want Continue to offer my latest game still running, so that it never leads to a dead end.

### Starting a new game

11. As a player, I want to choose between Campaign and Sandbox from two pictures with a plain description, so that I know what each is.
12. As a player, I want each difficulty's effects told in full in one fixed place as I point at it or reach it, so that the list is easy to read and nothing jumps about. _(Until #398 they were always written out under each one.)_
13. As a player, I want to be told before I choose Hard that it keeps one save, without pointing at anything, so that I'm not caught out.
14. As a player, I want to see that Geostationary orbit exists and what opens it, so that I have something to aim for.
15. As a player, I want to name my mission and design its patch, with a ready-made one filled in, so that I can care about it or skip it.
16. As a player in a hurry, I want a sensible choice made at every step, so that I can press on to the end.
17. As a player, I want to go back a step without losing what I chose, so that I can change my mind.
18. As a player, I want a new game to leave my other games alone, so that starting one is never a risk.

### Saved games

19. As a player, I want several games side by side, so that I can have a Campaign and a Sandbox at once.
20. As a player, I want each game to save itself, so that I never think about saving.
21. As a player, I want to see each game's patch, name, mode, difficulty, chapter, orbit and when I last played, so that I can find the right one.
22. As a Campaign player, I want to go back to the start of a chapter or one of the last three orbits, so that I can recover from a mistake.
23. As a Hard player, I want one save and nothing earlier, so that my choices count.
24. As a player, I want to rename, export and delete a game from the list, so that I can keep it tidy.
25. As a player, I want to be asked before a game is deleted, so that a slip doesn't lose it.
26. As a player, I want an imported file added as another game, so that it never replaces the one I'm playing.
27. As a player, I want to be told when the browser has no room left, and what I can do, so that I don't lose progress without knowing.
28. As a player, I want the game never to delete a saved game by itself, so that I can trust it.
29. As a player with a game from before this change, I want it in the list with its earlier points, so that nothing is lost.
30. As a player, I want an abandoned station marked and still openable, so that I can look at what went wrong.

### During play

31. As a player, I want Esc to open the Pause screen, so that it works like other games.
32. As a player, I want Esc to cancel a tool or close a window first, so that I don't open a menu by accident.
33. As a player, I want time to stop while it's open and my earlier speed back after, so that opening it costs nothing.
34. As a player, I want Resume, Camera mode, This game, Settings and Save and quit to title there, so that everything that isn't playing is in one place.
35. As a player, I want the corner of the screen to show my patch and mission name, so that the game is about my station.
36. As a Sandbox player, I want the building tools and parts where they are now, so that building is as quick as before.

### Settings and access

37. As a player, I want the same Settings from the title and the Pause screen, so that I learn one screen.
38. As a player, I want to make text larger, so that I can read it comfortably.
39. As a player, I want to turn motion down in the game, so that I don't have to change my whole computer.
40. As a player, I want to use every menu with the keyboard alone, so that I don't need a mouse.
41. As a player who can't tell some colours apart, I want what's chosen shown by more than colour, so that I can always tell.
42. As a player using a screen reader, I want each screen announced by name and the focus kept inside it, so that I know where I am.
43. As a player, I want to see whose pictures and typeface the game uses, so that their makers are credited.

## Implementation Decisions

- **Screens.** Title, New game, Load game, Settings, Credits and Pause are ordinary page elements over the game's canvas, sharing one look and one small set of parts: the menu list, the card, the button row. One module decides which screen is showing, where Back goes and what Esc does. It is pure, so it can be tested without a browser.
- **The game always opens on the Title screen.** Continue takes the latest game still running. If there is none, New game is first and Continue isn't shown. Load game isn't shown with no saved games.
- **Behind the title** is the game's own drawing of the station in the Illustrated look, whatever look is set: framed whole beside the menu, in daylight, without badges, the direction arrow, rings or selection. The simulation doesn't run. Earth drifts, and holds still when motion is reduced or the page is hidden.
- **The first-visit station** is authored from real parts and passes the same checks as any station.
- **Saved games.** Each has its own identity, kept separately from the campaign's seed, and holds its latest save, its earlier points and when it was last played. What the list shows is read from a small summary, so opening the list doesn't load every station. The save format inside doesn't change.
- **The first start after this change** turns the existing autosave, chapter saves and backups into one saved game. The old ones are forgotten only once the new one is safely written. An autosave that can't be read is set aside, as now.
- **Room.** Games stay in the browser's own storage, which holds roughly a dozen long campaigns. The latest save matters most: if there's no room, earlier points stop being kept before saving fails, the player is told, and no game is ever removed to make room.
- **Hard** keeps today's rules: one save, no earlier points, and Export opens once its campaign is complete.
- **New game** has three steps: Game, Difficulty, Mission. The Sandbox's second step offers its own difficulties and no orbit. Nothing is created until Launch.
- **The Pause screen** pauses through the game's one pause controller. It can't open over a Decision that is waiting. This game holds the mission name and patch, export, earlier points, and in the Sandbox its difficulty and restarting the tour.
- **Quitting to the title saves first.** If saving fails, it says so and asks before leaving.
- **Settings** are in three groups. Display: look, Earth detail, always show names. Play: hints, pause for decisions. Accessibility: text size (Normal, Large, Larger) and motion (as the device says, or reduced). They apply at once and are kept for every game. _(Sound came later as a fourth.)_
- **Descriptions** (#398) show in one strip near the bottom of each screen: for what's pointed at, or else what was last reached or chosen. The strip keeps its size, so nothing moves. The words are each option's own description, which a screen reader reads with it. Only two things stay beside an option: "One save only" on Hard, and "Finish a campaign to unlock" on Geostationary orbit until then.
- **The logo** is drawn in code: a core node with four hatches for the O, its right hatch docked to the R. Alone, the node is the game's icon. The logo's letters are fixed shapes, so it looks the same everywhere.
- **The typeface** for the logo, menus and headings is Chakra Petch, under the SIL Open Font License, shipped with the game and not fetched from another site. The other panels keep theirs until their own design session.
- **Colour.** What's chosen is warm yellow and also has a bar, a tick or a thicker border.

## Testing Decisions

Good tests here check what the player can see and what is kept, not how the screens are built.

- **Saved games are the main seam**, tested with no browser against a stand-in for storage: several games side by side; the change from today's one autosave, including when it stops half way; Hard; importing; deleting; full and blocked storage. The existing save tests are the model.
- **Which screen shows** is tested as pure state: Back, Esc in every situation, and what the title offers with no games, a running one and only abandoned ones.
- **Browser tests** cover each screen by keyboard and by mouse, at 1280×800 and 1024×600 and at the largest text size. The existing start, guide and Hard tests move to the new screens and keep what they check.
- **The first-visit station** is tested by the rules every station follows.
- **The title screen's cost** is measured on a laptop with integrated graphics.

## Out of Scope

- Sound and music, which have [their own spec](sound.md); volume settings come with them.
- Redesigning the other panels: see [The panels in play](panels-in-play.md).
- Saves kept online or shared between computers.
- Controller support.
- Steam's own pictures and features.
- Translations.

## Further Notes

- The name Orbitwright is final. A quick web search found no game or company using it, but a proper trademark check is needed before Steam.
- The mock-ups agreed in the session set the direction. Spacing and the card pictures are to be tidied while building. Step 3 of New game wasn't drawn: it is today's patch designer with a large preview.
- The mock-ups: [logo](title-screen-and-menus/logo.jpg), [title](title-screen-and-menus/title.jpg), [pause](title-screen-and-menus/pause.jpg), [New game](title-screen-and-menus/new-game.jpg), [difficulty](title-screen-and-menus/difficulty.jpg) and [Load game](title-screen-and-menus/load.jpg). The saved games in them are made up.
- As built: [the screens](title-screen-and-menus/built.jpg), and [what they replaced](title-screen-and-menus/before.jpg). [With one place for descriptions](title-screen-and-menus/descriptions.jpg) (#398).
