/**
 * The one escape for HTML the UI builds from strings (#226). Anything the code didn't write
 * itself (a contract title from a save, a news line, a reason) goes through esc() before it
 * lands in markup, and every attribute that carries words does too.
 */
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(text: string | number | null | undefined): string {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c] as string);
}
