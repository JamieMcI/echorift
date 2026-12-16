# One world, several views

A catch has one position, one time and one outcome. Rendering, sound and optional haptics can express it independently. The game must still resolve the same rally with any of them absent.

## Current browser prototype

Vite, TypeScript and Three.js run in a portrait browser. The Mac is the fast iteration path. The phone is the test of one-handed play. The phone acts as a window using orientation sensors, with no camera feed.

| Responsibility | Entry point | Owns |
| --- | --- | --- |
| Browser | [main.ts](src/main.ts) | Start, permissions, round controls, cancellation, visibility and frame loop |
| Input | [look.ts](src/input/look.ts), [catch.ts](src/input/catch.ts) | Calibrated pose or drag, arming, grip and release |
| Time | [clock.ts](src/sim/clock.ts), [tuning.ts](src/tuning.ts) | Fixed 1/60 s steps, bounded frame catch-up and shared measurements |
| Court geometry | [court.ts](src/sim/court.ts) | Perimeter, seats, shield limits, sector boundaries and held ball position |
| Contact queries | [contacts.ts](src/sim/contacts.ts) | Wall and dome intersections, bounce response and one-bank predictions |
| Rules | [fourCorners.ts](src/sim/fourCorners.ts), [charge.ts](src/sim/charge.ts) | Bot decisions, serves, catches, charge, collision order, damage and winner |
| Presentation | [scene.ts](src/render/scene.ts), [fourCornersView.ts](src/render/fourCornersView.ts) | Camera, court, domes, Iris and orb visuals. DOM edge cues are applied by the browser layer |

### Coordinates and contacts

World units are meters and seconds. Y points up. World heading zero faces negative Z. Positive degrees turn right. The horizontal direction is (sin h, −cos h) in XZ after converting to radians. Wrap headings to [0°, 360°). Use the shortest signed difference across north.

Keep calibrated sensor pitch and accumulated drag in input degrees. Map upward input once per frame with [courtPitch](src/input/aim.ts). Pass that same world pitch to simulation, cues and the camera. The camera uses roll-free heading and pitch on both devices. Bots already aim in world degrees.

The simulation and between-step preview both use `localPose` for Blue’s aim. Rendering and launch both use `heldPose` for the ball’s center. The soft fold against the floor remains visual. Contact queries read the supplied match, and prediction advances only a temporary copy of a ball.

The player's 000° means facing down Blue's diagonal. Compose the seat heading with the calibrated local orientation for the camera and future listener. Recenter takes the latest raw sensor sample as the new neutral heading and pitch, before camera limits and upward gain. The world stays fixed. The 45° horizontal field of view gives a vertical field based on stage aspect. The current cue helper estimates vertical coverage at 9:16. Compare it with the rendered frustum on other aspect ratios.

[Inhale](src/sim/inhale.ts) sums each empty Iris’s directional pull before the swept contacts of a fixed step. Project out the component parallel to the velocity and normalize back to the incoming speed. Edge cues and bots forecast a straight segment and one possible bank from the latest velocity. Predictions update as the ball curves and assume no further steering.

The shared perimeter defines both walls and contact planes. Sweep the ball to the earliest valid contact, resolve it and consume the remaining step. Height selects spatial or planar flight. A free Iris can intercept before the dome. A held Iris cannot. The [charge curve](GAMEPLAY.md#charging-a-throw) uses stored incoming speed and simulation time. Visual growth leaves collision size unchanged.

The predictor checks the first defensive contact directly or after one bank. It selects one earliest threat for a seat. A prediction can change after a save. Never emit a real contact sound from a prediction.

### Browser lifecycle

Request orientation on Start. Support mouse lock, drag and an independent catch control. Cancel the press on pointer cancellation or hiding. Pause hidden play, clear accumulated frame time and preserve elapsed simulation time. An interrupted catch needs a new grip before release. Reset creates a new round. The controls, ball meshes and both reflection shaders share MAX_BALLS from tuning.ts. Recenter leaves the rally alone.

## Shared state and events

**Living fortress.** [Life responses](src/render/life.ts) read the most recent block and break times by sector, the breach time and the round clock. These bounded maps reset with the round. The broken set and active flag remain authoritative during withdrawal. After the last breach the view gets up to 1.15 seconds of additional time on visible frames for the final fold. The rally stays frozen.

**Proposed extension for The Hunt.** Keep authoritative game state small. Derive a read-only description of each seed and Iris for presentation. Both the [visual](VISUALS.md) and [sound](SOUND.md) layers can consume it without importing one another.

| Read from the match | Derive once for presentation |
| --- | --- |
| Seat, elapsed time, active state | Breath phase with a stable seat offset, rest or dormancy |
| Broken sector IDs | Openings, remaining coverage and an optional change in pulse. No new health meter |
| Predicted contact and time remaining | Threat direction, affected sector and urgency |
| Iris aim, pitch, held ball, capture time and speed | Held world position, charge ratio, actual capped launch speed and optional strain |
| Recent confirmed events | Short response envelopes for recoil, relief, withdrawal and regrowth |

The [shared breath phase](src/breath.ts) uses seat and elapsed simulation time. Seed, filaments and scales sample it with different delays. Future sound can use the same function. Keep the phase continuous when vulnerability changes. Avoid separate timers in a shader and an audio oscillator that gradually fall out of step.

### A proposed event stream

The existing latest-impact value can be overwritten by a second contact. The visual prototype also keeps short-lived bank records. Neither is a complete history. Before adding audio, publish ordered events from the fixed-step simulation and let each consumer track its own read position.

- Give every event a round ID, sequence number, simulation time and kind. Include the ball ID, seat, sector, surface, world contact point, normal and speed only when meaningful.
- Start with round start, serve, bank, block, catch, release, scale loss, dormancy and round end. Use round start for regrowth. A catch should not also sound like a block.
- Preserve both contacts when two balls arrive in one step. Resolve ties in simulation order. Publish only once even if the renderer draws multiple frames between ticks.
- Keep continuous motion in snapshots. Use stable IDs across free, held and released states. Retire events after consumers have advanced. Bound retention for muted or absent consumers.
- Reset invalidates old round IDs, scheduled sounds and effects. Pause freezes charge and breath. Resume from the current snapshot without replaying missed contacts. If an end-of-round fade continues, use a bounded presentation clock while the winning state stays frozen.

Test with two simultaneous banks, a block and a break in one frame, a held ball through tab hiding, and a reset during a pending release. Compare outcomes at different render rates with audio on, muted and absent.

## Later clients

For The Duel, send timestamped aim and button transitions to a room server. Resolve contacts in one authoritative simulation. Show local aim immediately and reconcile delayed catches. A human or bot should occupy the same seat interface. Head-tracked audio, native apps and Quest views are later clients of the same model. Keep the browser sufficient for the next experiment.
