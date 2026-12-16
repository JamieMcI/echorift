import { HOME_STONE_RADIUS } from '../tuning'
import * as THREE from 'three'
import { PERIMETER } from '../sim/fourCorners'

// A continuous apron, three ridgelines and scattered basalt share one static mesh.
export function plateauGeometry(stamp: (x: number, z: number, width: number) => void) {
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

  function rock(x: number, z: number, width: number, height: number, shard = false) {
    stamp(x, z, width)
    const start = vertices.length / 3
    const count = 7
    const tilt = random() * 1.2 - .6
    for (const [level, taper] of [[-.3,1], [.22,.92], [.93,shard ? .08 : .55]]) {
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
  // Small splinter groups occupy the flat strip just outside the trim.
  const shardStart = vertices.length / 3
  for (let i = 0; i < 52; i++) {
    const p = edge[Math.floor(random()*edge.length)].clone()
    p.setLength(p.length() + .7 + 4*random())
    for (let j = 0; j < 3; j++) {
      const width = .04 + .15*random()
      rock(p.x + .4*random()-.2, p.y + .4*random()-.2, width, width*(.65+1.65*random()), true)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  const shards = new Uint8Array(vertices.length / 3)
  shards.fill(1, shardStart)
  geometry.setAttribute('shard', new THREE.BufferAttribute(shards, 1))
  geometry.setIndex(indices)
  return geometry
}

export const plateauShader = `
  uniform sampler2D slabs, contacts;
  uniform vec4 home;
  uniform float span, extent, limit;
  varying float glass;
  void main() {
    vec3 normal = normalize(cross(dFdx(world),dFdy(world)));
    vec2 p = world.xz;
    if (length(p-home.xy) <= ${HOME_STONE_RADIUS}) discard;
    float distanceXZ = length(p-cameraPosition.xz);
    float detail = 1.-smoothstep(6.,32.,distanceXZ);
    vec2 uv = p + world.y*vec2(.16,.29);
    float graininess = cloud(uv*5.);
    float grit = noiseAt(uv*118.);
    float light = max(0.,dot(normal,normalize(vec3(-.8,.32,-.46))));
    vec3 basalt = vec3(.016,.014,.015)*(.16+graininess*graininess*1.5+.45*grit);
    basalt += vec3(.135,.061,.043)*light*light*graininess;

    // Distort the plates at two scales and pick out the sunward lip.
    vec2 warp = vec2(graininess,noiseAt(uv*11.))-.5;
    vec2 rock = uv + .34*(vec2(noiseAt(uv*1.23),noiseAt(uv.yx*1.7))-.5) + .15*warp + .012*(grit-.5);
    vec2 plate = texture2D(slabs,rock/11.).rg;
    float chip = texture2D(slabs,rock.yx/3.7).r;
    float gap = plate.r - .017 - .044*graininess;
    float aa = clamp(fwidth(gap),.01,.12);
    float crack = 1.-smoothstep(-aa,aa,gap);
    float slope = texture2D(slabs,(rock+vec2(.023,.014))/11.).r - plate.r;
    float lip = (1.-smoothstep(.0,.075+aa,abs(gap-.045)))*smoothstep(0.,.042,slope);
    float strata = noiseAt(vec2(uv.x+uv.y*.4,uv.y-uv.x*.4)*vec2(10.,74.)+warp+plate.g*4.);
    float pits = smoothstep(.64,.88,grit);
    basalt *= mix(1.,(.46+plate.g)*(.68+.64*strata)*(1.-.64*pits),detail);
    basalt += vec3(.1,.081,.066)*lip*detail*(.25+grit);
    basalt *= 1.-detail*(.88*crack+.12*(1.-smoothstep(.02,.13,chip)));
    basalt += vec3(.34,.064,.006)*crack*smoothstep(.7,.84,graininess)*detail;

    float shadow = texture2D(contacts,p/span+.5).r;
    basalt *= 1.-.89*shadow*(1.-smoothstep(.03,.36,world.y));
    vec3 reflected = reflect(normalize(world-cameraPosition),normal);
    vec3 dusk = vec3(.048,.031,.023)*smoothstep(-.2,.65,reflected.y);
    basalt = mix(basalt, .16*basalt + dusk + vec3(.16,.096,.064)*pow(light,8.), glass);

    // Share the floor's exact world-space seam, fading it into the outer rock.
    vec2 q = abs(p);
    float margin = max(max(q.x,q.y)-extent,(q.x+q.y-limit)*.7071);
    float vein = goldVein(p,cloud(p*3.8));
    basalt += vec3(.44,.15,.018)*vein*(1.-smoothstep(0.,3.5,margin))
      * (1.-crack)*smoothstep(.27,.5,graininess)*(1.-smoothstep(.05,.1,world.y));
    float fog = 1.-exp(-.012*distanceXZ);
    vec3 haze = mix(vec3(.036,.032,.035),vec3(.17,.067,.046),smoothstep(60.,250.,distanceXZ));
    float mist = smoothstep(24.,130.,distanceXZ)*exp(-max(world.y,0.)*.19);
    gl_FragColor = vec4(mix(basalt,haze,fog) + mist*vec3(.067,.036,.027),1.);
    #include <colorspace_fragment>
  }
`
