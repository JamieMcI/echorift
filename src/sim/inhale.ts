import { degToRad } from '../angles'
import { COURT, INHALE } from '../tuning'
import type { FourCorners, Point } from './fourCorners'

type Corner = FourCorners['corners'][number]
type Ball = FourCorners['balls'][number]

const edge = Math.cos(degToRad(INHALE.halfAngleDeg))

export function inhaleStrength(corner: Corner, elapsed: number) {
  const press = corner.preparation
  if (!corner.alive || corner.held || !press || press.ended !== undefined) return 0
  const t = (elapsed-press.since-INHALE.start)/(INHALE.full-INHALE.start)
  return Math.min(1,Math.max(0,t)) ** 2
}

// Sum the fields before steering so opposing pulls can cancel. Only the
// transverse component changes the path. Charge remains the source of speed.
export function bendFlight(state: FourCorners, ball: Ball, seats: readonly { center: Point }[],
  radius: number, dt: number) {
  // Keep each contribution before cancellation so a contested ball can
  // show both colors even when the net steering is zero.
  const pulls = ball.pulls ??= new Array(state.corners.length)
  pulls.fill(0)
  let x = 0, y = 0, z = 0
  for (let i=0; i<state.corners.length; i++) {
    const corner = state.corners[i]
    const strength = inhaleStrength(corner,state.elapsed)
    if (!strength) continue
    const { center } = seats[i]
    const dx = ball.p.x-center.x, dz = ball.p.z-center.z
    const dy = state.elevated ? (ball.y ?? COURT.ballAltitude)-COURT.ballAltitude : 0
    const distance = Math.hypot(dx,dy,dz)
    if (distance <= radius) continue
    const yaw = degToRad(corner.aim), pitch = state.elevated ? degToRad(corner.pitch) : 0
    const ax = Math.sin(yaw)*Math.cos(pitch), ay = Math.sin(pitch), az = -Math.cos(yaw)*Math.cos(pitch)
    const alignment = (ax*dx+ay*dy+az*dz)/distance
    if (alignment <= edge) continue
    const focus = Math.min(1,(alignment-edge)/(1-edge))
    const tx = radius*ax-dx, ty = radius*ay-dy, tz = radius*az-dz
    pulls[i] = strength*focus*focus
    const weight = pulls[i]/Math.max(1,Math.hypot(tx,ty,tz))
    x += tx*weight
    y += ty*weight
    z += tz*weight
  }
  if (!x && !y && !z) return
  const vx = ball.v.x, vy = ball.vy ?? 0, vz = ball.v.z
  const speed = Math.hypot(vx,vy,vz)
  if (!speed) return
  const parallel = (x*vx+y*vy+z*vz)/(speed*speed)
  const impulse = INHALE.acceleration*dt/Math.max(1,Math.hypot(x,y,z))
  const nx = vx+(x-parallel*vx)*impulse
  const ny = vy+(y-parallel*vy)*impulse
  const nz = vz+(z-parallel*vz)*impulse
  const scale = speed/Math.hypot(nx,ny,nz)
  ball.v = { x: nx*scale, z: nz*scale }
  ball.vy = state.elevated ? ny*scale : 0
}
