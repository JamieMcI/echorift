import * as THREE from 'three'
import { BANK_LIFETIME, type FourCorners } from '../sim/fourCorners'

export const honeycomb = `
  float hexLine(vec2 p, float width) {
    // Two offset rows of centers form a hexagonal lattice fixed to the glass.
    vec2 spacing = vec2(1., 1.73205);
    vec2 a = mod(p + .5 * spacing, spacing) - .5 * spacing;
    vec2 b = mod(p, spacing) - .5 * spacing;
    vec2 local = dot(a,a) < dot(b,b) ? a : b;
    vec2 q = abs(local);
    float edge = max(q.x, dot(q,vec2(.5,.866025)));
    float aa = clamp(fwidth(edge),.005,.12);
    return smoothstep(.5-width-aa,.5-.4*width+aa,edge);
  }
`

// Reuse the struck pane's exact geometry. Its local XY coordinates are in meters
// on both the upright walls and the rotated ceiling.
function createRipple() {
  const center = new THREE.Vector3()
  const tint = new THREE.Color()
  const progress = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { center: { value: center }, tint: { value: tint }, progress },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 pane;
      void main() {
        pane = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 pane;
      uniform vec3 center, tint;
      uniform float progress;
      ${honeycomb}
      void main() {
        float line = hexLine(pane/.42,.05);
        float distanceToHit = length(pane - center.xy);
        float front = .12 + 2.35 * (1. - pow(1.-progress,2.));
        float wave = 1. - smoothstep(.06,.7,abs(distanceToHit-front));
        float glow = exp(-distanceToHit*1.7) * (1.-progress);
        float strength = (wave + glow) * (1.-smoothstep(.18,1.,progress));
        gl_FragColor = vec4(tint, (.12+.83*line)*strength);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
  mesh.renderOrder = 5
  return { mesh, center, tint, progress }
}

export function createBankRipples(walls: THREE.Mesh[], ceiling: THREE.Mesh) {
  const pool: ReturnType<typeof createRipple>[] = []
  return (state: FourCorners) => {
    for (const ripple of pool) ripple.mesh.visible = false
    state.banks.forEach((bank, i) => {
      const pane = bank.surface === 'ceiling' ? ceiling : walls[bank.surface]
      if (!pane.visible) return
      const ripple = pool[i] ?? (pool[i] = createRipple())
      if (ripple.mesh.parent !== pane) {
        ripple.mesh.geometry = pane.geometry
        pane.add(ripple.mesh)
      }
      ripple.mesh.visible = true
      pane.worldToLocal(ripple.center.set(bank.p.x, bank.y, bank.p.z))
      ripple.tint.setHex(bank.color)
      ripple.progress.value = Math.min(1, (state.elapsed - bank.since) / BANK_LIFETIME)
    })
  }
}
