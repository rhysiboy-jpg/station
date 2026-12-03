# Air is held per module and mixed by fans, unlike the other networks

[ADR 0003](0003-shared-networks-not-routed-conduits.md) makes each **Resource** a shared pool across its **Network**. Air is the exception: each **Pressurised** module keeps its own O2 and CO2, crew breathe from the module they are in, the oxygen generator / CO2 scrubber works on its own module's air, and fans swap a fixed volume across each connection between pressurised modules every tick (about 0.07 m³/s, roughly an ISS intermodule fan). We chose this so placement inside the pressurised part of the station matters: a crowded habitat several modules from the scrubber has worse air than one next to it. Water stays pooled per network, because water moves through pipes and tanks rather than open hatches.

## Consequences

- Air readings and future air **Warnings** are per module, not per network.
- Connection bottlenecks (#9) can later scale the fan exchange per connection rather than cap a pooled flow.

## Amendment (2026-12-03): hatches

From chapter 3 ([#154](https://github.com/rhysiboy-jpg/station/issues/154)), the player can close a **Hatch**. A closed hatch takes its **Connection** out of the air exchange: fans stop across it, and crew can't pass it. Power, heat and data still pass, through the cables and pipes in the hatch frame, so [ADR 0003](0003-shared-networks-not-routed-conduits.md)'s other networks are untouched. Air now also carries **Air pressure** ([#155](https://github.com/rhysiboy-jpg/station/issues/155)), which fans even out across open hatches as they mix O2 and CO2. Closing a hatch seals off the side the player clicked beside; crew there move out through it first, and it won't close if they'd have nowhere to go.
