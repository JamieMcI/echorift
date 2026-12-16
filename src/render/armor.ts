import * as THREE from 'three'
import { degToRad } from '../angles'
import { SEATS, TILE_ANGLE, direction, tileHeading } from '../sim/fourCorners'
import type { Life } from './life'
import { createSeed } from './seed'
import { FORTRESS } from '../tuning'

function tileGeometry(seat: number, tile: number, row: number): THREE.BufferGeometry {
  const vertices = []
  const indices = []
  const uv = []
  // Curved lips overlap vertically within a sector. The two azimuth
  // boundaries stay fixed, even when the adjacent sector is missing.
  const cols = 12, rows = 10
  const style = Math.sin(tile*4.35+seat)
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      const u = x/cols, v = y/rows
      uv.push(u,v)
      const arch = Math.sin(Math.PI*u)
      const tip = arch*(1+.42*style*(2*u-1))
      const bottom = row === 0 ? .18 : row*30+2-(13+style*4)*tip
      const top = row === 2 ? 89.95 : (row+1)*30+4-4*tip
      const pitch = degToRad(seat === 0 ? row*30+.25+29.5*v : bottom+(top-bottom)*v)
      const curl = .13*tip*(1-v)**3 + .07*arch*Math.sin(Math.PI*v)
      const radius = FORTRESS.glass + (seat === 0 ? 0 : curl-.12*v-.055*(1-arch))
      const sweep = seat === 0 ? 0 : arch*(v-.5)*3.8*style
      const radial = direction(tileHeading(seat,tile)+(u-.5)*(TILE_ANGLE-.38)+sweep)
      vertices.push(radial.x*radius*Math.cos(pitch),radius*Math.sin(pitch),radial.z*radius*Math.cos(pitch))
      if (x < cols && y < rows) {
        const i = y*(cols+1)+x
        indices.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1)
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
  uniform float phase, opening, recoil;
  void main() {
    local = position;
    // Fold toward the root of the plate without crossing an azimuth boundary.
    local.y *= opening;
    local.xz *= .68+.32*opening;
    #ifndef INSIDE
      float flex = sin(phase-length(position.xz)*.29-position.y*.48);
      local *= 1.+(.014*flex-.092*recoil)*sin(uv.x*3.14159)*(1.-uv.y);
    #endif
    panel = uv;
    vec4 view = modelViewMatrix * vec4(local,1.);
    eye = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`

const plateFragment = `
  varying vec3 local, eye;
  varying vec2 panel;
  uniform float breath, phase, warning, warmth, opening, ripple, recoil, loss;
  uniform vec3 tint;
  uniform sampler2D grainMap;
  uniform mat4 modelMatrix;
  void main() {
    // A clipped corner and a rounded shoulder on each existing plate.
    vec2 d = (.5-abs(panel-.5))*vec2(1.,1.45);
    float edge = min(min(d.x,d.y),.707*(d.x+d.y-.055));
    float aa = max(.003,fwidth(edge));
    float rim = 1.-smoothstep(.006,.036+aa,edge);
    float wave = pow(.5+.5*sin(phase-1.95-local.y*.24),7.);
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
      float lobe = sin(3.14159*panel.x);
      float highlight = exp(-32.*pow(abs(panel.y-.18-.23*lobe),2.))*lobe;
      float shadow = smoothstep(.0,.32,1.-panel.y);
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
      stone = stone*(.42+.58*shadow) + vec3(.11,.1,.19)*highlight*(.34+.55*sky);
      float opacity = mix(.57,.965,smoothstep(.0,.7,sky+bevel+fresnel));
      gl_FragColor = vec4(stone,opacity);
    #endif
    float response = ripple+.42*recoil+.62*loss;
    gl_FragColor.rgb += hot*response*(.24+.66*rim);
    #ifdef INSIDE
      float halo = sin(3.14159*panel.x)*sin(3.14159*panel.y);
      gl_FragColor.a += response*(.055*halo+.052*rim)+.065*rim*(1.-opening);
    #endif
    gl_FragColor.a *= opening*(1.-.65*loss);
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
      uniforms: {
        opening: { value: 1 }, ripple: { value: 0 }, recoil: { value: 0 }, loss: { value: 0 },
        grainMap, tint: { value: tint }, breath, phase, warning: { value: 0 }, warmth: { value: 0 } },
      transparent: true, depthWrite: !inside, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: plateVertex, fragmentShader: plateFragment,
    })
    const mesh = new THREE.Mesh(tileGeometry(seat, tile, row), material)
    if (!inside) mesh.renderOrder = -2
    return mesh
  }

  const seed = createSeed(seat,tint,phase,halo)
  function update(life: Life, visibility = 0, aim = 0) {
    phase.value = life.phase
    breath.value = 1+.21*Math.sin(life.phase-1.95)
    seed.update(life,visibility,aim)
  }
  return { core: seed.core, plate, update }
}
