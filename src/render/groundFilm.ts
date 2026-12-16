import * as THREE from 'three'
import { COURT } from '../tuning'
import { GUARD_RADIUS } from '../sim/fourCorners'

// Once the membrane meets the stone, compress its lower half and widen
// the shoulder. Use the same mapping for the attached filament ends.
export type FilmUniforms = { press: { value: number }; sink: { value: number } }

export const pressFilm = `
  uniform float press, sink;
  vec2 pressed(vec2 point) {
    float lower = max(0.,-point.y/radius);
    point.x *= 1.+press*(.12+.16*lower);
    point.y += press*radius*.49*lower*lower;
    point.y = mix(point.y,-.48*radius,sink);
    return point;
  }
`

export function floorPose(pitch: number, radius: number) {
  const low = radius*.48+.025
  const height = Math.max(low,COURT.ballAltitude+GUARD_RADIUS*Math.sin(pitch))
  const climb = Math.max(pitch,Math.asin((low-COURT.ballAltitude)/GUARD_RADIUS))
  const press = Math.max(0,(radius+.025-height)/(radius+.025-low))
  // Past the lowest defendable shots the unoccupied film settles into a
  // thin pool rather than suggesting it can still catch a level ball.
  const sink = THREE.MathUtils.smoothstep(-pitch,.2,.42)
  return { climb, height, press, sink }
}

// A narrow glint under the rim and a softer streak toward the viewer.
export function createContact(radius: number) {
  const press = { value: 0 }
  const time = { value: 0 }
  const group = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6*radius,2.6*radius),new THREE.ShaderMaterial({
    uniforms: { press, time }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv*2.-1.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 p;
      uniform float press, time;
      void main() {
        float x = p.x/(.3+.7*press);
        float y = p.y-.13-.065*x*x;
        float glint = exp(-650.*y*y-15.*x*x);
        float wash = exp(-7.*x*x-12.*(y-.14)*(y-.14));
        float ripple = .5+.5*sin(36.*length(vec2(x*.72,y))-time*3.);
        gl_FragColor = vec4(.35,.83,1.,press*(.87*glint+(.13+.12*ripple)*wash));
        #include <colorspace_fragment>
      }
    `,
  }))
  mesh.rotation.x = -Math.PI/2
  group.add(mesh)
  function update(shield: THREE.Mesh, amount: number, elapsed: number) {
    group.visible = shield.visible && amount > 0
    group.position.set(shield.position.x,.009,shield.position.z)
    group.rotation.y = shield.rotation.y
    press.value = amount
    time.value = elapsed
  }
  return { group, update }
}
