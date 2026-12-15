import * as THREE from 'three'
import { COURT, TRAIL_SAMPLES } from '../tuning'

export function createFireTrail() {
  // Each row is a pair of vertices across the flight path, newest first.
  const geometry = new THREE.PlaneGeometry(1, 1, 1, TRAIL_SAMPLES)
  const positions = geometry.getAttribute('position')
  if (positions instanceof THREE.BufferAttribute) positions.setUsage(THREE.DynamicDrawUsage)
  const tint = new THREE.Color()
  const time = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: tint }, time },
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
      uniform vec3 tint;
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
        gl_FragColor = vec4(tint*tint + .10*heat*core, light*fade);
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
    color: number, elapsed: number) {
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
