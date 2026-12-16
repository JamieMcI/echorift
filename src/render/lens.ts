import { pressFilm, type FilmUniforms } from './groundFilm'
import * as THREE from 'three'
import { BALL_COLORS, SEATS, type FourCorners } from '../sim/fourCorners'
import { COURT, FORTRESS } from '../tuning'
import { createMembrane } from './membrane'
import { createTendrils } from './tendrils'
import { createRivalInhale } from './rivalInhale'
import { irisMotion, tendrilMotion } from './irisMotion'

const vertexShader = `
  varying vec2 local;
  uniform float radius, pull, cup, orbRadius, clearance, recoil, strain, time;
  ${pressFilm}
  void main() {
    local = uv*2.-1.;
    float r = length(local);
    float d = length(position.xy);
    // Leave space for the caught sphere on the court side. The raised
    // shoulder curls around it and falls back to the fixed outer ring.
    float bowl = clearance - sqrt(max(0.,orbRadius*orbRadius-d*d)) - .024;
    float envelope = 1.-smoothstep(orbRadius*.84/radius, 1., r);
    float tremor = strain*.014*sin(time*29.+local.x*8.)*sin(r*11.);
    float z = cup*bowl*envelope + (.36*pull+tremor-.21*recoil)*(1.-r*r);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pressed(position.xy),z*(1.-sink),1.);
  }
`

const fragmentShader = `
  varying vec2 local;
  uniform float time, charge, cup, strain, progress, pulse, motion, ready, pull;
  uniform vec3 tint, fire;
  #ifdef LOCAL_IRIS
    uniform vec2 size;
    uniform sampler2D background;
  #endif

  float thread(float d, float width) {
    return 1.-smoothstep(0.,width+fwidth(d),abs(d));
  }

  void main() {
    float r = length(local);
    float a = atan(local.y,local.x+.00001);
    float drift = time*1.18;
    // A slow traveling fold just inside the fixed interception boundary.
    float tension = .62*sin(a*3.+drift)+.38*sin(a*2.-drift*1.43);
    float slack = motion*(1.-cup)*(1.-.8*pull);
    float tremor = strain*sin(time*28.+a*6.+r*11.);
    float edge = .958 - .035*slack + (.014*motion+.052*slack)*tension + .022*tremor;
    float film = thread(r-edge,.016+.01*slack);
    float sheen = thread(r-edge,.068)*slack;
    float rim = smoothstep(.979,.996,r);
    vec3 pearl = .55+.45*cos(vec3(.3,2.6,4.5)+a*3.+drift+tension*.54);
    #ifdef LOCAL_IRIS
      float glint = pow(.5+.5*cos(5.*a+drift),8.);
      vec3 glass = mix(vec3(.92,.88,.82),pearl,.09+.45*glint);
    #else
      vec3 glass = mix(tint,pearl,.54);
    #endif

    // Thin forked vessels. Their inner ends reach toward the ball on capture.
    float path = 7.*a + 1.35*sin(3.*a+4.*r+.4*sin(drift)) + .38*sin(14.*r+a) + .24*tremor;
    float trunk = thread(sin(path),.046);
    float fork = thread(sin(path+5.*(r-.74)),.026)*smoothstep(.72,.85,r);
    float vessels = (trunk+.64*fork)*smoothstep(.79,.95,r);
    float flow = pow(.5+.5*cos(r*19.+time*(4.+3.*charge)+sin(a*3.)),4.);
    float shoulder = cup*thread(r-(.44+.24*charge+.012*tension),.055);
    float wave = pulse*thread(r-(.1+progress*1.17),.065);
    vec3 sap = mix(glass,fire,.83*cup);
    vec3 light = glass*((.24+.36*slack)*film+.12*sheen+.15*pow(r,12.)+.69*rim);
    #ifdef LOCAL_IRIS
      light *= .67+.23*glint;
    #endif
    light += ready*vec3(.28,.78,1.)*(.52*film+.16*sheen+.5*vessels);
    light += pull*vec3(.22,.83,.98)*(.37*vessels+.14*flow*smoothstep(.35,.95,r));
    light += sap*vessels*(.095+cup*(.11+.41*flow+.23*charge));
    light += fire*shoulder*(.14+.13*charge) + mix(glass,fire,.35)*wave*.23;
    light += glass*strain*(.12+.10*tremor)*smoothstep(.52,1.,r);
    #ifdef LOCAL_IRIS
      vec2 uv = gl_FragCoord.xy/size;
      float distortion = .004+.057*pull+.016*sheen+.02*cup+.019*shoulder+.022*wave*motion+.014*tremor;
      vec2 bend = local*(1.-r*r)*distortion*smoothstep(.13,.6,r);
      vec3 image = texture2D(background,uv+bend*vec2(1.,size.x/size.y)).rgb;
      gl_FragColor = vec4(image+light+vec3(.006),1.);
    #else
      float alpha = .065+.77*rim+.24*film+.22*shoulder+.34*wave+.21*cup*vessels;
      gl_FragColor = vec4(tint*.48+light,min(1.,alpha));
      #include <colorspace_fragment>
    #endif
  }
`

export function createLens(radius: number, seat: number) {
  const local = seat === 0
  const size = new THREE.Vector2()
  const background = { value: local ? new THREE.FramebufferTexture(1, 1) : null }
  // The tendril endpoints and rim read the same deformation on every draw.
  const film: FilmUniforms = { press: { value: 0 }, sink: { value: 0 } }
  const uniforms = {
    ...film,
    background, size: { value: size }, tint: { value: new THREE.Color(SEATS[seat].color) },
    fire: { value: new THREE.Color() }, clearance: { value: FORTRESS.orbClearance },
    radius: { value: radius }, orbRadius: { value: 0 }, cup: { value: 0 }, charge: { value: 0 }, strain: { value: 0 },
    pull: { value: 0 }, ready: { value: 0 }, progress: { value: 1 }, pulse: { value: 0 }, recoil: { value: 0 }, motion: { value: 1 }, time: { value: 0 },
  }
  const lens = new THREE.Mesh(new THREE.RingGeometry(0,radius,local ? 96 : 48,local ? 24 : 12),
    new THREE.ShaderMaterial({
      defines: local ? { LOCAL_IRIS: 1 } : {}, uniforms, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    }))
  // Only the player's membrane needs a copy of the completed scene.
  const rival = local ? null : createRivalInhale(radius,uniforms.tint.value)
  if (rival) lens.add(rival.mesh)
  const tendrils = local ? createTendrils(radius, film) : null
  const membrane = local ? createMembrane(background,size) : null
  if (tendrils && membrane) {
    lens.add(tendrils.mesh,membrane.mesh)
    lens.renderOrder = 100
    membrane.mesh.onBeforeRender = lens.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size)
      const texture = background.value!
      if (texture.image.width !== size.x || texture.image.height !== size.y) {
        texture.dispose()
        background.value = new THREE.FramebufferTexture(size.x, size.y)
        background.value.minFilter = background.value.magFilter = THREE.LinearFilter
      }
      renderer.copyFramebufferToTexture(background.value!)
    }
  }

  function update(corner: FourCorners['corners'][number], elapsed: number, reduced: boolean, instability: number, press: number, sink: number) {
    uniforms.sink.value = sink
    uniforms.press.value = press
    if (tendrils && membrane) {
      const cover = tendrils.update(corner,elapsed,reduced)
      membrane.update(cover,reduced ? 0 : elapsed)
    }
    const state = irisMotion(corner, elapsed, reduced)
    uniforms.time.value = reduced ? 0 : elapsed
    if (rival) {
      const gesture = tendrilMotion(corner,elapsed)
      rival.update(gesture.preparing ? gesture.reach : 0,state.pull,uniforms.time.value)
    }
    uniforms.motion.value = reduced ? 0 : 1
    uniforms.fire.value.setHex(BALL_COLORS[state.ballId % BALL_COLORS.length])
    uniforms.charge.value = state.charge
    uniforms.cup.value = state.cup
    uniforms.orbRadius.value = COURT.ballRadius*state.scale
    uniforms.strain.value = reduced ? 0 : Math.max(instability, state.strain)
    uniforms.pull.value = state.pull
    uniforms.ready.value = state.ready
    uniforms.progress.value = state.progress
    uniforms.pulse.value = state.pulse
    uniforms.recoil.value = state.recoil
  }
  return { lens, update }
}
