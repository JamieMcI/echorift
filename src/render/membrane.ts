import * as THREE from 'three'

// Draw only during overcharge. Reuse the Iris texture for a fresh snapshot
// after the lens and filaments, so they bend with the scene behind them.
export function createMembrane(background: { value: THREE.FramebufferTexture | null }, size: THREE.Vector2) {
  const uniforms = {
    background, size: { value: size }, cover: { value: 0 }, time: { value: 0 },
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      void main() { gl_Position = vec4(position.xy,0.,1.); }
    `,
    fragmentShader: `
      uniform sampler2D background;
      uniform vec2 size;
      uniform float cover, time;

      // Mirror the outermost rays back into the window instead of stretching
      // the last row of pixels into stripes at steep refraction angles.
      vec3 sampleCourt(vec2 uv) {
        return texture2D(background,1.-abs(1.-abs(uv))).rgb;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy/size;
        vec2 aspect = size/min(size.x,size.y);
        vec2 p = (uv-.5)*aspect;
        float phase = time*.68;
        vec2 current = sin(7.*p.yx+vec2(phase,-phase)+1.3*sin(5.*p.xy+phase));
        vec2 q = p+.054*current;
        vec2 folds = sin(16.*q+1.4*sin(10.*q.yx-phase)+phase);
        vec2 fine = sin(37.*q.yx+2.*folds-phase);
        float depth = length(uv-.5)+.04*(current.x+folds.y);
        float front = depth+cover*.96-.74;
        float tissue = smoothstep(-.14,.14,front)*smoothstep(0.,.36,cover);
        float strength = tissue*(.25+.75*cover);

        vec2 ray = (.047*current+.031*folds+.012*fine)*strength/aspect;
        vec2 spread = (.012+.007*folds.yx)*strength/aspect;
        vec2 center = uv+ray;
        vec3 image = sampleCourt(center)*.32;
        image += .17*(sampleCourt(center+spread)+sampleCourt(center-spread)
                    + sampleCourt(center+vec2(spread.x,-spread.y))
                    + sampleCourt(center+vec2(-spread.x,spread.y)));

        float fringe = exp(-abs(front)*25.);
        float glint = pow(.5+.5*sin(15.*q.x+8.*q.y+folds.y+phase),8.);
        vec3 pearl = mix(vec3(.18,.77,.96),vec3(.87,.44,.78),.5+.5*current.y);
        vec3 film = image*vec3(.92,.98,1.)+pearl*(.075+.12*glint+.18*fringe);
        gl_FragColor = vec4(film,tissue*.94);
      }
    `,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 102
  function update(cover: number, time: number) {
    mesh.visible = cover > 0
    uniforms.cover.value = cover
    uniforms.time.value = time
  }
  return { mesh, update }
}
