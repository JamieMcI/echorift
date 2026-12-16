import * as THREE from 'three'

// A shallow fan of luminous veins connects the shell to the rim. The rings
// travel toward the Iris and stay local to it, even for a distant target.
export function createRivalInhale(radius: number, tint: THREE.Color) {
  const uniforms = {
    tint: { value: tint }, reach: { value: 0 }, pull: { value: 0 }, time: { value: 0 },
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6*radius,6*radius),new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 local;
      void main() {
        local = (uv-.5)*6.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float reach, pull, time;
      uniform vec3 tint;
      varying vec2 local;
      void main() {
        float r = length(local);
        float a = atan(local.y,local.x+.0001);
        float edge = smoothstep(.76,1.,r)*(1.-smoothstep(2.35,2.98,r));
        float branch = sin(4.*a+.83*sin(3.*a+1.7*r)+.4*r);
        float vein = 1.-smoothstep(.02,.16+fwidth(branch),abs(branch));
        float lit = smoothstep(.88,1.08,r+reach-1.);
        float d = 1.24*r+time*1.36+.04*sin(3.*a+r);
        float arc = pow(.5+.5*cos(6.283185*d),6.);
        float shimmer = .75+.25*sin(2.*a+time);
        float flow = .48*reach*lit*vein + sqrt(pull)*shimmer*(.08+.74*arc);
        gl_FragColor = vec4(tint,edge*flow);
        #include <colorspace_fragment>
      }
    `,
  }))
  mesh.position.z = .015
  mesh.renderOrder = 2
  function update(reach: number, pull: number, time: number) {
    mesh.visible = reach > 0
    uniforms.reach.value = reach
    uniforms.pull.value = pull
    uniforms.time.value = time
  }
  return { mesh, update }
}
