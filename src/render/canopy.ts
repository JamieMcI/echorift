import * as THREE from 'three'
import { BALL_COLORS, COURT_HEIGHT, SEATS, type FourCorners } from '../sim/fourCorners'
import { COURT } from '../tuning'
import type { Life } from './life'

// Work in the same pane coordinates as the bank ripple (world X, -Z).
export function createCanopy(outline: THREE.Shape, grainMap: { value: THREE.Texture }) {
  const time = { value: 0 }
  const orbs = [new THREE.Vector4(), new THREE.Vector4()]
  const colors = [new THREE.Color(),new THREE.Color()]
  const seeds = SEATS.map(({ center }) => new THREE.Vector3(center.x,-center.z,0))
  const tints = SEATS.map(seat => new THREE.Color(seat.color))
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline),new THREE.ShaderMaterial({
    uniforms: { time, grainMap, seeds: { value: seeds }, tints: { value: tints }, orbs: { value: orbs }, colors: { value: colors } },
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
      uniform vec4 orbs[2];
      uniform vec3 colors[2];
      uniform float time;
      uniform sampler2D grainMap;
      uniform vec3 seeds[4], tints[4];
      float grain(vec2 p) { return texture2D(grainMap,p/256.).r-.5; }

      void main() {
        vec2 slope = ray.xz*vec2(1.,-1.)/ray.y;
        float overhead = smoothstep(.22,.9,normalize(ray).y);
        // Wind the light through the glass in world space. The long folds
        // stay anchored as the player turns, independent of the sky drift.
        float t = time*.075;
        vec2 p = vec2(pane.x+pane.y,pane.x-pane.y)*.707107;
        float warp = sin(.38*p.x+.16*p.y+t)+.52*sin(.68*p.y-.24*p.x-t);
        vec2 flow = vec2(p.x+.8*sin(.6*p.y+t),p.y+1.35*warp);
        float mist = grain(flow*vec2(.48,1.4)+t)+.34*grain(flow*vec2(.9,4.)-t);
        float fold = sin(flow.y*.78+.42*mist+.22*t);
        float veil = exp(-abs(fold)*5.)*(.54+.43*sin(.39*p.x+t)+.32*mist);
        float silk = .5+.5*sin(13.*fold+3.*mist);
        vec3 color = vec3(.009,.022,.064)+vec3(.014,.017,.043)*mist;
        color += vec3(.028,.32,.34)*max(0.,veil)*(.44+.56*silk);
        float opacity = .02+overhead*.53;

        // Diffuse returns from the four living shells at ball height.
        vec2 court = pane+slope*${(COURT_HEIGHT-COURT.ballAltitude).toFixed(3)};
        for (int i=0; i<4; i++) {
          vec2 d = court-seeds[i].xy;
          color += tints[i]*seeds[i].z*exp(-dot(d,d)*.026)*(.054+.034*mist);
        }
        float ripple = grain(vec2(p.x*2.5,p.y*17.+warp)+t);
        for (int i=0; i<2; i++) {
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
          opacity += lit*.54;
        }
        gl_FragColor = vec4(color,min(.84,opacity));
        #include <colorspace_fragment>
      }
    `,
  }))
  mesh.rotation.x = -Math.PI/2
  mesh.position.y = COURT_HEIGHT
  mesh.renderOrder = -2
  function update(state: FourCorners, reduced: boolean, lives: readonly Life[]) {
    seeds.forEach((seed,i) => { seed.z = lives[i].reflection })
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
