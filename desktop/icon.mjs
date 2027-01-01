// The Windows program's icon, made from the one drawn in code (src/view/logo.ts) each time it's built, so there's no image file to keep.
import { Resvg } from "@resvg/resvg-js";

/** The sizes Windows shows a program's icon at, in pixels. */
export const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

/** An .ico file: a list of pictures, then the pictures. `draw` gives the SVG for a size. */
export function icoOf(draw, sizes = SIZES) {
  const pictures = sizes.map((size) => new Resvg(draw(size), { fitTo: { mode: "width", value: size } }).render().asPng());
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); // An icon, not a cursor.
  head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  pictures.forEach((picture, i) => {
    const entry = 6 + 16 * i;
    // 256 is written as 0.
    head.writeUInt8(sizes[i] % 256, entry);
    head.writeUInt8(sizes[i] % 256, entry + 1);
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(picture.length, entry + 8);
    head.writeUInt32LE(at, entry + 12);
    at += picture.length;
  });
  return Buffer.concat([head, ...pictures]);
}
