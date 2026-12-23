// Networks (ADR 0003): modules sharing one resource through their connections.
import { carries, MODULE_TYPES, type Resource } from "./content";
import type { PlacedPort } from "./geometry";
import { rememberedBy, rememberedByKey } from "./memo";
import { layoutKeyOf } from "./layoutKey";
import { connectionsFor } from "./placement";
import { isOffline, offlineCutsNetworks, type ModuleId, type PlacedModule, type Station } from "./station";

export interface Network {
  resource: Resource;
  /** Members in station order. */
  moduleIds: ModuleId[];
}

const networksKept = rememberedBy<Station, Network[]>();

/**
 * What a resource's networks depend on, as text (#185): the layout, modules
 * still joining, closed Hatches for air, and offline modules where they cut
 * networks. Ticks that change none of these share the networks they found.
 */
function topologyKey(station: Station, resource: Resource): string {
  const joining = station.modules.flatMap((m) => (m.attachment ? [`${m.id}:${m.attachment.stage}`] : [])).join(",");
  const hatches = resource === "air" ? station.closedHatches.join(",") : "";
  const offline = offlineCutsNetworks(station) ? station.offline.join(",") : "";
  return `${resource}#${layoutKeyOf(station.modules)}#${joining}#${hatches}#${offline}`;
}

const networksByTopology = rememberedByKey(
  ({ station, resource }: { station: Station; resource: Resource }) => topologyKey(station, resource),
  ({ station, resource }: { station: Station; resource: Resource }) => findNetworks(station, resource),
);

/** The networks for one resource, worked out once per layout (and whatever else cuts or joins them). */
export function networksOf(station: Station, resource: Resource): Network[] {
  return networksKept(station, resource, () => networksByTopology({ station, resource }));
}

function findNetworks(station: Station, resource: Resource): Network[] {
  // On hard difficulty an offline module drops out, cutting the network in two.
  // A module still joining (campaign) belongs to no network it can't connect to yet:
  // none while docking, only air while it waits for its hook-up.
  const cut = offlineCutsNetworks(station);
  const joining = (m: PlacedModule) => m.attachment !== undefined && !(m.attachment.stage === "hook-up" && resource === "air");
  const members = station.modules.filter(
    (m) => carries(MODULE_TYPES[m.type], resource) && !(cut && isOffline(station, m.id)) && !joining(m),
  );
  const memberIds = new Set(members.map((m) => m.id));
  const neighbours = new Map<ModuleId, ModuleId[]>(members.map((m) => [m.id, []]));
  for (const { a, b } of connectionsFor(station, resource)) {
    if (memberIds.has(a.moduleId) && memberIds.has(b.moduleId)) {
      neighbours.get(a.moduleId)?.push(b.moduleId);
      neighbours.get(b.moduleId)?.push(a.moduleId);
    }
  }

  const seen = new Set<ModuleId>();
  const networks: Network[] = [];
  for (const start of members) {
    if (seen.has(start.id)) continue;
    const group = new Set<ModuleId>([start.id]);
    const queue = [start.id];
    seen.add(start.id);
    while (queue.length > 0) {
      for (const next of neighbours.get(queue.shift() as ModuleId) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          group.add(next);
          queue.push(next);
        }
      }
    }
    networks.push({ resource, moduleIds: members.filter((m) => group.has(m.id)).map((m) => m.id) });
  }
  return networks;
}

/** Resources that move through connections with a capacity. Water is pooled without limit (ADR 0003). */
export type LimitedResource = "power" | "heat" | "air";

/** One connection inside a network, with what it can carry. */
export interface ConnectionLimit {
  a: ModuleId;
  b: ModuleId;
  /** kW for power and heat; m³/s of fan exchange for air. */
  capacity: number;
  /** Where it is: the port on module a's side. */
  port: PlacedPort;
}

/** Ticks that change nothing a network depends on share it, and its limits with it (#262). */
const limitsKept = rememberedBy<Network, ConnectionLimit[]>();

/** The connections between a network's modules, in station order. Each connection is one connection. */
export function connectionLimitsOf(station: Station, network: Network, resource: LimitedResource): ConnectionLimit[] {
  return limitsKept(network, resource, () => limitsByTopology({ station, network, resource }));
}

/** A network's connection limits depend only on what its networks do, and which network: kept by those (#185). */
const limitsByTopology = rememberedByKey(
  ({ station, network, resource }: { station: Station; network: Network; resource: LimitedResource }) => `${topologyKey(station, resource)}#${network.moduleIds.join(",")}`,
  ({ station, network, resource }: { station: Station; network: Network; resource: LimitedResource }) => findConnectionLimits(station, network, resource),
  64,
);

function findConnectionLimits(station: Station, network: Network, resource: LimitedResource): ConnectionLimit[] {
  const members = new Set(network.moduleIds);
  const byId = new Map(station.modules.map((m) => [m.id, m]));
  return connectionsFor(station, resource).flatMap(({ a, b }) => {
    if (!members.has(a.moduleId) || !members.has(b.moduleId)) return [];
    const typeA = MODULE_TYPES[(byId.get(a.moduleId) as PlacedModule).type];
    const typeB = MODULE_TYPES[(byId.get(b.moduleId) as PlacedModule).type];
    const capacity = Math.min(typeA.capacity[resource], typeB.capacity[resource]);
    return [{ a: a.moduleId, b: b.moduleId, capacity, port: a.port }];
  });
}

/**
 * Pressurised modules cut off from the station's air: joined, but not on the
 * same air network as its first module, so no air reaches them (one joined
 * only through truss, say). Modules still docking aren't counted.
 */
export function cutOffFromAirOf(station: Station): ModuleId[] {
  const first = station.modules[0];
  if (!first) return [];
  const main = networksOf(station, "air").find((n) => n.moduleIds.includes(first.id));
  return station.modules
    .filter((m) => MODULE_TYPES[m.type].pressurised && m.attachment?.stage !== "docking" && !main?.moduleIds.includes(m.id))
    .map((m) => m.id);
}
