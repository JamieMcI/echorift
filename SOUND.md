# The sound of EchoRift

**Proposal for Experiment 4, The Hunt.** Four Corners is silent. Build the first listening test around a single ricochet. Can a player wearing headphones turn toward the ball before the screen tells them to?

## Four voices, one chord

Give each seed a voice that can sustain a note, breathe, and answer a return. Together they make a chord distributed around the court. A seed going dormant takes one voice out of that chord. Let the final voice hang for a moment. Hear all four return as their shells grow back.

| Seat | Character | Palette to audition |
| --- | --- | --- |
| Blue | Water and ice | Bowed glass, clear crystalline harmonics |
| Jade | Growth and breath | Resonant wood, air across a reed, soft plucks |
| Amber | Heat and vitality | Low cello, warm brass and glowing upper partials |
| Violet | Space and mystery | Breathlike voices, slowly shifting spectral shimmer |

Choose a shared family of pitches by ear. Give each voice a recognizable attack and texture so it survives small headphones, changes of register and the loss of another voice. A player should still know Jade with their eyes closed. Reserve the intimate double pulse for the player's own seed, whichever seat they occupy.

The rally supplies the rhythm. Prototype dry, isolated sounds in Ableton or synthesize them in Web Audio. Keep attacks, sustained loops and release tails separable. Leave space for silence. A good listening test is whether two different rallies produce audibly different music.

## Mix priorities

| Priority | Layer | Job |
| --- | --- | --- |
| 1 | Free fireballs | Persistent and distinguishable in motion, including behind the listener and outside the view |
| 2 | Contacts and Iris | Locate a bank, recognize a block, feel a catch and hear a release depart |
| 3 | Home seed | Convey pulse, strain, an exposed opening and dormancy |
| 4 | Other seeds | Provide stable landmarks and a sense of who's still playing |
| 5 | Plateau | A little wind or distant resonance when the court is quiet |

A second approaching ball outranks a held ball's charge tone. Soften the lower layers during urgent arrivals with short, smooth gain changes. Keep both balls identifiable. Avoid using the same voice for an amber fireball and the Amber seed. The ball travels between players and retains its own identity.

## The score of a rally

| Moment | What you hear | What it tells you |
| --- | --- | --- |
| Rest | A close double pulse with space after it, synchronized to the home seed's light | Home is alive |
| Flight | A moving sound with a textured, broad spectrum and a recognizable timbre for each orb | Direction and motion. Test distance separately from loudness |
| Bank | A brief sound at the contact point, with distinct glass, floor and ceiling attacks | Where the path turned. The moving voice continues away from that point |
| Threat | A localized resonance in the threatened sector | Where a save may be needed. Keep it distinguishable from the ball's present location |
| Block | A short glass ring answered by a softer inward bloom | The Iris is free |
| Prepare | Draw breath on press. Let the harmonics converge at 0.3 seconds. Fade on an early lift | The Iris is ready to catch |
| Inhale | Let the seed’s breath deepen as the field builds. When a ball bends, let a shared harmonic emerge between its voice and the seed | A ball is responding to your pull. Keep its true bearing audible |
| Catch | The moving voice gathers into the membrane | The Iris is occupied |
| Hold | A wet finger around a glass rim. Harmonics gather toward parity and full charge | How much speed is available. Avoid obscuring the second ball |
| Overhold | After full charge, let the seed’s breath tighten around the listener. Keep the pitch steady and leave space for the second ball | The view is distorting. Power has stopped increasing |
| Release | An exhale and a clear shift from close resonance to receding motion | Where the throw went |
| Scale loss | A short crystalline break and a quieter sustained overtone localized at the gap | Which sector remains open after the transient |
| Dormancy | The harmonics fold down to a single fading tone | A voice has left the round |
| Regrowth | Roots, branches and scales answer in sequence | All four are ready again |

**Future listening trial.** Hold past five seconds and aim by ear. Can you pick out a rival through the seed’s breathing and still hear the other fireball approaching? Releasing clears the distortion. The second ball should remain audible and its light visible throughout. An eclipse belongs to the arena and continues independently of the thumb. Four Corners remains silent.

## Spatial architecture

Use the [simulation and event contract](ARCHITECTURE.md#shared-state-and-events). A frame can contain several contacts. A mute toggle, a hidden screen or a dropped frame must never change who caught the ball.

1. **Start and resume.** Create or resume the Web Audio context directly in the Start gesture before awaiting motion permission. Provide independent mute and level controls. If audio cannot start, keep silent play available.
2. **Listener.** Put the listener at the camera's world position. Rotate forward and up with the calibrated viewing pose. Exclude decorative shake. Phone orientation approximates head orientation. Compare wrist-only aiming with head and phone turning together. A drifting sound field will undermine a blind save.
3. **Sources.** Keep one persistent voice and HRTF spatial panner per live ball ID. Follow it through banks, catches and throws. During a catch use the held position outside the Iris. Keep rivals fixed at their seats. Place gap sounds at the damaged sectors. Mix the close home pulse gently in both ears so a source directly under the listener cannot give a false bearing.
4. **Events.** Play short sounds from the actual event position. Use the simulation timestamp to order attacks against the audio clock. Keep separate contacts even when two balls bank in the same frame. Retire old voices on reset and ignore stale events after resume.
5. **Mix.** Route the five layers through separate gain controls, then a master gain and output protection. Ramp transitions. Test on headphones at a comfortable level. Avoid large jumps in loudness as a substitute for urgency.

## The eclipse

First establish that the player can hear a single ball clearly. Then let a shadow cross the plateau. Mountains and reflections recede. The four seeds remain briefly visible, then darkness leaves a pulse, three landmarks and the sound of a bank. A catch draws breath. A throw answers one of the voices. Light gradually returns.

Treat the eclipse as an opt-in listening experiment. During a true audio-only trial suppress visual hints and optional haptics, including screen-edge glow. Keep a way to restore the view immediately. Never force darkness when audio is muted or unavailable. Start seated or standing still with room to turn.

## Listening trials

Replay the same serve or recorded input sequence with visuals only, both channels, then sound alone. Change one variable per run.

- **Locate.** One ball, Height off. Call left or right before turning. Compare first turn direction and time to turn.
- **Read a bank.** Name the struck surface and follow the departing ball. Add Height and compare floor versus ceiling. Record front/back and high/low confusions.
- **Choose.** Hold one orb and locate the other. Compare the catch and block decisions with the charge voice muted and enabled.
- **Find home.** Try bringing the home pulse a little closer when looking down at Blue. Keep the incoming ball clear. Add the seed voices, then a damaged sector. Can you name the missing voice and aim through a gap by ear? Remove any layer that masks a ball.
- **Stay oriented.** Repeat after recentering, switching apps and resuming. Compare wrist motion with turning the head. Check that the audio field, picture and aim agree.

Record device, headphones, control mode, scene, observed errors and one adjustment. Treat audio-only play as an open question until people can repeat a deliberate save.
