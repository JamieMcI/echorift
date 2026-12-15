import * as THREE from 'three'

function mipmap(texture: THREE.DataTexture) {
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Bake a periodic Voronoi field once. Red stores clearance from a fracture,
// green identifies the slab, so its tone stays consistent across the face.
export function basaltMap() {
  const size = 512, cells = 12
  const data = new Uint8Array(size * size * 2)
  const sites = Array.from({ length: cells*cells }, (_, i) => {
    const hash = (n: number) => THREE.MathUtils.euclideanModulo(Math.sin(n*73.13)*43758.54, 1)
    return { x: .1+.8*hash(i+1), y: .1+.8*hash(i+223), tone: hash(i+491) }
  })
  for (let i = 0; i < size*size; i++) {
    const x = i%size*cells/size, y = Math.floor(i/size)*cells/size
    let first = Infinity, second = Infinity, tone = 0
    for (let v = Math.floor(y)-1; v <= Math.floor(y)+1; v++) {
      for (let u = Math.floor(x)-1; u <= Math.floor(x)+1; u++) {
        const site = sites[(v+cells)%cells*cells + (u+cells)%cells]
        const d = (x-u-site.x)**2 + (y-v-site.y)**2
        if (d < first) {
          second = first
          first = d
          tone = site.tone
        } else second = Math.min(second, d)
      }
    }
    data[2*i] = 255*Math.min(1, Math.sqrt(second)-Math.sqrt(first))
    data[2*i+1] = 255*tone
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return mipmap(texture)
}

// Static footprints avoid a shadow pass on each phone frame.
export function contactMap() {
  const size = 768, span = 96
  const data = new Uint8Array(size*size)
  const texture = mipmap(new THREE.DataTexture(data, size, size, THREE.RedFormat))
  function stamp(x: number, z: number, width: number) {
    const cx = (x/span+.5)*size, cy = (z/span+.5)*size
    const r = Math.max(1.5, width*1.8*size/span)
    for (let y = Math.max(0, Math.floor(cy-r)); y < Math.min(size,cy+r); y++) {
      for (let u = Math.max(0, Math.floor(cx-r)); u < Math.min(size,cx+r); u++) {
        const d = ((u+.5-cx)/r)**2 + ((y+.5-cy)/(.8*r))**2
        data[y*size+u] = Math.max(data[y*size+u], 255*Math.max(0,1-d)**2)
      }
    }
  }
  return { texture, span, stamp }
}
