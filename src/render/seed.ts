import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Life } from './life'
import { COURT, HOME_SEED_OFFSET } from '../tuning'
import { SEATS, direction, tileHeading, TILE_COUNT } from '../sim/fourCorners'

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
    uniform float unfolding;
    void main() {
      seed = position;
      float tip = smoothstep(-.55,1.,seed.y);
      float roll = (1.-unfolding)*tip;
      float a = roll*2.3;
      seed.xz = mat2(cos(a),sin(a),-sin(a),cos(a))*seed.xz*(1.-.67*roll);
      seed.y -= .56*roll;
      facing = normalMatrix * normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(seed,1.);
    }
  `,
  fragmentShader: `
    uniform vec3 tint;
    uniform float phase, petals, energy, reveal;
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
      #ifdef HOME
        // At arm's length the veins and translucent folds resolve separately.
        float ridge = .5+.5*cos(fold+.4*sin(8.*h+phase));
        float thread = pow(ridge,17.);
        float lace = pow(.5+.5*cos(6.*fold+2.*sin(12.*h+phase)),9.);
        vec3 ice = mix(vec3(.006,.045,.2),vec3(.045,.58,.88),inner*flame);
        color = ice*(.55+heart)+vec3(.26,.94,1.)*(.65*thread+.12*lace*ridge+.5*skin);
        color += vec3(.42,.45,.89)*heart*heart + .45*pow(skin,3.);
      #endif
      vec3 bud = vec3(.012,.009,.023)+tint*(.027*inner+.07*skin);
      gl_FragColor = vec4(mix(bud,color,energy),reveal);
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
  const home = seat === 0
  const reveal = { value: 1 }, feeding = { value: 0 }
  const forward = direction(SEATS[0].heading)
  const origin = new V(forward.x,0,forward.z).multiplyScalar(home ? HOME_SEED_OFFSET : 0)
  const toward = new THREE.Vector2()
  const energy = { value: 1 }, unfolding = { value: 1 }
  const seed = new THREE.Mesh(seedGeometry(seat), new THREE.ShaderMaterial({
    ...petalShader, defines: home ? { HOME: 1 } : {}, transparent: home, uniforms: { reveal, tint: { value: tint }, phase, energy, unfolding, petals: { value: 4+seat } },
  }))
  seed.position.y = COURT.ballAltitude
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo, color: tint, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  glow.scale.setScalar(4.3)
  glow.position.copy(seed.position)
  glow.renderOrder = -3
  if (home) {
    seed.position.copy(origin)
    seed.rotation.y = -SEATS[0].heading*Math.PI/180
    seed.rotation.x = -.6
    seed.renderOrder = -4
  }
  core.add(seed, glow)

  const inward = { value: -1 }
  const sap = new THREE.ShaderMaterial({
    defines: seat === 0 ? { INSIDE: 1 } : {},
    transparent: seat === 0, depthWrite: seat !== 0,
    blending: seat === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { phase, inward, reveal, feeding, toward: { value: toward }, origin: { value: origin }, tint: { value: tint }, intensity: { value: 1 } },
    vertexShader: `
      uniform vec3 origin;
      uniform vec2 toward;
      varying float distanceFromSeed, alignment;
      void main() {
        vec3 offset = position-origin;
        distanceFromSeed = length(offset);
        alignment = dot(toward,offset.xz/max(.001,length(offset.xz)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float phase, intensity, inward, reveal, feeding;
      uniform vec3 tint;
      varying float distanceFromSeed, alignment;
      void main() {
        float wave = pow(.5+.5*sin(phase-distanceFromSeed*.46),7.);
        float fade = 1.-smoothstep(3.6,5.85,distanceFromSeed);
        float d = distanceFromSeed - 5.*(1.-inward);
        float returning = step(0.,inward)*exp(-3.6*d*d);
        vec3 light = tint*(.28+.71*wave)+.19*wave + (tint+.32)*returning*3.;
        #ifdef INSIDE
          float nearFade = smoothstep(.85,2.,distanceFromSeed);
          float flow = pow(.5+.5*cos(10.*distanceFromSeed-7.*phase),5.);
          float channel = feeding*smoothstep(.68,.97,alignment);
          float sap = reveal*(.12+.24*wave+.32*returning+.6*flow*channel);
          vec3 lightBlue = mix(tint,vec3(.38,1.,.91),flow*channel);
          gl_FragColor = vec4(lightBlue,fade*intensity*(sap+nearFade*(.018*wave+.19*returning)));
        #else
          float vessels = feeding*smoothstep(.62,.96,alignment);
          light += tint*vessels*(.78+1.6*pow(.5+.5*cos(5.*distanceFromSeed-phase*5.),4.));
          gl_FragColor = vec4(light*fade*intensity,1.);
        #endif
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
    const thickness = home ? .012 : .037
    const fork = at(3.05+.46*bend,.008,4*bend)
    if (home) {
      // A raised cradle fans out from the bud and joins each sector's roots.
      const near = (r: number,y: number,a: number) => at(r,y,a).add(origin)
      roots.push(strand([near(.07,.24,-12),near(.18,.11,18*bend),near(.32,.035,-14*bend),
        near(.64,.014,8*bend),at(1.93,.012,6*bend),fork],thickness))
      for (const side of [-1,1]) {
        roots.push(strand([near(.16,.13,18*bend),near(.26,.048,side*23),
          near(.42,.018,side*19+7*bend),near(.71,.012,side*16),near(1.1,.009,side*9)],.006))
      }
    }
    roots.push(strand([...(home ? [] : [at(.04,.08),at(1,.012,-6*bend),at(2.1,.009,6*bend)]),fork,
      at(3.91,.007,1-5*bend),at(4.18,.006,2-6*bend),at(reach,.005,4*bend)],thickness))
    roots.push(strand([fork,at(3.8,.006,8*bend),at(reach-.2,.004,8)],thickness*.45))
    const joint = at(2.36,.86,3)
    const tip = at(2.95,1.78,-1)
    // The home camera is only metres from these vessels.
    const limb = (points: THREE.Vector3[], width: number) =>
      strand(points,width*(seat === 0 ? .38 : 1))
    const branches = [
      limb([at(.03,.12),at(.68,.32,-8),at(1.55,.73+.24*bend,1),joint,tip,at(2.25,3.27,4)],.061),
      limb([joint,at(3,.93,1),at(3.5,1.24,-4),at(3.8,1.28,-8)],.041),
      limb([joint,at(3.16,1.26,6),at(3.49,1.91,8)],.034),
      limb([at(2.95,1.78,-1),at(2.02,2.04,2),at(1.54,2.22,3),at(1.34,3.7,6)],.026),
      limb([tip,at(2.95,2.16,-5),at(3.08,2.5,-8)],.032),
    ]
    const mesh = new THREE.Mesh(mergeGeometries(branches),sap)
    core.add(mesh)
    forks.push(mesh)
  }
  if (home) {
    // Curl the fine roots around the underside of the seed as well.
    for (let i=0; i<11; i++) {
      const at = (r: number,y: number,offset: number) => {
        const d = direction(SEATS[0].heading+94+i*17+offset)
        return new V(d.x*r,y,d.z*r).add(origin)
      }
      const bend = Math.sin(i*7.7)
      const fork = at(.36,.022,9*bend)
      roots.push(strand([at(.09,.23,-8),at(.21,.074,-13*bend),fork,at(.61,.017,-4*bend),
        at(.77+.12*bend,.008,7*bend)],.009))
      roots.push(strand([fork,at(.49,.011,10*bend+8),at(.64,.009,15*bend+5)],.004))
    }
  }
  const rootMesh = new THREE.Mesh(mergeGeometries(roots),sap)
  core.add(rootMesh)
  function update(life: Life, visibility: number, aim: number) {
    reveal.value = home ? visibility : 1
    seed.visible = reveal.value > 0
    feeding.value = home ? life.feeding : life.preparing
    const d = direction(aim)
    toward.set(d.x,d.z)
    const { breath, fold, sleep, returnLight, roots, branches } = life
    unfolding.value = fold
    energy.value = life.energy*(1+.38*returnLight+.22*Math.sin(sleep*Math.PI))
    const swell = .082*breath + .1*returnLight
    const lift = .065*breath
    const width = .54+.46*fold+swell
    seed.scale.set(width,.34+.66*fold+lift,width)
    seed.position.y = .34+fold*(COURT.ballAltitude-.34)+lift
    if (home) {
      seed.scale.multiplyScalar(.31*(1-.21*life.contraction))
      seed.position.y = .12+.235*fold+.018*breath-.025*life.contraction
      energy.value *= .88+.12*breath+.16*life.feeding
    }
    glow.position.copy(seed.position)
    glow.visible = life.energy > 0
    glow.material.opacity = life.energy*(.53+.15*breath+.3*returnLight)
    glow.scale.setScalar(4.3*(.32+.68*fold+.22*returnLight))
    if (home) {
      glow.scale.multiplyScalar(.37)
      glow.material.opacity *= visibility
      glow.visible = glow.visible && visibility > 0
    }
    inward.value = sleep > 0 && sleep < 1 ? sleep : life.inward
    sap.uniforms.intensity.value = roots*(1+1.4*(1-branches))
    rootMesh.visible = roots > 0
    rootMesh.scale.set(roots,1,roots)
    rootMesh.position.copy(origin).multiplyScalar(1-roots)
    forks.forEach((mesh,i) => {
      const reach = branches*life.intactAt(i)
      mesh.visible = reach > 0 && (!home || inward.value >= 0)
      mesh.scale.set(reach,reach*(1+.036*Math.sin(phase.value-.85)),reach)
    })
  }
  return { core, update }
}
