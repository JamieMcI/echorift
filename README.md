# EchoRift

Four living fortresses play an ancient game on an obsidian plateau. You are Blue. Turn your phone to move the **Iris**, a clear membrane that can return a fireball or hold it while you aim. While you hold one, the next can slip through.

**Playable now — Four Corners.** One human, three bots, one to six fireballs. Height starts on. The game is silent. A breached seed sits out the rest of the round. Reset regrows all four shells before the opening serve. Headphones, eclipse play and online opponents are future experiments.

## Start on a Mac

Use Node 22 and npm. From the repository root run

```bash
npm ci
npm run dev
```

Open the local URL Vite prints, usually [localhost:5173](http://localhost:5173). Press **Start**. Face Amber across the diagonal. Let the opening ball rebound from the center of your Iris. Reset and hold Space at least 0.3 seconds before it arrives. Watch the tendrils connect and the rim pulse. Turn toward Jade or Violet, then release.

Watch the rival Iris. Lit filaments mean a catch is being prepared. Inward ripples mean the rival is pulling. A streak of their color in the tail tells you which ball is in reach.

## Start on an iPhone

1. Connect the Mac and phone to the same Wi-Fi. After installing dependencies, run `npm run dev:phone` on the Mac.
2. In Safari, open the HTTPS **Network** URL Vite prints. Use the Mac's address. Check network isolation or the Mac firewall if it is unreachable. Only continue past a development certificate warning for your own verified local preview.
3. Hold the phone upright, tap **Start** and allow motion access. Aim by turning. If motion is unavailable, drag to turn and use **Hold** to catch.
4. Turn through 359° to 000°. Look behind you, then return to the same corner. Hold the phone at a comfortable tilt and tap **Recenter**. That direction now faces Amber and that tilt is level. Tilt up and down, then return to the same pose to check both axes.

**Defend the crown.** With Height on, catch the opening serve. Tilt up to the stop, release into the ceiling, then ease back about 7° (roughly 40 mouse pixels) to block the return. The ball keeps moving forward after the bounce.

**Find Blue.** Face Amber, then tilt the phone down toward your chest or move the mouse down. Look for a blue seed breathing just above the stone. The rally continues while you look.

## Controls

| Action | Phone | Mac |
| --- | --- | --- |
| Aim | Turn and tilt, or drag in fallback mode | Move mouse or drag. Esc releases pointer lock |
| Block | Align, thumb up | Align, Space up |
| Draw a ball toward you | Hold the empty Iris on a crossing ball for 1–3 seconds | Hold Space and track the ball. Lift early to redirect it |
| Catch and throw | Press the play surface at least 0.3 seconds early, lift to release. Use the pad with drag | Hold Space at least 0.3 seconds early, release to throw |
| Change flight | Height | V |
| Add a ball or restart with one fewer (1–6) | + or − | + or − |
| Set current direction and tilt as center | Recenter | R |
| Start a fresh round | Reset | X |

Try the [five-step playtest](GAMEPLAY.md#first-playtest). Switch away while holding, come back, then re-grip and release. Check motion, touch cancellation, comfort and frame pacing on a real phone.

## Design guide

| Question | Start here |
| --- | --- |
| Why do the shells grow back? | [Vision and mythos](VISION.md) |
| What does the Iris do? | [Rules and charge curve](GAMEPLAY.md) |
| What should it feel like inside a seed's shell? | [Visual direction and prototype reference](VISUALS.md) |
| How could a rally become music? | [Sonic architecture and listening trials](SOUND.md) |
| How do the different senses agree? | [Runtime and event design](ARCHITECTURE.md) |
| What do we try next? | [Experiments and playtest log](ROADMAP.md) |
| What should a contributor preserve? | [Working agreements](AGENTS.md) |

## Checks

Use `npm test` for the simulation and input suite, `npm run typecheck` for TypeScript, `npm run build` for a production build and `npm run preview` to serve that build over HTTP. Use the HTTPS phone command for motion testing.
