import * as THREE from 'three'
import { basaltMap, contactMap } from './basalt'
import { plateauGeometry, plateauShader } from './plateau'
import { degToRad } from '../angles'
import { direction, SEATS } from '../sim/fourCorners'
import { CLOUD_DRIFT_DEG_PER_SECOND, HOME_SEED_OFFSET, HOME_STONE_RADIUS } from '../tuning'

// One repeatable, mipmapped noise source for mineral grain and cloud bands.
function grainTexture() {
  const size = 256
  const data = new Uint8Array(size * size)
  let seed = 97213
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const vertexShader = `
  #ifdef PLATEAU
    attribute float shard;
    varying float glass;
  #endif
  varying vec3 world;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    world = p.xyz;
    #ifdef PLATEAU
      glass = shard;
    #endif
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`

const grain = `
  varying vec3 world;
  uniform sampler2D grainMap;
  float noiseAt(vec2 p) { return texture2D(grainMap, p / 256.).r; }
  float cloud(vec2 p) {
    return .52 * noiseAt(p) + .27 * noiseAt(p * 2.17)
      + .14 * noiseAt(p * 5.32) + .07 * noiseAt(p * 12.1);
  }
  float goldVein(vec2 p, float mineral) {
    float seam = sin(p.x*.61-p.y*.24+1.6*cloud(p*.86)+.27*mineral);
    float lineWidth = max(.003,fwidth(seam));
    return (1.-smoothstep(0.,lineWidth,abs(seam))) * smoothstep(.48,.75,cloud(p*.43));
  }
`

export function observatory(scene: THREE.Scene, outline: THREE.Shape) {
  const grainMap = { value: grainTexture() }
  const cloudAxis = { value: new THREE.Vector2(1, -1) }
  // Fixed world bearing, independent of both camera rotation and cloud drift.
  const bearing = direction(SEATS[0].heading-35)
  const eclipse = new THREE.Vector3(bearing.x,Math.tan(degToRad(32)),bearing.z).normalize()
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
    uniforms: { grainMap, cloudAxis, eclipse: { value: eclipse } },
    side: THREE.BackSide, depthWrite: false, vertexShader,
    fragmentShader: grain + `
      uniform vec2 cloudAxis;
      uniform vec3 eclipse;
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        float h = max(0., ray.y);
        float sunset = exp(-h*8.);
        vec3 color = vec3(.0035,.003,.0037)+vec3(.59,.15,.064)*sunset;
        color += vec3(.046,.024,.022)*exp(-h*4.8);
        // Keep smoke close to the ridgeline, leaving the crown clear.
        vec2 uv = vec2(dot(ray.xz,cloudAxis),h);
        float ash = cloud(uv*vec2(9.,84.));
        float band = h-.105-.048*cloud(uv*5.);
        float smoke = smoothstep(.48,.75,ash)*exp(-340.*band*band);
        color = mix(color,vec3(.044,.031,.029),smoke*.76);

        // Signed angular distance from a 34 degree disc. Sample the
        // corona around a continuous circle so there is no longitude seam.
        float chord = length(ray-eclipse);
        float edge = chord-2.*sin(radians(8.5));
        float aa = max(.00035,.56*fwidth(edge));
        float outside = smoothstep(-aa,aa,edge);
        color = mix(vec3(.0026,.002,.0023),color,outside);
        if (abs(edge)<.19) {
          vec3 east = normalize(cross(eclipse,vec3(0.,1.,0.)));
          vec2 ring = normalize(vec2(dot(ray,east),dot(ray,cross(east,eclipse))));
          float d = max(0.,edge);
          float wind = cloud(ring*9.)-.5;
          float curl = wind*1.6+.36*sin(85.*d+wind*12.);
          vec2 strand = ring+vec2(-ring.y,ring.x)*curl*d*3.;
          float filament = cloud(strand*44.+ring*d*58.);
          float reach = .004+.022*smoothstep(.4,.79,wind+.5);
          float flare = pow(filament,3.)*exp(-d/reach)*outside;
          float rim = exp(-abs(edge)/max(.0012,aa))*.51;
          float halo = outside*(.073*exp(-d*58.)+.012*exp(-d*21.));
          color += vec3(1.,.64,.32)*(rim+halo+.58*flare)*(1.-smoothstep(.12,.19,d));
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.renderOrder = -10
  scene.add(sky)
  const reflections = Array.from({ length: 5 }, () => new THREE.Vector3())
  const colors = Array.from({ length: 5 }, () => new THREE.Color(0))
  const points = outline.getPoints()
  const extent = Math.max(...points.map(p => p.x))
  const limit = Math.max(...points.map(p => p.x + p.y))
  const blue = SEATS[0]
  const forward = direction(blue.heading)
  const home = new THREE.Vector4(blue.center.x,blue.center.z,forward.x,forward.z)
  const contacts = contactMap()
  scene.add(new THREE.Mesh(plateauGeometry(contacts.stamp), new THREE.ShaderMaterial({
    uniforms: {
      home: { value: home }, grainMap, slabs: { value: basaltMap() }, contacts: { value: contacts.texture },
      span: { value: contacts.span }, extent: { value: extent }, limit: { value: limit },
    },
    defines: { PLATEAU: 1 }, vertexShader, fragmentShader: grain + plateauShader, side: THREE.DoubleSide,
  })))
  const homeLight = { value: 0 }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2*extent, 2*extent, 48, 48), new THREE.ShaderMaterial({
    uniforms: { grainMap, home: { value: home }, homeLight, sources: { value: reflections }, tints: { value: colors }, limit: { value: limit } },
    vertexShader,
    fragmentShader: grain + `
      uniform vec3 sources[5], tints[5];
      uniform vec4 home;
      uniform float homeLight;
      uniform float limit;
      void main() {
        vec2 p = world.xz;
        float fromHome = length(p-home.xy);
        if (abs(p.x)+abs(p.y)>limit && fromHome > ${HOME_STONE_RADIUS}) discard;
        float mineral = cloud(p*3.8);
        float polish = noiseAt(p*vec2(55.,89.));
        vec3 color = vec3(.012,.009,.009)*(.32+mineral*mineral+polish*.28);
        // Broken gold inlay along irregular mineral boundaries.
        float gold = goldVein(p, mineral);
        color += vec3(.66,.25,.024)*gold*.68;
        if (homeLight > 0.) {
          vec2 delta = p-home.xy;
          float across = dot(delta,vec2(-home.w,home.z))+.12*(mineral-.5);
          float along = dot(delta,home.zw)-${HOME_SEED_OFFSET};
          float pool = exp(-9.*(across*across+along*along));
          float streak = exp(-85.*across*across-21.*(along+.13)*(along+.13));
          color += homeLight*vec3(.045,.48,.97)*(.13*pool+.7*streak)*(.22+mineral+.38*polish);
        }
        vec2 view = normalize(p-cameraPosition.xz);
        for (int i=0; i<5; i++) {
          vec2 delta = sources[i].xz-p;
          float along = dot(delta,view);
          float lateral = dot(delta,vec2(view.y,-view.x));
          float width = i<3 ? 2.4 : .38;
          float center = length(p-cameraPosition.xz)*sources[i].y/cameraPosition.y;
          float spread = (along-center) / (4.+center*.92);
          float side = (lateral+(mineral-.5)*width*.65)/width;
          float sheen = exp(-side*side-spread*spread) * smoothstep(-1.,1.,along);
          if (i<3) sheen *= smoothstep(.45,1.9,fromHome);
          color += tints[i]*sheen*(.08+.9*pow(mineral,3.)+.18*polish);
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  floor.rotation.x = -Math.PI/2
  scene.add(floor)
  return {
    grainMap,
    update(camera: THREE.Camera, energy: number[], elapsed: number, light: number) {
      homeLight.value = light
      sky.position.copy(camera.position)
      // Rotate only the cloud sampling axis around world Y, once per frame.
      const angle = degToRad(elapsed * CLOUD_DRIFT_DEG_PER_SECOND)
      const c = Math.cos(angle), s = Math.sin(angle)
      cloudAxis.value.set(c + s, s - c)
      SEATS.slice(1).forEach((seat, i) => {
        reflections[i].set(seat.center.x, 1.3, seat.center.z)
        colors[i].setHex([0x24e590,0xff7913,0xaa4bff][i]).multiplyScalar(1.55*energy[i+1])
      })
    },
    orb(index: number, position: THREE.Vector3, color: number) {
      reflections[index+3].copy(position)
      colors[index+3].setHex(color).multiplyScalar(1.65)
    },
  }
}
