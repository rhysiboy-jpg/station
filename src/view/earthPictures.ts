// Earth's pictures: which each Earth detail setting uses, for the game's view (backdropView.ts) and Camera
// mode's (cameraEarth.ts), so that neither downloads one the other already has.
import dayUrl from "../assets/earth/day.jpg";
import dayLowUrl from "../assets/earth/day-low.jpg";
import nightUrl from "../assets/earth/night.jpg";
import cloudsUrl from "../assets/earth/clouds.jpg";
import cloudsLowUrl from "../assets/earth/clouds-low.jpg";
import waterUrl from "../assets/earth/water.png";

/** How finely Earth is drawn (#288), and which of its pictures are used (#319). */
export type EarthDetail = "high" | "low";

export interface EarthPicture {
  src: string;
  /** The colour that stands in for it if it won't load (#316). */
  without: number[];
}

/** Open ocean for the day's picture; no lights, cloud or glint for the others. */
const OCEAN = [12, 34, 66];
const NOTHING = [0, 0, 0];

/** Earth's pictures at this level: Low has the two big ones at half the size, a quarter of the pixels. */
export function earthPictures(detail: EarthDetail): Record<"day" | "night" | "clouds" | "water", EarthPicture> {
  const low = detail === "low";
  return {
    day: { src: low ? dayLowUrl : dayUrl, without: OCEAN },
    night: { src: nightUrl, without: NOTHING },
    clouds: { src: low ? cloudsLowUrl : cloudsUrl, without: NOTHING },
    water: { src: waterUrl, without: NOTHING },
  };
}
