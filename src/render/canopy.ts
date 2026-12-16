import * as THREE from 'three'
import { BALL_COLORS, COURT_HEIGHT, type FourCorners } from '../sim/fourCorners'
import { COURT } from '../tuning'
import { honeycomb } from './bankRipple'

// Work in the same pane coordinates as the bank ripple (world X, -Z).
export function createCanopy(outline: THREE.Shape) {
  const time = { value: 0 }
  const orbs = [new THREE.Vector4(), new THREE.Vector4()]
  const colors = [new THREE.Color(),new THREE.Color()]
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(outline),new THREE.ShaderMaterial({
    uniforms: { time, orbs: { value: orbs }, colors: { value: colors } },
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
      ${honeycomb}
      void main() {
        float overhead = smoothstep(.12,.95,normalize(ray).y);
        float drift = .13*time;
        vec2 p = pane+.48*sin(.74*pane.yx+drift);
        float current = sin(p.x*.81+.47*p.y+drift)+.52*cos(1.3*p.y-drift+.65*sin(p.x));
        float film = .5+.5*sin(3.*current+2.*normalize(ray).x);
        vec3 hue = mix(vec3(.058,.14,.33),vec3(.21,.095,.4),.5+.32*current);
        vec3 color = hue*(.48+.48*film);
        float seam = hexLine(pane/1.68,.012);
        float edge = seam*(.1+.29*film)*overhead;
        color += edge*vec3(.22,.5,.86);
        float opacity = .018+overhead*(.31+.06*film+.14*edge);
        float cell = hexLine(pane/.42,.05);
        for (int i=0; i<2; i++) {
          vec4 orb = orbs[i];
          if (orb.w<=0.) continue;
          // Intersection of the sightline to the mirrored ball with the glass.
          vec2 offset = pane-orb.xy;
          vec2 mirror = offset+ray.xz*vec2(1.,-1.)*(orb.z/ray.y);
          mirror += .055*sin(p.yx*8.+current);
          float reflected = exp(-dot(mirror,mirror)*8.)*(.48+.52*film);
          float warm = exp(-dot(offset,offset)*.92)*(.08+.68*cell);
          float lit = orb.w*(warm+.53*reflected);
          color += colors[i]*lit;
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
  function update(state: FourCorners, reduced: boolean) {
    mesh.visible = state.elevated
    time.value = reduced ? 0 : state.elapsed
    orbs.forEach((orb,i) => {
      const ball = state.balls[i]
      if (!ball) { orb.w = 0; return }
      const gap = COURT_HEIGHT-(ball.y ?? COURT.ballAltitude)
      const light = 1-THREE.MathUtils.smoothstep(gap,COURT.ballRadius,3.2)
      orb.set(ball.p.x,-ball.p.z,gap,light)
      colors[i].setHex(BALL_COLORS[ball.id%2])
    })
  }
  return { mesh, update }
}
