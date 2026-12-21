# Earth's pictures, and the stars

Laid on the globe behind the station in the Illustrated look (`src/view/backdropView.ts`). All are equirectangular: longitude across, latitude down.

| File | What | Source |
|---|---|---|
| `day.jpg` | Earth by day, no cloud, 8192 × 4096 (#288) | NASA Blue Marble Next Generation with topography and bathymetry, July 2004 (Reto Stöckli, NASA Earth Observatory). Public domain. |
| `night.jpg` | City lights | NASA Black Marble, via the same. Public domain. Reduced to 2048 × 1024. |
| `water.png` | Water (white) and land (black), for sun glint | Via the same. Reduced to 1024 × 512. |
| `clouds.jpg` | Cloud cover, white on black, which the shader drifts with the winds | NASA Blue Marble clouds (Reto Stöckli, NASA Goddard Space Flight Center). Public domain. Made greyscale. The shader adds finer detail at its edges in low Earth orbit (#288). |

| `stars.json` | The stars to magnitude 6.0, brightest first, four numbers each: right ascension and declination in hundredths of a degree, magnitude in tenths, and temperature in hundreds of kelvin (#290) | The Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991), via the public-domain JSON at github.com/brettonw/YaleBrightStarCatalog. |

The stars aren't a picture: `src/view/sky.ts` places each one where it is in the sky.

NASA's imagery and the star catalogue are credited in the game's Settings, and in the README.
