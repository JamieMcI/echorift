import * as THREE from 'three'
import { degToRad } from '../angles'
import { SEATS, TILE_ANGLE, direction, tileHeading } from '../sim/fourCorners'
import { FORTRESS } from '../tuning'

function tileGeometry(seat: number, tile: number, row: number): THREE.BufferGeometry {
  const vertices = []
  const indices = []
  const uv = []
  const elevations = [0,1,10,19.5,28.5,29.5]
  for (let y = 0; y <= 5; y++) {
    for (let x = 0; x <= 6; x++) {
      uv.push(x / 6, elevations[y] / 29.5)
      const bevel = seat !== 0 && (x === 0 || x === 6 || y === 0 || y === 5)
      const radius = FORTRESS.glass - (bevel ? .065 : 0)
      const pitch = degToRad(row * 30 + .25 + elevations[y])
      const radial = direction(tileHeading(seat, tile) + (x / 6 - 0.5) * (TILE_ANGLE - 0.8))
      vertices.push(radial.x * radius * Math.cos(pitch), radius * Math.sin(pitch),
        radial.z * radius * Math.cos(pitch))
      if (x < 6 && y < 5) {
        const i = y * 7 + x
        indices.push(i, i + 1, i + 7, i + 1, i + 8, i + 7)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

const plateVertex = `
  varying vec3 local, eye;
  varying vec2 panel;
  void main() {
    local = position;
    panel = uv;
    vec4 view = modelViewMatrix * vec4(position,1.);
    eye = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`

const plateFragment = `
  varying vec3 local, eye;
  varying vec2 panel;
  uniform float breath, phase, warning, warmth;
  uniform vec3 tint;
  uniform sampler2D grainMap;
  uniform mat4 modelMatrix;
  void main() {
    // A clipped corner and a rounded shoulder on each existing plate.
    vec2 d = (.5-abs(panel-.5))*vec2(1.,1.45);
    float edge = min(min(d.x,d.y),.707*(d.x+d.y-.10));
    float aa = max(.003,fwidth(edge));
    float rim = 1.-smoothstep(.006,.036+aa,edge);
    float wave = pow(max(0.,cos(phase-local.y*1.35)),12.);
    vec3 hot = mix(tint,vec3(1.),.095);
    #ifdef INSIDE
      float side = 1.-abs(normalize(eye).z);
      float grazing = smoothstep(.045,.23,side);
      float shine = grazing*(.026+.27*rim)*breath;
      vec3 glass = mix(tint,hot,rim);
      glass += warning*vec3(.55,.65,.75);
      gl_FragColor = vec4(mix(glass,vec3(1.,.32,.08),step(warning,warmth)*min(1.,warmth*6.)),
        .006+shine+(.17+.19*rim)*warning+.25*warmth);
    #else
      vec2 st = (local.xz + local.y*vec2(.37,.54))/256.;
      float mineral = texture2D(grainMap,st*6.).r;
      float fleck = texture2D(grainMap,st*31.).r;
      float vein = 1.-smoothstep(.01,.065,abs(mineral+.22*fleck-.6));
      vec3 n = normalize(local);
      float sky = smoothstep(.38,.94,n.y);
      float fresnel = pow(1.-abs(dot(n,normalize(cameraPosition-modelMatrix[3].xyz-local))),3.);
      float bevel = 1.-smoothstep(.015,.085+aa,edge);
      float glint = smoothstep(.31,.92,panel.y+.17*sin(local.x*4.));
      float base = exp(-local.y*2.3);
      float flare = .5+.5*sin(local.x*3.8+local.z*3.+mineral*2.);
      float fire = breath*(.053+(.30+.88*flare)*base+.23*exp(-max(edge,0.)*10.));
      vec3 stone = vec3(.014,.007,.014)+tint*fire*(.48+.8*mineral+.38*fleck);
      stone += vec3(.14,.13,.19)*(sky*.55+fresnel)*(.44+fleck*.6);
      stone += tint*vein*(.027+.15*base);
      stone += hot*bevel*(.025+.17*glint)*(.6+mineral);
      stone += (tint+.044)*rim*breath*(.34+.59*wave+.6*base);
      stone += hot*base*base*flare*breath*.41;
      stone += vec3(1.,.32,.07)*warmth;
      stone *= smoothstep(-.018,.012+aa,edge);
      gl_FragColor = vec4(stone,1.);
    #endif
    #include <colorspace_fragment>
  }
`

export function createArmor(seat: number, grainMap: { value: THREE.Texture }, halo: THREE.Texture) {
  const inside = seat === 0
  const tint = new THREE.Color([SEATS[0].color, 0x0ddc78, 0xff720c, 0x9e42ff][seat])
  const breath = { value: 1 }
  const phase = { value: 0 }
  function plate(tile: number, row: number) {
    const material = new THREE.ShaderMaterial({
      defines: inside ? { INSIDE: 1 } : {},
      uniforms: { grainMap, tint: { value: tint }, breath, phase, warning: { value: 0 }, warmth: { value: 0 } },
      transparent: inside, depthWrite: !inside, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: plateVertex, fragmentShader: plateFragment,
    })
    return new THREE.Mesh(tileGeometry(seat, tile, row), material)
  }

  const core = new THREE.Group()
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.62, 1),
    new THREE.ShaderMaterial({
      uniforms: { tint: { value: tint }, strength: { value: 1 } },
      vertexShader: `
        varying vec3 face, bary;
        void main() {
          vec4 view = modelViewMatrix * vec4(position,1.);
          face = view.xyz;
          // OctahedronGeometry is non-indexed, so each triple is one facet.
          bary = vec3(0.);
          bary[gl_VertexID % 3] = 1.;
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        uniform float strength;
        varying vec3 face, bary;
        void main() {
          vec3 n = normalize(cross(dFdx(face),dFdy(face)));
          float flash = max(0.,dot(n,normalize(vec3(-.46,.57,.73))));
          float edge = min(bary.x,min(bary.y,bary.z));
          float seam = 1.-smoothstep(0.,max(.03,fwidth(edge)*.86),edge);
          vec3 gem = tint*(.24+flash*flash*1.6) + (tint+.48)*(pow(flash,9.)+seam*.64);
          gl_FragColor = vec4(vec3(.014,.019,.028)+strength*gem,1.);
          #include <colorspace_fragment>
        }
      `,
    }))
  crystal.scale.y = 1.28
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo, color: tint, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  glow.scale.setScalar(3.9)
  core.add(crystal, glow)

  function update(elapsed: number, alive: boolean) {
    phase.value = elapsed*1.22 + seat*1.7
    breath.value = 1+.18*Math.sin(phase.value)
    crystal.rotation.set(.35, elapsed*.38+seat, .16)
    crystal.material.uniforms.strength.value = alive ? breath.value : 0
    glow.visible = alive
    glow.material.opacity = .48*breath.value
  }
  return { core, plate, update }
}
