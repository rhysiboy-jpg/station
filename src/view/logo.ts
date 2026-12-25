// The game's logo (#356), drawn in code as fixed shapes, so it looks the same everywhere: the O is a core node seen
// from above, a hatch on each side and a warm light inside, docked by its right hatch to the R. Alone, the node is the
// game's icon. Pure: SVG as text, and no image files.

/** Its own colours, the same wherever it's shown. */
const HATCH = "#93a1b5";
const HULL = "#f4efe4";
const ROOM = "#0b1a2e";
const LIGHT = "#ffd98a";

/** RBITWRIGHT: outlines of Chakra Petch Bold (src/assets/fonts), so it doesn't wait for the font. */
const LETTERS =
  "M193.7 76.9V108H177V81.1L169.6 72.1H142.8V108H126V14.2H180.1L193.2 28.7V57.1L184.9 66.3ZM142.8 57.1H172.4L176.7 52.4V34.2L172.4 29.5H142.8ZM209.1 14.2H263.2L275.5 27.6V53.9L270.6 59.4L279.3 69V93.5L266 108H209.1ZM254.6 53.5 259 48.6V34.2L254.7 29.5H225.5V53.5ZM257.5 92.7 262.8 87V73.8L257.5 68.1H225.5V92.7ZM292.2 14.2H309V108H292.2ZM345.2 29.6H319.5V14.2H387.7V29.6H361.9V108H345.2ZM392.6 14.2H409.5L419.9 80.4H420.4L437.6 14.2H450.1L466.9 80.4H467.4L477.8 14.2H494.7L476.8 108H461.2L444.1 42.1H443.6L426.1 108H410.5ZM573.5 76.9V108H556.8V81.1L549.4 72.1H522.5V108H505.8V14.2H559.8L573 28.7V57.1L564.6 66.3ZM522.5 57.1H552.2L556.5 52.4V34.2L552.2 29.5H522.5ZM589.5 14.2H606.3V108H589.5ZM621.7 92.6V29.6L635.8 14.2H678.7L692.6 29.3V43.7H675.8V36L670.1 29.7H644.7L638.4 36.6V85.6L644.7 92.5H670.3L676.3 85.9V71.3H657.9V55.7H692.6V92.6L678.4 108H635.8ZM706.1 14.2H722.9V53.5H759.3V14.2H776.1V108H759.3V69H722.9V108H706.1ZM811.7 29.6H785.9V14.2H854.2V29.6H828.4V108H811.7Z";

/** The node, 122 across, with its right hatch from here, this long: in the logo it reaches the R. */
const node = (from: number, long: number): string =>
  `<g fill="${HATCH}"><rect x="47" y="0" width="28" height="20" rx="4"/><rect x="47" y="102" width="28" height="20" rx="4"/><rect x="0" y="47" width="20" height="28" rx="4"/><rect x="${from}" y="47" width="${long}" height="28" rx="4"/></g>` +
  `<rect x="14" y="14" width="94" height="94" rx="24" fill="${HULL}"/><rect x="33" y="33" width="56" height="56" rx="12" fill="${ROOM}"/><circle cx="61" cy="61" r="14" fill="${LIGHT}"/>`;

/** The whole logo, as SVG that fills whatever holds it. */
export const logoSvg = (): string => `<svg viewBox="0 0 855 122" role="img" aria-label="Orbitwright">${node(100, 28)}<path fill="${HULL}" d="${LETTERS}"/></svg>`;

/** The node alone: the game's icon. */
export const iconSvg = (): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 122 122">${node(102, 20)}</svg>`;
