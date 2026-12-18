# Crew carry a record each, but don't walk

Until chapter 6 the **Station** knows its crew only as a count per **Module** plus a station-wide count of **Crew roles**. **Fatigue** is per crew member: each counts their own **Orbits** aboard, and a **Crew rotation** sends home the people the player picks. So in the campaign each crew member carries a record (an id, a role once roles run, and when they came aboard) and a place in a module, never a position on the grid. Walking crew stay deferred.

The records follow the counts rather than replace them (#235). Every system that moves crew (moves, evacuation, shelter, hatches, docking, rotations) still moves a module's headcount and scientists, as the sandbox does; after each command and each tick the records are put back in line with those counts, keeping who was where, moving the longest aboard first when a module has too many, giving newcomers a fresh record and dropping the records of crew who have left. Only where a particular person matters does a system name records: a rotation sends home the people the player chose.

## Considered options

- **One station-wide Fatigue number**: no change to crew, but a rotation that swaps two of six crew would either clear everyone or no one, so choosing whom to send home would mean nothing.
- **Fatigue per module**: still counts, but crew move between modules, so the number would belong to rooms rather than people.
- **Records as the only truth, with counts derived from them**: the cleaner model, but every one of the sixty-odd places that moves crew would have to pick people, the sandbox would need records it has no use for, and a slip anywhere would change play. Keeping counts in charge means the change can't alter play, and it follows the pattern crew roles already use.
- **Individual walking crew**: the record plus positions and paths; far more simulation and UI than Fatigue needs, and still deferred.

## Consequences

- Which person moves when the player moves "a crew member" (or an engineer) is chosen for them: the longest aboard in that module. If players want to move a named person, that's a later change to the move command, not to the model.
- Saves keep the records; older saves give each crew member a fresh record on loading.
