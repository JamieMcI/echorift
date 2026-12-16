import * as THREE from 'three'
import { BALL_COLORS, COURT_HEIGHT, type FourCorners } from '../sim/fourCorners'
import { COURT, MAX_BALLS } from '../tuning'

// Work in the same pane coordinates as the bank ripple (world X, -Z).
export function createCanopy(outline: THREE.Shape, grainMap: { value: THREE.Texture }) {
  const time = { value: 0 }
  const orbs = Array.from({ length: MAX_BALLS }, () => new THREE.Vector4())
  const colors = Array.from({ length: MAX_BALLS }, () => new THREE.Color())
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline),new THREE.ShaderMaterial({
    uniforms: { time, grainMap, orbs: { value: orbs }, colors: { value: colors } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 pane;
      varying vec3 ray;
      void main() {
        pane = position.xy;
        ray = (modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 pane;
      varying vec3 ray;
      uniform vec4 orbs[${MAX_BALLS}];
      uniform vec3 colors[${MAX_BALLS}];
      uniform float time;
      uniform sampler2D grainMap;
      float grain(vec2 p) { return texture2D(grainMap,p/256.).r-.5; }

      void main() {
        // Outside the reflection the glass is clear. Only the contact
        // ripple draws a pattern on it.
        vec3 color = vec3(0.);
        float opacity = 0.;
        float t = time*.075;
        vec2 p = vec2(pane.x+pane.y,pane.x-pane.y)*.707107;
        float warp = sin(.38*p.x+.16*p.y+t)+.52*sin(.68*p.y-.24*p.x-t);
        vec2 flow = vec2(p.x+.8*sin(.6*p.y+t),p.y+1.35*warp);
        float mist = grain(flow*vec2(.48,1.4)+t)+.34*grain(flow*vec2(.9,4.)-t);
        float ripple = grain(vec2(p.x*2.5,p.y*17.+warp)+t);
        for (int i=0; i<${MAX_BALLS}; i++) {
          vec4 orb = orbs[i];
          if (orb.w<=0.) continue;
          // Intersection of the sightline to the mirrored ball with the glass.
          vec2 offset = pane-orb.xy;
          vec2 mirror = offset+ray.xz*vec2(1.,-1.)*(orb.z/ray.y);
          vec2 streak = vec2(mirror.x+mirror.y,mirror.x-mirror.y)*.707107;
          streak.x += .32*ripple+.09*sin(22.*streak.y+t);
          streak.y += .14*mist;
          float shine = exp(-dot(streak*streak,vec2(14.,3.5)));
          float reflection = shine*(.52+.82*ripple+.15*sin(streak.y*36.+t+warp));
          float ring = sin(16.*length(offset)+orb.z*3.+mist);
          float glow = exp(-dot(offset,offset)*1.6)*(.12+.045*ring);
          float lit = orb.w*(glow+max(0.,reflection));
          color += colors[i]*colors[i]*lit;
          opacity += lit*1.45;
        }
        gl_FragColor = vec4(color,min(.84,opacity));
        #include <colorspace_fragment>
      }
    `,
  }))
  mesh.rotation.x = -Math.PI/2
  mesh.position.y = COURT_HEIGHT
  mesh.renderOrder = -2
  function update(state: FourCorners, reduced: boolean) {
    mesh.visible = state.elevated
    time.value = reduced ? 0 : state.elapsed
    orbs.forEach((orb,i) => {
      const ball = state.balls[i]
      if (!ball) { orb.w = 0; return }
      const gap = COURT_HEIGHT-(ball.y ?? COURT.ballAltitude)
      const light = 1-THREE.MathUtils.smoothstep(gap,COURT.ballRadius,4.2)
      orb.set(ball.p.x,-ball.p.z,gap,light)
      colors[i].setHex(BALL_COLORS[ball.id%2])
    })
    // Keep the parent visible so its bank ripple can finish after a bounce.
    mesh.material.visible = orbs.some(orb => orb.w > 0)
  }
  return { mesh, update }
}

// A beveled bronze channel with two narrow catches of light on each span.
export function canopyFrame() {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 face;
      void main() {
        face = uv;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 face;
      void main() {
        float bevel = abs(face.y-.5)*2.;
        float glint = exp(-58.*abs(abs(face.x-.5)-.31));
        float aa = smoothstep(.08,.85,fwidth(bevel));
        float lip = mix(1.-smoothstep(.045,.16,abs(bevel-.73)),.2,aa);
        float bronze = .04+.19*mix(bevel,.5,aa)+.55*lip;
        vec3 light = vec3(.022,.009,.012)+vec3(.47,.15,.036)*bronze;
        light += vec3(.92,.42,.1)*glint*(.21+lip);
        gl_FragColor = vec4(light,1.);
        #include <colorspace_fragment>
      }
    `,
  })
}
