# Spec: Camera mode

_Status: ready to build ([issue #327](https://github.com/rhysiboy-jpg/station/issues/327)). From the visuals and station design session (2026-12-24). Built after the new station look, so its 3D shapes copy a finished design. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md)._

## Problem Statement

Players grow attached to the station they've designed, and want to show it off. Today they can only take a screenshot of a flat, top-down view with panels over it. Photo modes are common in games now, and players of a station game expect to see their station from the side, over a place they choose, in a light they like.

## Solution

**Camera mode** pauses the game and shows the player's own station in 3D, above Earth. They can move the camera freely, turn Earth to any place, set the sun, choose real or vivid stars, place a few astronauts outside, and save the picture. Nothing they change affects the game. A throwaway test built from two of the benchmark's saved stations showed this works.

## User Stories

### Opening and closing

1. As a player, I want to open camera mode from the game menu, so that I can find it easily.
2. As a player, I want it in the Campaign, the Sandbox and Free play from the start, so that I never have to unlock it.
3. As a player, I want the game to pause while I take pictures, so that nothing goes wrong meanwhile.
4. As a player, I want my earlier speed and view back when I leave, so that I carry on where I was.
5. As a player, I want nothing I change in camera mode to affect my station or my save, so that I can experiment freely.
6. As a player, I want it to open with the station's real position over Earth and its real light, so that my first picture is of this moment.

### The camera

7. As a player, I want to look round, move, zoom and tilt, so that I can frame any shot.
8. As a player, I want the camera to stay out of the station and Earth, so that I never get lost inside something.
9. As a player, I want one button that puts the camera back, so that I can start again.
10. As a player using a keyboard, I want to work the camera and every control without a mouse, so that I can use it too.

### Earth and light

11. As a player, I want to drag Earth under the station, so that I can be above any place.
12. As a player, I want to jump to named places, so that I can find a good view quickly.
13. As a player, I want to set the sun's height and direction, so that I get the light I want.
14. As a player, I want midday, sunrise and night buttons, so that I can set a mood in one click.
15. As a player, I want lit windows and city lights at night, so that night pictures look alive.
16. As a player in **Geostationary orbit**, I want Earth small and far away, so that the picture matches the orbit I chose.

### Stars

17. As a player, I want realistic stars by default, so that pictures look like real photos.
18. As a player, I want to turn up their brightness, so that I can have a starry sky even by day.
19. As a player, I want a coloured nebula with its own strength and colour, so that I can make an unrealistic, dramatic sky.

### What's in the picture

20. As a player, I want every module, piece of external equipment and docked spacecraft where I put it, so that the picture is of my station.
21. As a player, I want the same colours and badges as the station has zoomed out, so that I recognise my modules.
22. As a player, I want my **Mission patch** on the hull, so that the station is clearly mine.
23. As a player, I want to place a few astronauts outside and turn them, so that the picture has people and scale.
24. As a player, I want those astronauts to match the game's adult build and suits, so that they belong.

### The picture

25. As a player, I want to turn outlines on or off, so that I can choose a drawn or a more realistic look.
26. As a player, I want to hide the panel, so that I see the whole picture.
27. As a player, I want to save the picture as an image file without the panel in it, so that I can share it.

### Upkeep

28. As a player who never opens it, I want camera mode to cost me nothing, so that the game loads as fast as now.
29. As a player on a slow machine, I want camera mode to respond smoothly, or tell me it can't run, so that it never freezes the game.
30. As a designer adding a part, I want a test that fails if it has no 3D shape, so that pictures never have gaps.

## Implementation Decisions

- **3D is for pictures only.** The game stays top-down in PixiJS. Camera mode is a second, separate view that reads the same station and never writes to it. This is the case ADR 0010 said to revisit, and [ADR 0011](../adr/0011-3d-for-camera-mode-only.md) records it: the game is not moving to 3D.
- **Three.js draws it.** It adds about 150 KB compressed, measured in the test, and is downloaded only when camera mode is first opened.
- **A pure plan, then the drawing.** One pure function turns the station into a list of 3D parts: what each is, where it is, how it is turned, its colours and whether it is lit. The Three.js view draws that list. It uses the same colours, badges and outlines as the 2D look.
- **Shapes built in code**, with no model files: rounded hulls, truss lattice, panels, radiators, dishes and spacecraft. Hulls are closed; interiors are not modelled.
- **A content rule** requires a 3D shape for every module, external piece of equipment and spacecraft.
- **Earth** uses the pictures the game already has and follows the Earth detail setting.
- **The scene's settings** (camera, Earth, sun, stars, outlines, astronauts) are a small pure state, which starts from the clock and orbit. It isn't saved.
- **Pausing** goes through the game's one pause controller, so the earlier speed comes back. Camera mode can't be opened while a pop-up is waiting for an answer.
- **Offline** modules have dark windows. Fires, leaks, warnings and wear are not drawn in this first version.
- **Up to six astronauts** can be placed, in a few set poses, with the same suits as the 2D look.
- **It cleans up after itself.** Closing it frees its graphics memory, and the game view stops drawing while it is open. If 3D can't start, or its files can't be downloaded, the player gets a plain message and the game carries on.

## Testing Decisions

- **The plan is the main seam.** Tested with no browser: every part of a station appears once, in the right place and turned the right way; an Offline module is unlit; docked spacecraft point out from their ports; every content type has a shape.
- **The scene's settings** are tested as pure state: it starts from the station's real position and light, buttons set what they say, and values stay in range.
- **A browser test** opens camera mode, checks that something is drawn, changes each control and sees the picture change, saves an image, closes, and checks that the speed is back and the save is unchanged.
- **The build** is checked so that the 3D code stays out of the game's first download.
- **Speed** is measured on a laptop with integrated graphics, on the largest benchmark station.

## Out of Scope

- Playing or building in 3D.
- Interiors in 3D.
- Filters, background blur, video and a moving camera path: ideas for later.
- Sharing straight to a website or to Steam.

## Further Notes

- The test's known faults to fix in the build: blocky equipment shapes, Earth going soft close up, and a visible mirror seam in the nebula.
