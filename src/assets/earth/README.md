# Earth's pictures

Laid on the globe behind the station in the Illustrated look (`src/view/backdropView.ts`). All are equirectangular: longitude across, latitude down.

| File | What | Source |
|---|---|---|
| `day.jpg` | Earth by day, no cloud | NASA Blue Marble, via the [three-globe](https://github.com/vasturiano/three-globe) examples. Public domain. |
| `night.jpg` | City lights | NASA Black Marble, via the same. Public domain. Reduced to 2048 × 1024. |
| `water.png` | Water (white) and land (black), for sun glint | Via the same. Reduced to 1024 × 512. |
| `clouds-a.jpg`, `clouds-b.jpg` | Cloud cover: two different days of the same climate, which the shader drifts with the winds and crossfades | Made by `clouds.py` (run it from this folder; it reads `water.png`). |

NASA's imagery is credited in the game's Settings, and in the README.
