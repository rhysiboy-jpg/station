// The game's logo (#422), drawn in code as fixed shapes, so it looks the same everywhere: EARTHSTAR stands on Earth's
// glowing edge, and a small station is the crossbar of its last A: a lit module, a solar panel on each side, and a glint
// of light above and below. The same station over Earth's edge is the game's icon. Pure: SVG as text, and no image files.

/** Its own colours, the same wherever it's shown. */
const TRUSS = "#93a1b5";
const HULL = "#f4efe4";
const ROOM = "#0b1a2e";
const LIGHT = "#ffd98a";
const PANEL = "#4f86d9";
const AIR = "#5aa9e6";
const EDGE = "#9fd2ff";

/** EARTHST and R, each with where it starts: outlines of Chakra Petch Bold (src/assets/fonts), so they don't wait for the font. */
const LETTERS: [number, string][] = [
  [0, "M0 14.2H67.8V29.6H18.2V53.3H63.9V68.5H18.2V92.6H67.8V108H0Z"],
  [73.8, "M34.3 14.2H50.9L85.2 108H66.7L59.1 87.2H26.1L18.5 108H0ZM55.1 72.2 42.6 36.6H42.3L30.3 72.2Z"],
  [170, "M73.7 76.9V108H55.5V81.1L47.4 72.1H18.2V108H0V14.2H58.8L73.2 28.7V57.1L64.1 66.3ZM18.2 57.1H50.5L55.2 52.4V34.2L50.5 29.5H18.2Z"],
  [248.7, "M28 29.6H0V14.2H74.2V29.6H46.2V108H28Z"],
  [333.9, "M0 14.2H18.2V53.5H57.9V14.2H76.1V108H57.9V69H18.2V108H0Z"],
  [424, "M0 93.5V80.1H18V88L22.4 92.5H50.1L54.7 87.9V72.4L50.2 67.9H14.7L0.3 53.5V28.7L14.7 14.2H57.1L71.6 28.7V42.2H53.6V34.2L49.2 29.7H22.6L18.2 34.2V48L22.6 52.4H58.2L72.6 66.9V93.3L57.9 108H14.5Z"],
  [502.6, "M28 29.6H0V14.2H74.2V29.6H46.2V108H28Z"],
  [673, "M73.7 76.9V108H55.5V81.1L47.4 72.1H18.2V108H0V14.2H58.8L73.2 28.7V57.1L64.1 66.3ZM18.2 57.1H50.5L55.2 52.4V34.2L50.5 29.5H18.2Z"],
];
/** The last A without its crossbar, which the station is. */
const OPEN_A = "M34.3 14.2H50.9L85.2 108H66.7L42.6 36.6H42.3L18.5 108H0Z";
const OPEN_A_AT = 574.8;
/** The middle of the station in it. */
const STATION = { x: OPEN_A_AT + 42.6, y: 74 };
/** Where the word ends, and how far Earth's edge runs on past it either side. */
const END = 746.7;
const PAST = 30;
/** Earth's edge: a circle this big, with its top here. */
const EARTH = { top: 107, radius: 5817 };

const glints = `<path d="M-5.5 0L0 -33L5.5 0L0 33Z" fill="${LIGHT}"/>`;
const panel = (x: number): string => `<rect x="${x}" y="-8.5" width="17" height="17" rx="1" fill="${PANEL}"/><path d="M${x + 8.5} -8.5V8.5M${x} 0H${x + 17}" stroke="${ROOM}" stroke-width="1.1"/>`;
/** The station, drawn round 0, 0 and 64 across. */
const station =
  `${glints}<path d="M-30 0H30" stroke="${TRUSS}" stroke-width="3.2"/>${panel(-32)}${panel(15)}` +
  `<rect x="-10.5" y="-10.5" width="21" height="21" rx="5.25" fill="${HULL}"/><rect x="-6.5" y="-6.5" width="13" height="13" rx="2.9" fill="${ROOM}"/><circle r="3.8" fill="${LIGHT}"/>`;
/** What's cut out of the A round the station, so that it stands clear. */
const clearance = '<path d="M-60 -11.5H60V11.5H-60ZM-12 0L0 -48L12 0L0 48Z"/><rect x="-14" y="-14" width="28" height="28" rx="7"/>';

/** Left to right along Earth's edge, which fades away at both ends. */
const fade = (id: string, colour: string, solid: number): string =>
  `<linearGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="0"/><stop offset="${solid}" stop-color="${colour}"/><stop offset="${1 - solid}" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient>`;

/** The whole logo, as SVG that fills whatever holds it. The word starts `PAST` in from its left and ends as far from its right. */
export function logoSvg(): string {
  const wide = END + 2 * PAST;
  const middle = END / 2;
  const edge = `M${-PAST} 121A${EARTH.radius} ${EARTH.radius} 0 0 1 ${END + PAST} 121`;
  const glow = [0.55, 0.3, 0.11, 0].map((opacity, i) => `<stop offset="${(1 - (i * 13) / EARTH.radius).toFixed(5)}" stop-color="${AIR}" stop-opacity="${opacity}"/>`).reverse();
  return (
    `<svg viewBox="${-PAST} 8 ${wide} 142" role="img" aria-label="Earthstar"><defs>` +
    `<radialGradient id="logo-glow" gradientUnits="userSpaceOnUse" cx="${middle}" cy="${EARTH.top + EARTH.radius}" r="${EARTH.radius}">${glow.join("")}</radialGradient>` +
    `${fade("logo-edge", EDGE, 0.15)}${fade("logo-ends", "#fff", 0.18)}` +
    `<mask id="logo-fade" maskUnits="userSpaceOnUse" x="${-PAST}" y="90" width="${wide}" height="70"><rect x="${-PAST}" y="90" width="${wide}" height="70" fill="url(#logo-ends)"/></mask>` +
    // The letters end a little above Earth's edge, following it.
    `<clipPath id="logo-stand"><path d="M-5 0H${END + 5}V107.5Q${middle} 95 -5 107.5Z"/></clipPath>` +
    `<mask id="logo-clear" maskUnits="userSpaceOnUse" x="${OPEN_A_AT - 20}" y="0" width="130" height="140"><rect x="${OPEN_A_AT - 20}" width="130" height="140" fill="#fff"/><g transform="translate(${STATION.x} ${STATION.y})">${clearance}</g></mask></defs>` +
    `<path d="${edge}V160H${-PAST}Z" fill="url(#logo-glow)" mask="url(#logo-fade)"/><path d="${edge}" fill="none" stroke="url(#logo-edge)" stroke-width="3"/>` +
    `<g clip-path="url(#logo-stand)" fill="${HULL}">${LETTERS.map(([x, d]) => `<path transform="translate(${x})" d="${d}"/>`).join("")}<g mask="url(#logo-clear)"><path transform="translate(${OPEN_A_AT})" d="${OPEN_A}"/></g></g>` +
    `<g transform="translate(${STATION.x} ${STATION.y})">${station}</g></svg>`
  );
}

/** As small as a browser tab's, its fine lines would blur: bigger panels, and a module that is only its light. */
const plainStation = `<path d="M-50 0H50" stroke="${TRUSS}" stroke-width="8"/><rect x="-54" y="-19" width="30" height="38" fill="${PANEL}"/><rect x="24" y="-19" width="30" height="38" fill="${PANEL}"/><rect x="-18" y="-23" width="36" height="46" rx="6" fill="${HULL}"/><rect x="-8" y="-12" width="16" height="24" fill="${LIGHT}"/>`;

const ground = (edge: string): string => `<path d="${edge}" fill="${EDGE}"/>`;
const square = `<rect width="122" height="122" rx="26" fill="${ROOM}"/>`;
const full = `${ground("M0 104Q61 82 122 104V110Q61 89 0 110Z")}<g transform="translate(61 50) scale(1.5)">${station}</g>`;
const plain = `${ground("M4 102Q61 82 118 102V112Q61 94 4 112Z")}<g transform="translate(61 50)">${plainStation}</g>`;
/** Up to this many pixels across, the icon is the plain one. */
const SMALL = 40;
const icon = (inside: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 122 122">${inside}</svg>`;

/** The station over Earth's edge: the game's icon. It's drawn more plainly when it's shown small. */
export const iconSvg = (): string =>
  icon(`<style>.small{display:none}@media (max-width:${SMALL}px){.small{display:inline}.large{display:none}}</style>${square}<g class="large">${full}</g><g class="small">${plain}</g>`);

/** The icon as it is at one size, for the Windows program, which holds a picture of it at each. */
export const iconSvgAt = (size: number): string => icon(square + (size <= SMALL ? plain : full));
