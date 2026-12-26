// How well the page's words stand out from what's really behind them (#363): Earth, a picture or a panel.
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

type Rgb = readonly [number, number, number];

/** Relative luminance and contrast, as the Web Content Accessibility Guidelines define them. */
const luminance = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export interface Words {
  words: string;
  /** Contrast with the pixel behind them they stand out from least. */
  contrast: number;
  /** What the guidelines ask for (AA): less for large words. */
  needs: number;
  /** How tall the letters are set, in pixels. */
  size: number;
  /** A key hint or a badge, which may be smaller than what's read. */
  label: boolean;
}

/** Every piece of text in sight in this part of the page, what turned off aside, the hardest to read first. */
export async function wordsIn(page: Page, within: string): Promise<Words[]> {
  const found = await page.evaluate((within) => {
    const holds = (el: Element): DOMRect => {
      let box = new DOMRect(0, 0, innerWidth, innerHeight);
      for (let e: Element | null = el; e; e = e.parentElement) {
        if (getComputedStyle(e).overflow === "visible") continue;
        const r = e.getBoundingClientRect();
        const [x, y] = [Math.max(box.left, r.left), Math.max(box.top, r.top)];
        box = new DOMRect(x, y, Math.max(0, Math.min(box.right, r.right) - x), Math.max(0, Math.min(box.bottom, r.bottom) - y));
      }
      return box;
    };
    const texts: { words: string; colour: string; opacity: number; size: number; label: boolean; weight: number; box: [number, number, number, number] }[] = [];
    const add = (el: Element, words: string, rects: Iterable<DOMRect>) => {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest(":disabled, .unavailable")) return;
      const style = getComputedStyle(el);
      let opacity = 1;
      for (let e: Element | null = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const seen = holds(el);
      for (const r of rects) {
        const [left, top] = [Math.max(r.left, seen.left), Math.max(r.top, seen.top)];
        const [right, bottom] = [Math.min(r.right, seen.right), Math.min(r.bottom, seen.bottom)];
        if (right - left < 4 || bottom - top < 4) continue;
        texts.push({ words: words.trim().replace(/\s+/g, " ").slice(0, 60), colour: style.color, opacity, size: parseFloat(style.fontSize), label: !!el.closest("kbd, .tool-badge"), weight: Number(style.fontWeight), box: [left, top, right, bottom] });
      }
    };
    for (const root of document.querySelectorAll(within)) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        if (!node.textContent!.trim() || node.parentElement!.closest("option, script, style")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        add(node.parentElement!, node.textContent!, range.getClientRects());
      }
      for (const field of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[type=text], input:not([type]), select")) add(field, field.value, [field.getBoundingClientRect()]);
    }
    return texts;
  }, within);
  // The same moment without its words: what's behind them.
  const hide = await page.addStyleTag({ content: "*, ::placeholder, ::selection { color: transparent !important; caret-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }" });
  const behind = PNG.sync.read(await page.screenshot());
  await hide.evaluate((el) => (el as unknown as HTMLElement).remove());

  return found
    .map(({ words, colour, opacity, size, label, weight, box: [left, top, right, bottom] }): Words => {
      const [r = 0, g = 0, b = 0, a = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
      let least = Infinity;
      for (let y = Math.ceil(top) + 1; y < Math.floor(bottom) - 1; y++) {
        for (let x = Math.ceil(left) + 1; x < Math.floor(right) - 1; x++) {
          const i = (y * behind.width + x) * 4;
          const back: Rgb = [behind.data[i]!, behind.data[i + 1]!, behind.data[i + 2]!];
          const mix = (over: number, under: number) => under + (over - under) * a * opacity;
          least = Math.min(least, contrast(luminance([mix(r, back[0]), mix(g, back[1]), mix(b, back[2])]), luminance(back)));
        }
      }
      return { words, contrast: Math.round(least * 100) / 100, needs: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5, size, label };
    })
    .sort((x, y) => x.contrast / x.needs - y.contrast / y.needs);
}
