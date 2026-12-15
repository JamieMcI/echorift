import * as THREE from 'three'

/** Sample the finished court through a gently curved, iridescent disc. */
export function createLens(radius: number) {
  const size = new THREE.Vector2()
  const charge = { value: 0 }
  const instability = { value: 0 }
  const time = { value: 0 }
  const background = { value: new THREE.FramebufferTexture(1, 1) }
  const lens = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { background, size: { value: size }, charge, instability, time },
    vertexShader: `
      varying vec2 local;
      void main() {
        local = uv*2.-1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 local;
      uniform vec2 size;
      uniform float charge, instability, time;
      uniform sampler2D background;
      void main() {
        float r = length(local);
        vec2 uv = gl_FragCoord.xy/size;
        vec2 bend = local*vec2(1.,-1.)*(1.-r*r)*(.012+.013*charge+.036*instability*sin(time*32.+r*7.));
        vec3 image = texture2D(background,uv+bend*vec2(1.,size.x/size.y)).rgb;
        float phase = local.x*6.+local.y*9.;
        vec3 rim = mix(vec3(.20,.90,1.),vec3(.88,.74,1.),.5+.5*sin(phase));
        float strength = pow(r,12.)*.28 + smoothstep(.974,.994,r)*.76;
        gl_FragColor = vec4(image+rim*strength+vec3(.005,.025,.045),1.);
      }
    `,
  }))
  lens.renderOrder = 100
  lens.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size)
    if (background.value.image.width !== size.x || background.value.image.height !== size.y) {
      background.value.dispose()
      background.value = new THREE.FramebufferTexture(size.x, size.y)
      background.value.minFilter = background.value.magFilter = THREE.LinearFilter
    }
    renderer.copyFramebufferToTexture(background.value)
  }
  return { lens, charge, instability, time }
}
