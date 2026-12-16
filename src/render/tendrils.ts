import * as THREE from 'three'
import { BALL_COLORS, type FourCorners } from '../sim/fourCorners'
import { tendrilMotion } from './irisMotion'

// Each pair of ribbons shares a stem. Their ends follow the projected Iris,
// while the roots stay beyond the phone window like the player's own shell.
const stems = 14
const segments = 48

function branches() {
  const vertices = [], indices = []
  for (let i = 0; i < stems*2; i++) {
    for (let j = 0; j <= segments; j++) {
      const k = vertices.length/3
      vertices.push(-1,j/segments,i, 1,j/segments,i)
      if (j < segments) indices.push(k,k+1,k+2,k+2,k+1,k+3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  return geometry
}

export function createTendrils(radius: number) {
  const uniforms = {
    radius: { value: radius }, reach: { value: 0 }, feed: { value: 0 }, growth: { value: 0 },
    cover: { value: 0 }, fade: { value: 0 }, time: { value: 0 }, fire: { value: new THREE.Color() },
  }
  const mesh = new THREE.Mesh(branches(),new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      uniform float radius, reach, feed, growth, cover, time;
      varying vec4 strand;
      void main() {
        float id = floor(position.z*.5);
        float fork = mod(position.z,2.);
        float seed = id*17.31;
        float depth = .5+.5*sin(seed);
        float a = (id+.19*sin(seed*3.))*6.283185/${stems}.;
        vec2 dir = vec2(cos(a),sin(a));
        vec2 tangent = vec2(-dir.y,dir.x);
        float aspect = projectionMatrix[1][1]/projectionMatrix[0][0];
        vec2 screen = vec2(1.,aspect);
        vec2 root = 1.035*dir/max(abs(dir.x),abs(dir.y*aspect));
        float t = position.y*reach*(1.-.25*depth*(1.-reach));
        float split = fork*smoothstep(.26+.24*depth,1.,t);
        float angle = a+.22*sin(seed)+split*.24;
        vec4 anchor = projectionMatrix*modelViewMatrix*vec4(radius*vec2(-cos(angle),sin(angle)),0.,1.);
        vec2 end = clamp(anchor.xy/max(.1,anchor.w),vec2(-1.35),vec2(1.35))/screen;
        end *= 1.-.87*cover;
        float sway = sin(time*(.85+depth*.44)+seed+t*6.);
        float writhe = sin(11.*t+seed-time*1.63)+.38*sin(22.*t+seed+time*2.);
        float bend = .16*sway+.053*writhe+growth*(.28*writhe+.12*sway);
        vec2 p = mix(root,end,t)+tangent*bend*sin(t*3.14159);
        p -= dir*cover*t*t*(.47+.21*depth);
        float width = (.012+.008*feed+.18*growth*growth+.24*cover)
          *(.61+.69*depth)*(1.-.52*t)*(1.-.47*fork);
        width *= 1.-.98*smoothstep(.78,1.,position.y)*max(cover,1.-reach);
        width *= 1.+.14*sin(seed+t*12.)+.08*sway;
        p += tangent*position.x*width*max(1.,length(root)*growth);
        strand = vec4(position.x,t,seed,(1.-fork)+fork*split*(.14+.86*growth));
        gl_Position = vec4(p*screen,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec4 strand;
      uniform float growth, cover, feed, fade, time;
      uniform vec3 fire;
      void main() {
        float x = strand.x, t = strand.y, seed = strand.z;
        float wave = pow(.5+.5*cos(t*13.-time*5.+seed),5.);
        float vein = x-.26*sin(12.*t+seed)-.11*sin(t*29.+seed);
        float spine = exp(-abs(vein)*(3.+growth*16.));
        float edge = smoothstep(.63,.94,abs(x));
        float alpha = (1.-smoothstep(.76,1.,abs(x)))*strand.w*fade;
        vec3 shell = vec3(.036,.017,.063)+vec3(.054,.046,.113)*(1.+x)*.5;
        vec3 sap = mix(vec3(.30,.76,1.),fire,.16+.65*t);
        vec3 light = sap*(.5+.46*feed+.54*wave);
        vec3 color = shell+light*(spine+.34*edge+.25)*(1.-.80*growth*fade);
        color *= 1.-.56*cover;
        gl_FragColor = vec4(color,alpha*(.76+.24*growth));
      }
    `,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 101
  function update(corner: FourCorners['corners'][number], elapsed: number, reduced: boolean) {
    const m = tendrilMotion(corner,elapsed)
    mesh.visible = m.reach > 0
    uniforms.time.value = reduced ? 0 : elapsed
    uniforms.reach.value = m.reach
    uniforms.feed.value = m.feed
    uniforms.growth.value = m.growth
    uniforms.cover.value = m.cover
    uniforms.fade.value = m.fade
    uniforms.fire.value.setHex(m.preparing ? 0x91eaff : BALL_COLORS[m.ballId % BALL_COLORS.length])
  }
  return { mesh, update }
}
