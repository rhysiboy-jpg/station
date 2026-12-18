# Crew carry a record each, but don't walk

Until chapter 6 the **Station** knows its crew only as a count per **Module** plus a station-wide count of **Crew roles**. **Fatigue** is per crew member: each counts their own **Orbits** aboard, and a **Crew rotation** sends home the people the player picks. So from chapter 6 each crew member carries a record (an id, a role and the orbit they arrived), and still occupies a place in a module rather than a position on the grid. Walking crew stay deferred.

## Considered options

- **One station-wide Fatigue number**: no change to crew, but a rotation that swaps two of six crew would either clear everyone or no one, so choosing whom to send home would mean nothing.
- **Fatigue per module**: still counts, but crew move between modules, so the number would belong to rooms rather than people.
- **Individual walking crew**: the record plus positions and paths; far more simulation and UI than Fatigue needs, and still deferred.

## Consequences

The save format changes: crew counts and role counts become derived from the records, and older saves are read by giving each existing crew member a fresh record.
