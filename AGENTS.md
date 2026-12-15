# Working on EchoRift

Start with the [guide](README.md#design-guide). Read [Vision](VISION.md), [Gameplay](GAMEPLAY.md), [Architecture](ARCHITECTURE.md) and [Roadmap](ROADMAP.md). For presentation work consult [Visuals](VISUALS.md) and [Sound](SOUND.md). Four Corners stays silent. Height starts on. Turning it off locks shots to ball height.

- Use Iris for the membrane the player moves. Preserve the existing shield, guard and lens identifiers unless a change requires a rename. A breach means dormancy for this round. All shells regrow on reset.
- Separate shipped behavior, visual prototypes and proposals. Check the working revision before assuming a visual feature is present. A design note does not authorize implementation of a later experiment.
- Keep the center of the view clear, the floor reflection legible and openings aligned with damage sectors. Derive light and future sound from shared simulation state and confirmed events.
- Keep the held orb outside the movable shield, beyond the translucent hemispherical dome. Preserve the planar comparison mode. Use the charge table in GAMEPLAY.md.
- Test shield occupancy during charge, tile gaps, bank cues, and charge timing across pause and resume.
- Keep Four Corners playable in silence. Introduce audio in The Hunt. Preserve the ability to drive visuals and audio independently.
- Derive visible walls and collisions from the same geometry. Test straight, shallow and corner impacts, edge glow on both sides, and cue removal on entry or deflection.
- Inspect existing files and changes before editing. Preserve collaborators' work.
- Keep each experiment independently playable. Defer multiplayer, native apps and VR until requested.
- Favor small TypeScript modules and original procedural visuals and sounds. Keep simulation independent of rendering and sound.
- Preserve one-handed portrait play and Mac testing. Keep recenter and mute controls separate from gameplay touches.
- Keep tuning values together. Document angular units and test wraparound, especially 359° to 1°. When catches exist, test early release, simultaneous arrivals, occupied shields and cancellation.
- On initial setup, document the chosen package manager, development and build commands. Commit the matching lockfile. Keep credentials out of the repository.
- Run available build, type checks and relevant tests. Report actual results separately from untested phone behavior. Include a short playtest anyone can repeat.
- Update the relevant design document when a playtest changes a rule. Label experiments as proposals until tested.
