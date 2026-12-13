# EchoRift

Experiment 1, The Window. A portrait view into a dark 360° landscape. Three landmarks stay where they are. One light keeps moving.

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
| `npm test` | Angle, field-of-view, world, and aim tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Typecheck and production build |
| `npm run preview` | Serve the production build over HTTP |

## Angles

Headings are degrees, wrapped to [0, 360). **0° is north**, the view when you press Start and after Recenter. **Positive is a turn to the right.** World up is Y. Forward is negative Z. A body at heading `h` sits at `(sin h, altitude, −cos h)`. The horizontal view is 45°. Vertical field of view follows the stage aspect.

## Try it on a Mac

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
10. Switch away and come back. The light must not leap forward.

The phone checks — the certificate prompt, motion permission, and turning the device — need a real iPhone. Desktop play, the build, and the unit tests can be done on the Mac.

This experiment has no scoring, sound, or collision.
