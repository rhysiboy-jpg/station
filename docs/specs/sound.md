# Sound and music

_Status: built ([issue #367](https://github.com/rhysiboy-jpg/station/issues/367)), as tickets #374 to #378. From the sound design session (2026-12-26). Vocabulary follows GLOSSARY.md._

## Problem Statement

Orbitwright is silent. A station above Earth has no atmosphere of its own, an alarm can be missed by someone looking elsewhere, and placing a part gives no feeling of having built something.

## Solution

The player hears the **Station** from inside: the hum of its fans and pumps close up, giving way to calm music as they zoom out. The hum tells how the station is doing. Short chimes mark danger, warnings and news, and building feels mechanical. Nothing is told by sound alone, and every kind of sound has its own volume.

## User Stories

### The station

1. As a player, I want to hear the rooms on screen when I zoom in, so that the station feels lived in.
2. As a player, I want them to fade as I zoom out, so that the whole station against Earth is calm.
3. As a player, I want each kind of **Module** to hum a little differently, so that rooms have character.
4. As a player, I want an **Offline** module to fall silent, so that I notice something is wrong.
5. As a player, I want to hear a **Leak** I know about hiss, so that it feels urgent.
6. As a player, I want equipment that is due for Service to rattle, so that **Wear** is something I notice.
7. As a player, I want sound never to give away what the game hasn't told me, so that finding a leak is still a job for the crew.
8. As a player, I want docking and debris strikes as thuds through the hull, so that space itself stays silent.

### Alarms and building

9. As a player, I want a different short chime for danger, a warning and a notice, so that I know how serious it is without looking.
10. As a player, I want no alarm to loop, so that a bad moment isn't made worse.
11. As a player, I want only the most serious alarm when several come together, so that it isn't a jumble.
12. As a player skipping ahead, I want quiet until it stops, then the sound of whatever stopped it.
13. As a player, I want soft clicks for buttons, a clunk for a part placed and a dull tap for one that can't go there, so that building feels solid.
14. As a player, I want moving the mouse to be silent, so that the game isn't chattering at me.

### Music

15. As a player, I want calm, warm music with quiet between pieces, so that I can play for hours.
16. As a player, I want the music to grow tense in a crisis and ease after it.
17. As a player, I want music on the **Title screen**, so that the game has a mood from the start.
18. As a player who records or streams, I want music that doesn't bring copyright claims, as far as can be checked.
19. As a player, I want composers credited on the Credits screen.

### Control

20. As a player, I want separate volumes for everything, music, the station, and alarms and buttons.
21. As a player, I want one key to mute the game, and to see that it's muted.
22. As a player, I want the game silent when I switch to something else, unless I choose otherwise.
23. As a player, I want my volumes kept for every game and visit.
24. As a deaf or hard of hearing player, I want everything I'd hear to be on screen too.
25. As a player, I want the hum to fade when I pause and the music to carry on, so that a pause is restful.
26. As a player at 3× or 10×, I want sounds at their normal pitch and thinned out, so that speed isn't noise.
27. As a player in **Camera mode**, I want music alone and a shutter click when I save a picture.
28. As a player on a slow connection, I want the game to open as fast as now, with music following.

## Implementation Decisions

- **Two halves.** One decides what should be heard, from the station before and after, the zoom, the speed and the settings, and knows nothing of the browser. The other plays it. Only the first makes choices.
- **The simulation knows nothing about sound**, and no rule reads it.
- **Made in code**: hum, hiss, rattle, thuds, chimes, clicks. No sound files but the music.
- **The hum** is fans and pumps, a few shared sounds mixed by the modules in view, not one for each module, so a 100-module station costs no more than a small one. It fades out by the zoom at which modules close their roofs.
- **What's heard about trouble follows what's shown**: an undiscovered leak makes no sound.
- **Alarms** follow what the game already does. Danger: a fire starting, which pauses. Warning: new damage or a leak, which slows to 1×. Notice: an arrival, a contract met or failed. The most serious wins, and the same one waits about 5 seconds before it can play again. Real time decides, not game time.
- **A strike's thud** comes just before its warning. A danger or warning chime lowers the music for a moment.
- **Music**: about six pieces, each about 3 minutes as played, one for the title, four for play and one for a crisis, with 1 to 2 minutes of quiet between. The same piece never plays twice running. A crisis is a **Fire**, a known leak or a module in red; its music comes in slowly, and leaves once things have been calm for about half a minute.
- **Where music comes from**: finished pieces by a real composer. Each licence must allow use in a game that's sold and allow editing, is checked for automatic copyright claims, and is kept with the game. The user chooses from a shortlist. Original music may replace it before Steam.
- **Loading**: music is fetched a piece at a time once the game is open and playing. If one can't be fetched, the game carries on without it and says nothing.
- **Settings** gain a Sound group: Everything 80%, Music 60%, Station 60%, Alarms and buttons 80%, and Silent in the background, on. A volume change is heard at once.
- **Mute** is M, except while typing. A crossed-out speaker shows beside the speed buttons while muted, and clicking it brings sound back. Muting is kept between visits.
- **Browsers** allow no sound before the first click or key press, so the Title screen starts silent there. If sound can't start at all, the game plays on without it.

## Testing Decisions

Good tests check what would be heard and when, not how it's made.

- **The deciding half is the main seam**, tested without a browser: each event to its sound, the most serious winning, the wait before a repeat, zoom, pause, speeds, Skip to next, the background, Camera mode, mute and volumes, and that an undiscovered leak is silent. The tests of what slows the game are the model.
- **Nothing by sound alone**: a test pairs every sound about the station with where it's shown.
- **Browser tests** check the settings, M and the symbol, that the game starts with sound blocked, and that a missing piece of music does no harm.
- **Cost** is measured on a laptop with a large station, zoomed in and on battery.
- **How it sounds** is judged by the user's ear. Automatic checks can only find silence and distortion.

## Out of Scope

- Voices, radio chatter and radio stations.
- Sounds from outside the hull, other than what the hull carries.
- Choosing your own music.
- Commissioning a composer.

## Further Notes

- On the real station fans and pumps never stop, and [a change in the noise can mean a fault or a leak](https://www.smithsonianmag.com/ask-astronaut/ask-astronaut-it-quiet-onboard-space-station-180958932/). That is where the telling hum comes from.
- Twenty samples were made for the session. Chosen: warm and gentle music (B), fans and pumps (B), chimes (A) and mechanical buttons (A). [The script that made them](sound/samples.py) holds the exact sounds agreed; its music is only a sketch of the mood.
- To hear first: [Indie Meditations](https://opengameart.org/content/indie-meditations-free-music-pack) and [Gentle Exploration](https://ppeak.itch.io/gentle-exploration), both listed as CC BY 4.0. The user chose five pieces of Indie Meditations: the royal palace for the title, and the grassland, the desert, the oasis and the volcanic ascent for play. For a crisis they chose Insistent by yd, listed as CC0. [The licences](../../src/assets/music/README.md) are noted with the pieces.
