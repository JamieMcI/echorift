# EchoRift experiments

Follow the question that needs a playtest. A concept image describes a direction. A working prototype shows what can run. An observed result tells us what to keep.

## 1. The Window

**Demonstrated.** The phone can feel like a moving window onto a persistent place. Keep the world stationary through turns and recentering. Keep a Mac fallback for quick iteration.

## 2. The Catch

**Carried forward.** A block preserves speed and availability. A catch buys aim at the cost of an occupied Iris. Preserve the [paired arrival test](GAMEPLAY.md#first-playtest) as charge timing evolves.

## 2B. The Fortress

**Retired as a separate mode.** The rectangular court and two-dome drill gave us the hemispherical defense, the orb held outside the shield and warnings before impact. Their useful parts live in Four Corners.

## 3. Four Corners

**Playable and silent.** One human and three bots share a clipped square. Start with Height on. Use flat flight as a comparison. Can a player identify all three rivals, choose a bank and sometimes let an easy catch go to keep the Iris free?

### Observations to preserve

- Local illumination before a strike helped the player find the endangered tile. A dense foreground lattice got in the way.
- A fireball's reflection gave an unexpected way to follow its horizontal position. Keep it readable through charge and high banks.
- A regular star grid distracted from flight. A localized honeycomb at a bank and a slowly drifting sky worked better.
- Looking beyond the court exposed an empty drop. The [plateau prototype](VISUALS.md#the-visual-prototype) grounds the arena and gives the rear view landmarks.
- The first illuminated armor pass improved the surface. The open question is whether the player feels protective of the life inside it.

### Silent trial — the living fortress

**Living Seed pass implemented for playtesting.** Start with one rival at normal phone size. Compare the existing faceted core with the seed, branching supports and overlapping scales. Show one intact sector, then the same angle after it breaks. Can a new player point to the vulnerable opening and describe what they are protecting?

1. Keep the nine sector IDs and existing collision boundaries. Share the breath phase as described in [Architecture](ARCHITECTURE.md#shared-state-and-events). Test the view from inside Blue as well as across the court.
2. **Phase 3 implemented for playtesting.** Watch Amber unfold on reset and follow a breath from the seed into its scales. Block the first serve and watch for a return of blue light down the branches. With two balls in play, can you follow the second through the pulse?
3. Let a sector break. Check that its neighbors recoil and that you can still pick out the opening. Watch the final losing seed settle even after the winner appears. Reset during a fold and check for any lingering flash.

### Silent trial — the Iris

**Implemented for playtesting.** Compare the [Iris responses](VISUALS.md#the-iris-trial) on the opening serve. Reset between attempts.

1. Press just before impact and confirm a block. Reset and press early enough to see the rim pulse, then catch and release quickly. Can you judge the smaller rim while turning?
2. Hold for two seconds. Can you track the second ball by its reflection or edge warning?
3. Hold for five seconds with two balls in play. Can you see the free ball moving through the tissue even as its path gets harder to judge? Turn toward a rival and release. Does the view clear in time to follow the throw? Repeat with Height off and reduced motion enabled.

Does the loss of precision make you want to let go while still giving you control of the throw? Check comfort before considering camera movement or haptics. Keep rotation of the shell an independent question because moving a gap affects aim and fairness.

### Silent trial — Volcanic dusk

The persistent honeycomb competed with the scales. The aurora and high clouds made the crown hard to read. The fixed eclipse drew attention away from the ball. Face Amber, turn 35° left and lift the Iris into the clear sky. Track a ceiling bank, then look straight up and return to Amber. Check that the reflection remains legible, the sky stays quiet and a threatened scale still catches your eye. Repeat with Height off.

### Silent trial — Court boundaries

Face Amber and tilt down slowly. Follow the lower rim onto the stone, sweep sideways and return to Blue. Can you find the seed without seeing a fade? Catch a low shot and watch where the tendrils meet the film. Look up and bank a throw. Can you tell the reflection from the real ball? Watch for a smooth surface on approach, a local honeycomb at contact and a return to clear glass. Check that the glass stays quiet at level aim. Repeat with Height off and check that the canopy disappears while the frame remains.

### Silent trial — Crown defense

Catch the opener with Height on. Throw at the upper stop, ease back a few degrees and block your own ceiling bank. Repeat with a second ball. Can you follow the first overhead and find the horizon again in time for the second? Check on a phone for wrist comfort and overshoot. Switch Height off and verify that throws stay level.

### Silent trial — Inhale

Track a ball crossing between walls. Compare a short press, three seconds of tracking and a lift just before contact. Can you break a repeating bank or redirect a shot toward a rival without catching it? With two balls, check that grabbing the first leaves the second free. Try both Height settings.

Face Amber and block the opener. Watch for filaments around 4.5 seconds, then inward rings if Amber keeps tracking. If a save interrupts, watch Jade around 10 seconds. Track the same ball with Space until two colors appear in its tail. Lift and check that Blue disappears while the rival can keep pulling. Repeat with Height on and off. Can you tell who is trying and which ball they reach?

## 4. The Hunt

**Proposed.** Can the ear lead the turn? Follow the [listening trials](SOUND.md#listening-trials). Deliver one spatial ball, one bank and mute first. Compare identical rallies in silence, with headphones and briefly with the picture hidden. Test wrist-only versus head-and-phone turns.

Add the held voice and a second free ball before introducing a quartet of seeds. If players can follow a ball but lose it when the music enters, simplify the mix. After repeatable blind saves, try an opt-in eclipse that appears briefly to signal a blackout. Keep silent play available.

## 5. The Duel

**Proposed.** Two people on separate networks join a private room. Bots can fill remaining seats. Compare a close catch, a bank and a breach on both screens. Interrupt a connection. Both players should agree on the winner and see all shells restored on rematch. The strongest signal is a request for one more round.

## Playtest log

Copy this entry for a trial. Keep a surprising observation separate from the change it suggests.

- Date, build or commit, device, browser and headphones if used
- Question and single change under test
- Seat, ball count, Height, controls and sensory conditions
- What the player did before being prompted
- A moment of clarity, confusion or delight
- Decision, next comparison and anything still untested

When a result changes the design, update the relevant [guide](README.md#design-guide) and label what was observed. Preserve the previous trial as a comparison where practical.
