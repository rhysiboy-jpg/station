# Earth's pictures, and the stars

Laid on the globe behind the station in the Illustrated look (`src/view/backdropView.ts`). All are equirectangular: longitude across, latitude down.

| File | What | Source |
|---|---|---|
| `day.jpg` | Earth by day, no cloud, 8192 × 4096 (#288) | NASA Blue Marble Next Generation with topography and bathymetry, July 2004 (Reto Stöckli, NASA Earth Observatory). Public domain. |
| `night.jpg` | City lights | NASA Black Marble, via the same. Public domain. Reduced to 2048 × 1024. |
| `water.png` | Water (white) and land (black), for sun glint | Via the same. Reduced to 1024 × 512. |
| `clouds.jpg` | Cloud cover, white on black, 8192 × 4096, which the shader drifts with the winds and shades | Solar System Scope's 8K Earth clouds, based on NASA imagery, via Wikimedia Commons. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): it must be credited. Changed: made greyscale and compressed, from 11.6 MB to 7.2 MB. |
| `day-low.jpg`, `clouds-low.jpg` | `day.jpg` and `clouds.jpg` at half the size, 4096 × 2048, for Low Earth detail (#319) | The same, with the same credits. |
| `stars.json` | The stars to magnitude 6.0, brightest first, four numbers each: right ascension and declination in hundredths of a degree, magnitude in tenths, and temperature in hundreds of kelvin (#290) | The Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991), via the public-domain JSON at github.com/brettonw/YaleBrightStarCatalog. |

The stars aren't a picture: `src/view/sky.ts` places each one where it is in the sky.

NASA's imagery, Solar System Scope's clouds and the star catalogue are credited on the game's Credits screen, and in the README.
