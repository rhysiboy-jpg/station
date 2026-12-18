# Difficulty decides whether an offline module cuts its networks

When a **Module** goes **Offline**, its own equipment and crew are out, but what happens to the **Networks** it sits on was a genuine trade-off: keep carrying resources through (failure stays local, as the design's "problems are local and recoverable" asks) or cut them (dramatic cascades, and redundant **Connections** become worth building). Rather than pick one, the station has a **Difficulty** setting. On **Standard** (the default) the offline module's hull still carries power, heat, air, water and data through to the modules beyond; on **Hard** it drops out of every network, splitting the station, and evacuating crew can't pass through it. Difficulty is a station setting, not a build change, so undo doesn't revert it, and it is saved with the station.

## Consequences

- Network formation depends on station state (`offline` plus `difficulty`), not only the layout, so networks are recomputed every tick rather than cached on layout changes.
- Batteries and water tanks in a module that is cut out keep what they hold until it recovers. On Standard an offline module's water tank stays on its network, so the crew elsewhere can still drink from it, but nothing refills it, neither the network nor the hold, until it recovers (#215).
- Further difficulty levers (failure grace period, recovery rules) can join this setting later rather than becoming separate options.

## Three levels in the campaign (decided in the campaign design session)

The campaign widens this setting to **Easy, Standard and Hard**. Easy gives more funding, cheaper and more frequent launches, no wear or debris and longer warning grace. Hard gives less funding, pricier and rarer launches, more frequent debris, shorter grace, offline modules that cut their networks, and a single save slot that is overwritten (ironman). Standard sits between, as designed. The sandbox keeps Standard and Hard as they are.

**Recovering on Hard (#215).** Cut from every network, an offline module still has to be able to recover (Pillar 4: problems are local and recoverable). Its air is its own space: once its leaks are patched it fills back up, and once its fire is out its smoke settles at a scrubber's rate, though no scrubber reaches it.

**Built (#244).** The three levels are data (`DIFFICULTIES`, rule R26), chosen at New campaign and kept by it. Tuning softened two of the levers above: Easy's launches are cheaper but no more frequent, since a window can't come oftener than a launch's transit, and Easy's worn pieces never fail while wear still builds. Easy also gained a slower public interest fade. Hard's grace is 260 ticks, against Standard's 300: at 200 to 240, with offline modules cutting their networks, every seed was lost to a leak that couldn't be patched in time.
