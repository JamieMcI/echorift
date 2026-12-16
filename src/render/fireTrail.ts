import * as THREE from 'three'
import { SEATS, type FourCorners } from '../sim/fourCorners'
import { inhaleStrength } from '../sim/inhale'
import { COURT, TRAIL_SAMPLES } from '../tuning'

export function createFireTrail() {
  // Each row is a pair of vertices across the flight path, newest first.
  const geometry = new THREE.PlaneGeometry(1, 1, 1, TRAIL_SAMPLES)
  const positions = geometry.getAttribute('position')
  if (positions instanceof THREE.BufferAttribute) positions.setUsage(THREE.DynamicDrawUsage)
  const tint = new THREE.Color()
  const time = { value: 0 }
  const pulls = new THREE.Vector4(0,0,0,0)
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: tint }, time, pulls: { value: pulls },
      seats: { value: SEATS.map(seat => new THREE.Color(seat.color)) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 ribbon;
      void main() {
        ribbon = vec2(uv.x*2.-1., uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 ribbon;
      uniform vec3 tint, seats[4];
      uniform vec4 pulls;
      uniform float time;
      void main() {
        float heat = ribbon.y;
        float age = 1.-heat;
        float phase = 13.*age - 6.*time;
        float curl = sin(phase + .6*sin(1.7*phase)) * age;
        float x = ribbon.x - .24*curl;
        float core = exp(-18.*x*x);
        float wisp = x + .34*age*sin(phase*.72 + 1.4);
        float light = .58*core + .23*exp(-4.*x*x) + .26*exp(-55.*wisp*wisp);
        float fade = heat * (1.-smoothstep(.65,1.,abs(ribbon.x)));
        vec3 color = tint*tint + .10*heat*core;
        // Interleave the colored wisps, leaving the head and reflection alone.
        vec3 threads = vec3(0.);
        float total = 0.;
        float strand = sin(2.8*x+age*17.);
        for (int i=0; i<4; i++) {
          if (pulls[i] <= 0.) continue;
          float stripe = smoothstep(-.55,.55,strand);
          float weight = sqrt(pulls[i])*(.04+.96*stripe);
          strand = -strand;
          threads += weight*seats[i]*seats[i];
          total += weight;
        }
        float amount = smoothstep(.06,.4,age)*min(.88,length(pulls)*1.3);
        color = mix(color,threads/max(.001,total)*1.65,amount);
        gl_FragColor = vec4(color,light*fade*(1.+.6*amount));
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  const side = new THREE.Vector3()
  const previous = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const tangent = new THREE.Vector3()

  function update(path: readonly THREE.Vector3Like[], head: THREE.Vector3, camera: THREE.Camera,
    color: number, state: FourCorners, weights?: number[]) {
    const elapsed = state.elapsed
    for (let i=0; i<4; i++) {
      pulls.setComponent(i,inhaleStrength(state.corners[i],elapsed) > 0 ? weights?.[i] ?? 0 : 0)
    }
    geometry.setDrawRange(0, path.length * 6)
    tint.setHex(color)
    time.value = elapsed
    previous.set(0, 0, 0)
    for (let i = 0; i <= path.length; i++) {
      const p = path[path.length - i] ?? head
      const newer = path[path.length - i + 1] ?? head
      const older = path[path.length - i - 1] ?? p
      tangent.subVectors(newer, older)
      eye.subVectors(camera.position, p)
      side.crossVectors(tangent, eye).normalize()
      // Keep the strip from twisting when a bank reverses screen direction.
      if (side.dot(previous) < 0) side.negate()
      previous.copy(side)
      side.multiplyScalar(COURT.ballRadius * (1.28 - i / TRAIL_SAMPLES))
      positions.setXYZ(i*2, p.x-side.x, p.y-side.y, p.z-side.z)
      positions.setXYZ(i*2+1, p.x+side.x, p.y+side.y, p.z+side.z)
    }
    positions.needsUpdate = true
  }
  return { mesh, update }
}
