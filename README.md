# EchoRift

## Four Corners

Run `npm ci` and `npm run dev`. Press **Start**. Play Blue against three bots. Height starts on: look up or down and a throw can climb. **V** or **Height** locks flight back to ball height. Hold the glass or Space to catch, then release to throw. Use **+** for a second orb and **Reset** for another round.

On a portrait phone, look to both neighboring domes and across the diagonal. Try a direct throw and a side bank. Check that a threatened tile lights before impact, then look for the missing plate after it breaks. Hold one orb and confirm a second can still light an edge. Repeat with two balls and record whether you ever choose to block to keep your shield free.

The court is silent. You catch and throw fireballs. There is no scoring and no sound.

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
| `npm test` | Angle, charge, aim, and Four Corners tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Typecheck and production build |
| `npm run preview` | Serve the production build over HTTP |

## Angles

Headings are degrees, wrapped to [0, 360). **0° is north**, the view when you press Start and after Recenter. **Positive is a turn to the right.** World up is Y. Forward is negative Z. A body at heading `h` sits at `(sin h, altitude, −cos h)`. The horizontal view is 45°. Vertical field of view follows the stage aspect.

You stand in Blue's corner of a clipped square. The orb travels at 1.12 m. The shield is a 20° arc. The view stays 45°. **000** looks across the diagonal. A turn toward either neighbor shows that dome and the bank line on the glass.

## Try it on a Mac

1. `npm run dev`, then open the local URL. Press **Start**. Amber is across the diagonal. Jade and Violet are the near rivals. A line on each glass wall marks ball height.
2. Catch the first orb with **Space**, hold until it grows, and throw down the diagonal. Let the next one miss. The threatened tile lights before it arrives, then the plate is gone.
3. Press **+**. Hold one orb and turn away from the other. Its color stays on the left or right edge. The charged orb does not cover that warning.
4. Press **R** or **Recenter**. You face the diagonal again. **X** or **Reset** starts another round and does not throw.

Esc releases the mouse. If the browser will not lock the pointer, drag across the view. Dragging right turns right. **Reset** and **Recenter** stay buttons.

## Try it on an iPhone

Motion sensors on iOS only work in a secure page, and only after a tap.

1. Put the phone and the Mac on the same Wi-Fi. A guest network that isolates clients will not work.
2. Run `npm run dev:phone`.
3. In Safari, open the `https://` address Vite prints (the Network URL, not localhost).
4. If Safari warns about the certificate, choose Show Details or Advanced, then continue to the site. If the page still will not load, allow incoming connections for Node in the Mac firewall.
5. Hold the phone in portrait. Tap **Start** and allow Motion & Orientation.
6. Turn right until the court leaves the view, then turn back. It is still there.
7. Keep turning through the opening direction. The readout passes 359 into 000 without the horizon jumping.
8. Tap **Recenter**. You face down the court again.
9. Reload, tap Start, choose Don’t Allow, then drag the glass and repeat the same checks.
10. Switch away and come back. A ball in your hand stays there and does not throw until you press the glass again and release.
11. Repeat the Mac checks: one orb, a bank off either side, the tile lighting before impact, then a second orb whose edge stays clear while you charge the first. A press anywhere except **Reset** and **Recenter** is the catch. If you chose Don’t Allow for motion, drag to turn and hold the pad at the bottom to catch.

The phone checks — the certificate prompt, motion permission, the thumb on the glass, and turning the device — need a real iPhone. Desktop play, the build, and the unit tests can be done on the Mac.

The Catch is silent. There is no mute control.
