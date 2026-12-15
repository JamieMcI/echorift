# EchoRift

## Four Corners

Run `npm ci` and `npm run dev`. Press **Start**, then **Four Corners**. Play Blue against three bots in a silent planar court. Turn your phone or use the existing desktop look controls. Hold the glass or Space to catch, then release to throw. Use **+** for a second orb and **Reset** for another round. **Fortress** returns to practice.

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
| `npm test` | Angle, court, dome, charge, rally, and aim tests |
| `npm run typecheck` | TypeScript |
| `npm run build` | Typecheck and production build |
| `npm run preview` | Serve the production build over HTTP |

## Angles

Headings are degrees, wrapped to [0, 360). **0° is north**, the view when you press Start and after Recenter. **Positive is a turn to the right.** World up is Y. Forward is negative Z. A body at heading `h` sits at `(sin h, altitude, −cos h)`. The horizontal view is 45°. Vertical field of view follows the stage aspect.

The court is one rectangle: 16 m wide, from 5 m behind you to 26 m ahead. You start near the middle of the near end, looking down the length. The ball travels at 1.12 m, a little below eye height (1.6 m). The shield is a 20° arc. The view stays 45°. Headings are still degrees: 000 faces the far target, and about 030 banks off the right rail into that target.

## Try The Catch on a Mac

1. `npm run dev`, then open the local URL. Press **Start**. You face down a court of rails, uprights, a line at ball height, and corner posts. Faint seams cross the floor. Past the rails the view is empty.
2. **Read the room.** A slow amber ball drifts toward the right rail. Just before it hits, name the next floor seam. Turn to a second angle and check. The seam you named is the one it crosses. The trail bends at the rail and then fades. Only the touched patch of wall flashes.
3. **Place a shot.** Hold **Space** while an amber ball meets the bright rim to catch it. The orb sits outside the rim and grows while you hold. Release at once and the throw is slow. Hold about half a second, until the pulse steadies, and the throw matches the ball you caught. At **000** that throw breaks the center plate on the far dome. A second throw at the same heading passes through the hole, and the dim core inside the far dome brightens. Turn to about **030**, catch again, and throw. The ball banks off the right rail. Repeat that heading and the bank repeats. Tap **Space** and release before contact to deflect without catching. While you are holding one ball, the next one passes through and can break a near tile.
4. **Feel the pressure.** An amber ball and a blue ball arrive as a pair, then the same pair with a shorter gap. Turn away from one of them. The edge on that side glows in the ball's color, narrow at first and wider as it gets closer. The center of the view stays clear. Catching one does not clear the other. A ball in your hand does not light an edge. When the ball enters the view, or bounces away, the glow fades.
5. Switch to another app while you are holding a ball, then come back. The ball is still held. It does not throw itself. Press **Space** again, then release, to throw.
6. Press **R**, or Esc and then **Recenter**. You face down the court again. The court has not moved.

Esc releases the mouse. If the browser will not lock the pointer, drag across the view. Dragging right turns right. On the Mac, looking is the mouse and **Space** is the catch. **Height**, **Reset**, and **Recenter** stay buttons.

## Try The Fortress on a Mac

The same court, still silent. Two glass domes face each other. Yours has a shield and tiles. The far dome has larger plates and nobody behind them.

1. Press **Start**. You are inside the near dome, looking down the court at the far plates. One fireball comes in. **+** adds another and **−** removes one, up to six. **V** or **Height** lifts the ceiling into view and lets shots climb. Press it again and flight locks back to the ball's height. Looking can still tip. **X** or **Reset** restores both domes and does not throw.
2. **Charge one feed.** Catch the straight amber ball. Release immediately: the return is slower than the ball you caught. Catch the next one and hold until the orb's pulse steadies, about half a second. The return matches the incoming speed. Hold longer and it comes back faster, up to twice the incoming speed. Switch away while you are holding, then come back. The charge has not advanced, and the ball does not throw until you press **Space** again and release.
3. **The same near tile twice.** Let a ball miss the shield and break one near tile. The pieces drift inward and the ball bounces back. Send it through that hole with the shield aside. It passes through and the word Breach appears. Cover the same hole with the shield and catch the next one. **Reset** closes every hole.
4. **A far plate, then the gap.** Face **000**, catch, hold to the steady pulse, and throw. One far plate drops and the pieces drift back toward you. Throw again through that gap. The ball keeps going and the core inside the empty dome brightens. Nothing throws it back.
5. **High and low banks.** Press **Height**. A high ball and a low ball come in off to the side. Turn away. The glow can sit on a corner, or on the top or bottom edge, in that ball's color. Watch a steep ball meet the ceiling and a low ball meet the floor. Only the touched patch flashes. Press **Height** again and repeat. The same arrivals stay at ball height, and the glow stays on the left or right.
6. Press **R** or **Recenter**. You face down the court again. The domes have not moved. **Reset** puts the plates back.

Four things to look for, on a phone in portrait:

1. Through the near glass, before anything breaks, the far dome is a warmer ring down the court and its core is already a dim point.
2. With **Height** on, a high ball meets the ceiling. The thin rim around the ceiling lets you call the bank before the flash.
3. After a near tile breaks and the flash fades, that tile stays outlined. A second hole beside it joins the first.
4. While you are holding a charge, a second ball still lights the edge it is coming from. The seams near the orb warm, and they do not hide that warning.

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
11. Repeat the Catch drills, then the Fortress sequence: charge, the same near tile twice, a far plate and the gap, then high and low with **Height** on and off. A press anywhere except **Height**, **Reset**, and **Recenter** is the catch. Turn away from a ball and read the edge glow, including the top, bottom, and corners while Height is on. If you chose Don’t Allow for motion, drag to turn and hold the pad at the bottom to catch.

The phone checks — the certificate prompt, motion permission, the thumb on the glass, and turning the device — need a real iPhone. Desktop play, the build, and the unit tests can be done on the Mac.

The Catch is silent. There is no mute control.
