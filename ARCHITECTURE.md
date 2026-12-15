# Proposed architecture

## Four Corners

The mode uses a separate planar simulation and scene, with the same input adapters, clock, charge curve and edge cue renderer as Fortress practice. The camera is at Blue's corner and rotates phone or mouse aim into that corner's frame.

The court polygon supplies the visual perimeter and swept wall contacts. Each corner has a seat-relative aim, tiles, held orb and elimination state. The planar collision model resolves shield and dome contacts before the wall if they happen earlier. Bot decisions use bounded turn speed, a short reaction window and an aim offset. The local prototype assigns Blue to the human and the other seats to bots.

Material and light cues carry depth. The near dome has low-opacity glass, rivals have shaded plates, and a soft floor pool tracks each orb. The tile warning comes from a predicted dome contact. Charge warmth and contact light use the simulation clock.

Start with Vite, TypeScript and Three.js in a portrait browser. Keep Experiments 2 and 3 silent. Add Web Audio in Experiment 4, The Hunt. Use an HTTPS preview for phones and local development on Mac. No camera feed is needed.

## One world, several views

- **Input** converts orientation or pointer drag into aim. Use a quaternion corrected for screen orientation. Capture a neutral pose on entry. Recenter by changing the input offset, leaving the world intact.
- **Simulation** owns positions, velocities, shield state and contact events. Use stable object IDs. Keep logic independent of the DOM, Three.js and audio. For rallies, use fixed time steps and check for crossings between steps so fast balls cannot skip the shield.
- **Rendering** reads world state each frame. Use Y up and forward along negative Z. Define positive heading toward the right. Convert horizontal field of view to vertical for the camera using the current aspect ratio. Wrap heading differences across the 0° boundary.
- **Audio** gives each ball a persistent spatial source using HRTF panning. Update from the same positions as graphics, including offscreen objects. Ramp gain on transitions and provide mute. Phone direction approximates head direction. Turning only the wrist will shift the apparent sound field. Test this explicitly.
- **Networking later** sends timestamped aim and button transitions to a room server over WebSockets. Let the server resolve contacts and broadcast snapshots. Show local aim immediately. Test delayed catches before adding more players.

## Court and cues

Define the court once in world coordinates. Generate wall meshes, rails, floor seams and collision planes from those dimensions. Keep the camera independent of the court. Recenter changes the view without changing the rebound.

For each simulation step, sweep the ball center to the earliest wall contact, allowing for radius. Advance to contact, reflect the velocity component perpendicular to that face, then use the remaining time. At a simultaneous rectangular corner hit, reverse both horizontal components once. Emit one impact event with position, surface and ball ID. Use it for the flash now and spatial sound later.

For each free ball, project its current path to the next wall or defensive arc, whichever comes first. If it reaches the defense first, use time to that crossing for urgency. Recompute on each tick. Select the edge by signed wrapped bearing relative to camera yaw. Check horizontal visibility using the actual field of view. Smooth the transition at the frame edge and keep the previous side near directly behind to avoid flicker. Reduce to the earliest threat per side. Draw the glow in screen space independently of wall lighting.

## Experiment 2B implementation

- **Modes.** Share one simulation. Planar mode constrains flight and aim to the horizontal plane. In 3D use yaw and pitch, including vertical drag on Mac. Add floor and ceiling to the same swept collision solver. Reverse all contacted normal components at a corner. No gravity.
- **Dome.** Use concentric radii centered on the player. Resolve inbound crossings in time order. Test shield coverage by angular distance from aim at the outer shell, then map the inner shell intersection to a stable tile ID. An occupied shield skips interception. Consume a ball on tile damage and let a later hit through a gap register a breach.
- **Capture.** Store incoming speed and simulation time at contact. Sample the [charge curve](GAMEPLAY.md#charging-a-throw) on release. Freeze elapsed charge while paused. Keep visual growth separate from collision radius. Offset the held center outward enough to clear the shield even at maximum size. Spawn the outgoing ball clear of the shield along aim. Cap successive charged returns at a tunable absolute speed for playtesting.
- **3D glow.** Replace yaw-only cues in 3D. Predict the next dome crossing before a wall hit. Project the threatening ball into camera space and use both view angles to choose the nearest edge or corner toward it. Handle behind-camera bearings without mirroring. Keep independent threats visible and re-evaluate after rebounds.

## Browser lifecycle

Offer a Start button. Request orientation permission where required directly from that gesture. Once audio exists, unlock it in the same gesture before awaiting permission. Provide drag controls when sensors are absent, denied or silent. Separate drag and catch inputs in fallback mode, for example drag plus Space on Mac or a dedicated hold pad on touch.

On pointer cancellation or tab hiding, clear pressed state and pause solo play. Resume a held ball with an explicit re-grip so interruption cannot fire a shot. Reset elapsed time on return. Treat haptics as optional.

Keep native head tracking, audio-only play and Quest rendering as possible future clients. Build only the browser path first.
