import * as THREE from 'three'
import { PERIMETER } from '../sim/fourCorners'

// A continuous apron, three ridgelines and scattered basalt share one static mesh.
export function plateauGeometry() {
  const vertices: number[] = []
  const indices: number[] = []
  let seed = 82391
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function join(start: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = start + i, b = start + (i + 1) % count
      indices.push(a, b, a + count, b, b + count, a + count)
    }
  }
  const samples = 112
  const edge = PERIMETER.flatMap((a, i) => {
    const b = PERIMETER[(i + 1) % PERIMETER.length]
    return Array.from({ length: samples }, (_, j) =>
      new THREE.Vector2(a.x, a.z).lerp(new THREE.Vector2(b.x, b.z), j / samples))
  })
  // Radius zero follows the precise court cutout. Valleys separate the silhouettes.
  const rings = [[0,0], [24,.09], [33,.3], [47,1.65], [62,.3],
    [90,5], [110,2], [154,12], [180,4], [224,21]]
  // Keep triangles touching the camera plane beneath the near clip at rear view.
  for (const p of edge) vertices.push(p.x, 0, p.y)
  rings.forEach(([radius, height], row) => {
    edge.forEach(p => {
      const angle = Math.atan2(p.y, p.x)
      const scale = radius ? radius / p.length() : 1.003
      const ridge = .79 + .26*Math.sin(7*angle+row) + .15*Math.cos(17*angle-row)
        + .09*Math.sin(42*angle+row) + .16*random() + .06*Math.cos(112*angle)
      vertices.push(p.x*scale, height*ridge, p.y*scale)
    })
    join(row*edge.length, edge.length)
  })

  function rock(x: number, z: number, width: number, height: number) {
    const start = vertices.length / 3
    const count = 7
    const tilt = random() * 1.2 - .6
    for (const [level, taper] of [[-.3,1], [.22,.92], [.93,.55]]) {
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count
        const r = width * taper * (.78 + .35*random())
        vertices.push(x + r*Math.cos(angle) + tilt*level*width,
          height*(level + .10*random() + .085*Math.cos(angle)), z + .73*r*Math.sin(angle))
      }
    }
    join(start, count)
    join(start + count, count)
    const top = start + 2*count
    for (let i = 1; i < count-1; i++) indices.push(top, top+i, top+i+1)
  }
  for (let i = 0; i < 420; i++) {
    const p = edge[Math.floor(random()*edge.length)].clone()
    const width = .12 + 1.55 * random()**4
    p.setLength(p.length() + 1.8*width + 21*random()**2)
    rock(p.x, p.y, width, width*(.34 + .56*random()))
  }
  // Asymmetric landmarks along the flanks and behind the starting seat.
  for (const [x,z,w,h] of [[61,-10,4,18], [55,70,7,29], [-18,57,3,12]]) {
    rock(x,z,w,h)
    rock(x-w*.8,z,w*.52,h*.45)
    rock(x+w*.7,z-1,w*.65,h*.28)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

export const plateauShader = `
  void main() {
    vec3 normal = normalize(cross(dFdx(world),dFdy(world)));
    vec2 uv = world.xz + world.y*vec2(.16,.29);
    float graininess = cloud(uv*5.);
    float grit = noiseAt(uv*95.);
    float fracture = abs(noiseAt(uv*.9 + .3*graininess)-.5);
    float crack = 1.-smoothstep(0.,.024+fwidth(fracture),fracture);
    float light = max(0.,dot(normal,normalize(vec3(-.8,.32,-.46))));
    vec3 basalt = vec3(.016,.012,.026)*(.16+graininess*graininess*1.5+.45*grit);
    basalt += vec3(.135,.061,.043)*light*light*graininess;
    basalt *= 1.-.72*crack;
    basalt += vec3(.14,.043,.012)*crack*smoothstep(.75,.88,graininess);
    float distanceXZ = length(world.xz-cameraPosition.xz);
    float fog = 1.-exp(-.012*distanceXZ);
    vec3 haze = mix(vec3(.087,.032,.12),vec3(.24,.086,.27),smoothstep(60.,250.,distanceXZ));
    float mist = smoothstep(24.,130.,distanceXZ)*exp(-max(world.y,0.)*.19);
    gl_FragColor = vec4(mix(basalt,haze,fog) + mist*vec3(.12,.05,.13),1.);
    #include <colorspace_fragment>
  }
`
