# Four Corners

The [ancient game](VISION.md) has one central decision. Block now and stay ready, or catch and leave your shell open while you aim.

## A round

Play Blue against three bots. Amber is across the diagonal, Jade on the left and Violet on the right. The court is a square with all four corners clipped. Each of the four short diagonal faces backs a fortress. Shots can bank around the sides. The boundary keeps them from traveling out behind a seat.

Each seat covers a half dome of nine 20° sectors. The three visible rows in each sector share one damage state. An unguarded strike breaks that sector and the ball rebounds. A later unguarded strike through the opening puts the seed to sleep. You can still defend a gap with the Iris. An exposed crystal is a visual cue. The game checks the open sector, so a shot need not hit the tiny crystal mesh.

If Blue goes dormant, you can spectate. The last active seed holds the court. Reset restores every shell and clears held shots, keeping the selected ball count and Height setting. The [canopy unfolds](VISUALS.md#the-round) over 1.6 seconds. The first serve leaves at 1.8 seconds. Select one to six balls with + and −. Additional serves arrive at least 0.7 seconds apart. Held balls count toward the limit. Lowering the count restarts the round. A sector becomes vulnerable immediately on break, even as its scales pull back. There is no mid-round healing or cumulative score.

## The Iris

Turn the phone to aim. The window spans 45° horizontally. The glowing rim marks the 17° interception width for all four seats. You can look beyond the court. The Iris stops at the limit of your shell, 81.5° to either side of center. Recenter makes the current phone direction face Amber and the current tilt level, even if the camera has reached a stop.

| At arrival | Result |
| --- | --- |
| Aligned, thumb up | Block at unchanged speed. The Iris remains free |
| Aligned, tendrils still reaching | Block at unchanged speed. Keep pressing to finish preparing |
| Aligned, tendrils connected | Catch the fireball. It contracts and stays outside the Iris |
| Already holding | A second ball passes the Iris even if aligned. The shell or an opening takes the hit |
| Off target | Flight continues until the next contact |

Press and hold for 0.3 seconds to prepare a catch. The rim pulses when the tendrils connect. This timing applies to all four seats. Keep pressing to draw a passing ball toward you. Charge starts only when you catch. Lifting before contact retracts the tendrils and the next press starts fresh. Once holding, turn to aim and lift to throw along the current aim. The Iris is immediately available again. After an interruption, press again before lifting to release. See [controls](README.md#controls).

### Inhale

Track a crossing fireball while pressing with an empty Iris. For the first second, you can prepare a normal catch without disturbing the flight. The pull then builds slowly, reaching a quarter of its strength at two seconds and full strength at three. Beyond three seconds the edges of the view begin to distort.

The strongest pull is straight ahead of the Iris. It fades to zero at 22° off aim. Every free ball in reach can curve. Height adds vertical steering. The ball keeps its speed and still has to meet the 17° Iris to be caught. Lift early to let the ball continue on its new course. Catching ends that Iris’s pull on all balls immediately and starts the usual charge sequence.

Amber gets the first chance to track a distant ball 4.5 seconds into play. The opportunity rotates through Amber, Jade and Violet every 5.25 seconds, skipping dormant seeds. Each attempt lasts up to 3.5 seconds. A bot gives an immediate save priority and follows the same pull curve as Blue. Opposing pulls can cancel while both colors remain visible in the tail.

### Crown defense trial

With Height on, the first 15° of upward movement stays one-to-one. The view and Iris then climb together until a 45° tilt from neutral aims 82° up. The upper rim covers the crown. A high catch can come back down to a level throw. At steep angles the side stops tighten while holding to keep the orb clear of the wall behind you.

The Iris still covers 17°. Follow the return after a ceiling bank. Holding the upper stop leaves the lower shell exposed.

### Looking down

The camera can look 68° down. The empty Iris stops at 30° below level with Height on. While holding, the Iris stops sooner so the whole fireball clears the floor. A downward release banks off the stone. With Height off, the Iris and throws stay level. Looking down leaves the clock, threats and damage running. An offscreen warning can appear above the seed in either mode.

## Charging a throw

The held orb stops traveling. Its growing appearance communicates stored energy. Its collision radius stays fixed. The speed on release uses the incoming speed saved at capture.

| Hold time | Requested launch speed |
| --- | --- |
| Immediate | 50% of incoming |
| 0.5 s | 100% |
| 1 s | 150% |
| 2 s or longer | 200% |

Interpolate between rows and cap the result at 16 m/s. An 8 m/s serve reaches 16 m/s after two seconds. A 12 m/s catch reaches the cap earlier. Time spent paused adds no charge. Full charge never forces a throw.

**Holding past full charge costs precision.** At two seconds the orb has all the power it will get. The seed keeps feeding the Iris. After three seconds, clear tissue spreads between the tendrils and bends the light from the court. By five seconds, you can still see the other ball’s color and movement, but judging its path is difficult. You can still turn and throw. The edge warning remains available, and another ball can still find a gap. Lifting clears the view and frees the Iris immediately for the next contact.

For the speed curve see [charge.ts](src/sim/charge.ts) and [tuning.ts](src/tuning.ts).

## Reading the court

Height starts on. Aim up or down to throw high or low. The floor and ceiling are flat. A free ball travels straight without gravity until contact. A square bank comes straight back. A shallow bank skims along the surface. A short trail shows the path already traveled.

With Height off, free flight returns to 1.12 m, the line marked on the walls. You can still look up and down. Use this comparison to separate difficulty reading horizontal direction from difficulty reading elevation.

## Screen-edge glow

The contact flash marks where the ball has been. A tile lights where it could hit. The feathered edge glow tells you where to turn.

The current predictor considers a direct arrival or one bank and selects the earliest threat to Blue. An offscreen threat within 2.6 seconds can light one edge in the ball's color. Height adds top, bottom and corner directions. Urgency grows as contact approaches. Check that the cue clears on entry or deflection. A held orb should never mask the other ball.

**Proposal.** Try independent warnings on different edges only if players repeatedly lose the second ball. Keep the earliest arrival per edge. Compare against the current single cue before adding more signals.

## First playtest

1. Face Amber. Block the opening serve. Reset and catch it instead. Compare a quick return with a full charge.
2. Try direct, shallow and ceiling banks. Name the next surface before impact. Repeat with Height off.
3. Let a tile break. Once its warning fades, identify the gap and save a shot headed through it.
4. Add a second orb, then raise the count to six. Hold one and follow the earliest threat using the edge cue. Try a quick throw in time to block the next arrival.
5. Watch a corner go dark. Reset. Verify all four shells return and no held ball launches accidentally.

Record one moment when you deliberately blocked, released early or regretted holding. That choice tells us more than a win count.
