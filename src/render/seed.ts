import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COURT } from '../tuning'
import { direction, tileHeading, TILE_COUNT } from '../sim/fourCorners'

const V = THREE.Vector3

// Flatten the base, taper the tip and twist several lobes around a curved spine.
function seedGeometry(seat: number) {
  const geometry = new THREE.SphereGeometry(1, 40, 28)
  const points = geometry.attributes.position
  const lean = [0, -.26, .3, -.16][seat]
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i)
    const angle = Math.atan2(z, x)
    const fold = Math.cos((4+seat)*angle - y*4.5)
    const radius = (.54 + .035*seat)*(1-.6*y)*(.91+.09*fold)
    points.setXYZ(i, x*radius + lean*y*y*(.6+.56*y), y*(.92+.05*seat), z*radius-.12*y)
  }
  geometry.computeVertexNormals()
  return geometry
}

const petalShader = {
  vertexShader: `
    varying vec3 seed, facing;
    void main() {
      seed = position;
      facing = normalMatrix * normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }
  `,
  fragmentShader: `
    uniform vec3 tint;
    uniform float phase, petals, energy;
    varying vec3 seed, facing;
    void main() {
      float h = seed.y;
      float angle = atan(seed.z+.12*h, seed.x);
      float fold = petals*angle - 4.5*h;
      float skin = pow(1.-abs(normalize(facing).z),2.);
      float inner = .5+.5*sin(fold+.55*sin(phase-h*2.));
      float flame = .5+.5*cos(2.*angle-5.*h+.85*cos(phase*.7));
      float light = (.28+inner*.6+flame*.55)*(1.+.13*sin(phase));
      float heart = exp(-4.*(h+.22)*(h+.22)) * (.14+.56*flame);
      vec3 color = tint*light + vec3(heart+.36*skin+.3*pow(inner,9.));
      gl_FragColor = vec4(mix(vec3(.018,.012,.025),color,energy),1.);
      #include <colorspace_fragment>
    }
  `,
}

// Taper each strand along its own curve. Batch all roots, and each sector's
// forks, so a broken sector can take its own filaments with it.
function strand(points: THREE.Vector3[], width: number) {
  const curve = new THREE.CatmullRomCurve3(points)
  const segments = points.length*4
  const geometry = new THREE.TubeGeometry(curve, segments, width, 5, false)
  const positions = geometry.attributes.position
  const point = new V()
  for (let i = 0; i <= segments; i++) {
    const center = curve.getPointAt(i/segments)
    for (let j = 0; j <= 5; j++) {
      const k = i*6+j
      point.fromBufferAttribute(positions,k).lerp(center,.82*i/segments)
      positions.setXYZ(k,point.x,point.y,point.z)
    }
  }
  return geometry
}

export function createSeed(seat: number, tint: THREE.Color, phase: { value: number }, halo: THREE.Texture) {
  const core = new THREE.Group()
  const energy = { value: 1 }
  const seed = new THREE.Mesh(seedGeometry(seat), new THREE.ShaderMaterial({
    ...petalShader, uniforms: { tint: { value: tint }, phase, energy, petals: { value: 4+seat } },
  }))
  seed.position.y = COURT.ballAltitude
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo, color: tint, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  glow.scale.setScalar(4.3)
  glow.position.copy(seed.position)
  glow.renderOrder = -3
  // Blue's eye is inside its own seed. Keep the view clear.
  if (seat !== 0) core.add(seed, glow)

  const sap = new THREE.ShaderMaterial({
    uniforms: { phase, tint: { value: tint }, intensity: { value: seat === 0 ? .075 : 1 } },
    vertexShader: `
      varying float distanceFromSeed;
      void main() {
        distanceFromSeed = length(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float phase, intensity;
      uniform vec3 tint;
      varying float distanceFromSeed;
      void main() {
        float wave = pow(.5+.5*sin(phase-distanceFromSeed*1.18),7.);
        float fade = 1.-smoothstep(3.6,5.85,distanceFromSeed);
        gl_FragColor = vec4((tint*(.28+.71*wave)+.19*wave)*fade*intensity,1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const roots = []
  const forks: THREE.Mesh[] = []
  for (let i = 0; i < TILE_COUNT; i++) {
    const heading = tileHeading(seat,i)
    function at(r: number, y: number, offset = 0) {
      const d = direction(heading+offset)
      return new V(d.x*r, y, d.z*r)
    }
    const reach = 5.1+.7*Math.sin(i*7+seat)
    const bend = Math.sin(3.7*i+seat)
    const thickness = seat === 0 ? .009 : .037
    const fork = at(3.05+.46*bend,.008,4*bend)
    roots.push(strand([at(.04,.08),at(1,.012,-6*bend),at(2.1,.009,6*bend),fork,
      at(3.91,.007,1-5*bend),at(4.18,.006,2-6*bend),at(reach,.005,4*bend)],thickness))
    roots.push(strand([fork,at(3.8,.006,8*bend),at(reach-.2,.004,8)],thickness*.45))
    if (seat === 0) continue
    const joint = at(2.36,.86,3)
    const tip = at(2.95,1.78,-1)
    const branches = [
      strand([at(.03,.12),at(.68,.32,-8),at(1.55,.73+.24*bend,1),joint,tip,at(2.25,3.27,4)],.061),
      strand([joint,at(3,.93,1),at(3.5,1.24,-4),at(3.8,1.28,-8)],.041),
      strand([joint,at(3.16,1.26,6),at(3.49,1.91,8)],.034),
      strand([at(2.95,1.78,-1),at(2.02,2.04,2),at(1.54,2.22,3),at(1.34,3.7,6)],.026),
      strand([tip,at(2.95,2.16,-5),at(3.08,2.5,-8)],.032),
    ]
    const mesh = new THREE.Mesh(mergeGeometries(branches),sap)
    core.add(mesh)
    forks.push(mesh)
  }
  const rootMesh = new THREE.Mesh(mergeGeometries(roots),sap)
  core.add(rootMesh)
  function update(alive: boolean, broken: ReadonlySet<number>) {
    energy.value = alive ? 1 : 0
    const swell = alive ? .055*Math.sin(phase.value) : 0
    const lift = alive ? .038*Math.sin(phase.value-.4) : 0
    seed.scale.set(1+swell,1+lift,1+swell)
    seed.position.y = COURT.ballAltitude + lift
    glow.visible = rootMesh.visible = alive
    glow.material.opacity = .53+.12*Math.sin(phase.value)
    forks.forEach((mesh,i) => { mesh.visible = alive && !broken.has(i) })
  }
  return { core, update }
}
