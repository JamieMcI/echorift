import * as THREE from 'three'
import { SEATS } from '../sim/fourCorners'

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
  varying vec3 world;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    world = p.xyz;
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
`

export function observatory(scene: THREE.Scene, outline: THREE.Shape) {
  const grainMap = { value: grainTexture() }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
    uniforms: { grainMap },
    side: THREE.BackSide, depthWrite: false, vertexShader,
    fragmentShader: grain + `
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        float h = max(0., ray.y);
        vec3 color = mix(vec3(.086,.009,.18), vec3(.001,.002,.014), smoothstep(0.,.48,h));
        vec2 uv = vec2(ray.x-ray.z, ray.y);
        float bend = .19 + .13*uv.x*uv.x + .14*cloud(uv*4.);
        float mist = cloud(uv*vec2(12.,68.));
        float band = exp(-abs(h-bend)*16.);
        color += vec3(.23,.023,.32)*band*mist*mist;
        // A very large planet, mostly outside the neutral portrait view.
        float limb = dot(ray,normalize(vec3(-.96,1.64,-.12))) - .818;
        float disc = smoothstep(-.001,.001,limb);
        color = mix(color,vec3(.003,.002,.013)+.012*mist,disc);
        color += vec3(.27,.09,.46)*(exp(-abs(limb)*260.) + .21*exp(-abs(limb)*38.));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.renderOrder = -10
  scene.add(sky)
  const stars = []
  for (let i = 0; i < 1300; i++) {
    const y = (i + 1) / 1301
    const radial = Math.sqrt(1-y*y)
    const point = new THREE.Vector3(Math.cos(i*2.4)*radial, y, Math.sin(i*2.4)*radial)
    if (point.dot(new THREE.Vector3(-.96,1.64,-.12).normalize()) < .815) stars.push(point.multiplyScalar(220))
  }
  const skyPoints = new THREE.Points(new THREE.BufferGeometry().setFromPoints(stars),
    new THREE.PointsMaterial({ color: 0xe4d9ff, size: 1.45, sizeAttenuation: false, transparent: true, opacity: .62 }))
  scene.add(skyPoints)
  const reflections = Array.from({ length: 5 }, () => new THREE.Vector3())
  const colors = Array.from({ length: 5 }, () => new THREE.Color(0))
  const points = outline.getPoints()
  const extent = Math.max(...points.map(p => p.x))
  const limit = Math.max(...points.map(p => p.x + p.y))
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2*extent, 2*extent, 48, 48), new THREE.ShaderMaterial({
    uniforms: { grainMap, sources: { value: reflections }, tints: { value: colors }, limit: { value: limit } },
    vertexShader,
    fragmentShader: grain + `
      uniform vec3 sources[5], tints[5];
      uniform float limit;
      void main() {
        vec2 p = world.xz;
        if (abs(p.x)+abs(p.y)>limit) discard;
        float mineral = cloud(p*3.8);
        float polish = noiseAt(p*vec2(55.,89.));
        vec3 color = vec3(.012,.009,.009)*(.32+mineral*mineral+polish*.28);
        // Broken gold inlay along irregular mineral boundaries.
        float seam = sin(p.x*.61-p.y*.24+1.6*cloud(p*.86)+.27*mineral);
        float lineWidth = max(.003,fwidth(seam));
        float gold = (1.-smoothstep(0.,lineWidth,abs(seam))) * smoothstep(.48,.75,cloud(p*.43));
        color += vec3(.66,.25,.024)*gold*.68;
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
    update(camera: THREE.Camera, alive: boolean[]) {
      sky.position.copy(camera.position)
      skyPoints.position.copy(camera.position)
      SEATS.slice(1).forEach((seat, i) => {
        reflections[i].set(seat.center.x, 1.3, seat.center.z)
        colors[i].setHex([0x24e590,0xff7913,0xaa4bff][i]).multiplyScalar(alive[i+1] ? 1.55 : 0)
      })
    },
    orb(index: number, position: THREE.Vector3, color: number) {
      reflections[index+3].copy(position)
      colors[index+3].setHex(color).multiplyScalar(1.65)
    },
  }
}
