import { remembered } from "./memo";
import type { PlacedModule } from "./station";

/**
 * A layout as text: each module's id, type, place and rotation. Worked out once
 * per modules list: what anything depending only on the layout can be kept by (#185).
 */
export const layoutKeyOf = remembered((modules: PlacedModule[]): string => modules.map((m) => `${m.id}:${m.type}:${m.position.x},${m.position.y}:${m.rotation}${m.formerPorts ? ":former" : ""}`).join("|"));
