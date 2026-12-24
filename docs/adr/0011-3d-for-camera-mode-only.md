# 3D is for Camera mode's pictures only

_Status: accepted (2026-12-24). [ADR 0010](0010-stay-on-the-web-stack-for-steam.md) said to revisit the engine if 3D was chosen; it was, but only for pictures._

The game stays a top-down 2D view drawn by PixiJS. **Camera mode**, where the player takes pictures of their station, is a second, separate view in Three.js that reads the same station and never writes to it. It downloads only when it's first opened.

**Why not 3D throughout:** the layout is the puzzle, and it's read best from straight above, where nothing hides a slot, port or crew member. The overlays, the schematic and every building tool are 2D, and work.

**Why not fake it in 2D:** the point of the mode is to move the camera freely, which a flat drawing can't do. A test built from two saved stations showed that Three.js can, for about 150 KB compressed.

**The cost we accept:** two renderers, and a 3D shape as well as a 2D look for every module, external piece of equipment and spacecraft, now and for each one added later.
