# EchoRift

Experiment 1, The Window, is a portrait view into a dark 360° landscape. Three landmarks stay where they are. One light keeps moving.

Experiment 2, The Catch, is silent. A rectangular court floats in that same landscape. You catch and throw fireballs. There is no scoring and no sound.

npm is the package manager. You need Node 22.

```bash
npm install
npm run dev
```

Open http://localhost:5173 on the Mac.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local play over HTTP, for the Mac |
| `npm run dev:phone` | HTTPS on your LAN, for an iPhone |
| `npm test` | Angle, court, rally, world, and aim tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Typecheck and production build |
| `npm run preview` | Serve the production build over HTTP |

## Angles

Headings are degrees, wrapped to [0, 360). **0° is north**, the view when you press Start and after Recenter. **Positive is a turn to the right.** World up is Y. Forward is negative Z. A body at heading `h` sits at `(sin h, altitude, −cos h)`. The horizontal view is 45°. Vertical field of view follows the stage aspect.

The court is one rectangle: 16 m wide, from 5 m behind you to 26 m ahead. You start near the middle of the near end, looking down the length. The ball travels at 1.12 m, a little below eye height (1.6 m). The shield is a 20° arc. The view stays 45°. Headings are still degrees: 000 faces the far target, and about 030 banks off the right rail into that target.

## Try The Catch on a Mac

1. `npm run dev`, then open the local URL. Press **Start**. You face the pale spire through a court of rails, uprights, a line at ball height, and corner posts. Faint seams cross the floor. The distant landmarks stay dimmer than the rails.
2. **Read the room.** A slow amber ball drifts toward the right rail. Just before it hits, name the next floor seam. Turn to a second angle and check. The seam you named is the one it crosses. The trail bends at the rail and then fades. Only the touched patch of wall flashes.
3. **Place a shot.** Hold **Space** while an amber ball meets the bright rim to catch it. It contracts to a pulsing orb below the center of the view. Release **Space** to throw. At **000** the throw hits the target on the far wall and the target lights. Turn to about **030**, catch again, and throw. The ball banks off the right rail into the same target. Repeat that heading and the bank repeats. Tap **Space** and release before contact to deflect without catching. While you are holding one ball, the next one passes through.
4. **Feel the pressure.** An amber ball and a blue ball arrive as a pair, then the same pair with a shorter gap. Turn away from one of them. The edge on that side glows in the ball's color, narrow at first and wider as it gets closer. The center of the view stays clear. Catching one does not clear the other. A ball in your hand does not light an edge. When the ball enters the view, or bounces away, the glow fades.
5. Switch to another app while you are holding a ball, then come back. The ball is still held. It does not throw itself. Press **Space** again, then release, to throw.
6. Press **R**, or Esc and then **Recenter**. You face the spire again. The court has not moved.

Esc releases the mouse. If the browser will not lock the pointer, drag across the view. Dragging right turns right. On the Mac, looking is the mouse and **Space** is the catch. **Recenter** stays the button.

## Try The Window on a Mac

1. `npm run dev`, then open the local URL.
2. Press **Start**. You are facing the pale spire.
3. Click the view and move the mouse right. The spire leaves. Move back. It is in the same place.
4. Keep turning until the gold light is in view. Look away, then find it again. The landmarks have not moved. The light has.
5. Keep turning through the direction you started. The readout passes 359 into 000 without the horizon jumping.
6. Press **R**, or Esc and then **Recenter**. You face the spire again.
7. Switch to another app and come back. The light must not leap forward.

Esc releases the mouse. If the browser will not lock the pointer, drag across the view in strokes. Dragging right turns right.

## Try it on an iPhone

Motion sensors on iOS only work in a secure page, and only after a tap.

1. Put the phone and the Mac on the same Wi-Fi. A guest network that isolates clients will not work.
2. Run `npm run dev:phone`.
3. In Safari, open the `https://` address Vite prints (the Network URL, not localhost).
4. If Safari warns about the certificate, choose Show Details or Advanced, then continue to the site. If the page still will not load, allow incoming connections for Node in the Mac firewall.
5. Hold the phone in portrait. Tap **Start** and allow Motion & Orientation.
6. Turn right until a landmark leaves, then turn back. It is still there. The gold light has moved.
7. Keep turning through the opening direction. The readout passes 359 into 000 without the horizon jumping.
8. Tap **Recenter**. You face the spire again. The other landmarks have not moved in the world.
9. Reload, tap Start, choose Don’t Allow, then drag the glass and repeat the same checks.
10. Switch away and come back. The light must not leap forward. A ball in your hand stays there and does not throw until you press the glass again and release.
11. Repeat the three Catch drills. A press anywhere except **Recenter** is the catch. Turn away from a ball and read the edge glow. If you chose Don’t Allow for motion, drag to turn and hold the pad at the bottom to catch.

The phone checks — the certificate prompt, motion permission, the thumb on the glass, and turning the device — need a real iPhone. Desktop play, the build, and the unit tests can be done on the Mac.

The Catch is silent. There is no mute control.
