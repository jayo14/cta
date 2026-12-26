import * as THREE from 'three';
import { windTo, type Air } from '../gameplay/Weather';
import { water } from './Water';

/** Half the side of the square seen from above, and the heights it covers (m). */
const HALF = 48, TOP = 45, SPAN = 47;

/**
 * The world seen from straight above, as heights: what stands under a roof and what does not. Rain stops at
 * it, splashes land on it, the ground under it stays dry, and puddles find in it what they mirror. Only what
 * never moves is in it, so it is drawn again only when the camera has gone some way.
 */
class Cover {
  private target: THREE.WebGLRenderTarget;
  private eye = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0, SPAN);
  private scene = new THREE.Scene();
  private at = new THREE.Vector2(1e9, 1e9);

  constructor(private world: THREE.Object3D, res: number) {
    this.target = new THREE.WebGLRenderTarget(res, res, { depthTexture: new THREE.DepthTexture(res, res, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.scene.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.scene.matrixWorldAutoUpdate = false;
    this.eye.up.set(0, 0, -1);
  }

  update(renderer: THREE.WebGLRenderer, x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.y) < 7) return;
    this.at.set(x, z); this.eye.position.set(x, TOP, z); this.eye.lookAt(x, 0, z); this.eye.updateMatrixWorld();
    const old = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, tufts = this.world.children.find((o) => o.name === 'grass-tufts'), shown = tufts?.visible;
    if (tufts) tufts.visible = false;
    renderer.shadowMap.autoUpdate = false;
    this.scene.children[0] = this.world; // lent, not moved: it stays a child of the real scene
    renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(this.scene, this.eye); renderer.setRenderTarget(old);
    this.scene.children.length = 0; renderer.shadowMap.autoUpdate = shadows; if (tufts) tufts.visible = shown!;
    water.cover.value = this.target.depthTexture; water.box.value.set(x, z, HALF, 1); water.span.value.set(TOP, SPAN);
  }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); water.box.value.w = 0; }
}

const HOW_MANY = { low: { drops: 2600, splashes: 320, map: 256 }, medium: { drops: 6500, splashes: 900, map: 512 }, high: { drops: 11000, splashes: 1500, map: 512 } };
/** Half the box the drops fall in (m): it goes with the camera, and drops that leave it come back in on the other side. */
const BOX = new THREE.Vector3(13, 8, 13), LAMPS = 6;

const HEIGHT = /* glsl */`
  uniform sampler2D wCover; uniform vec4 wBox; uniform vec2 wSpan;
  /** the top of whatever stands here */
  float topAt(vec2 p) { vec2 q = vec2(p.x - wBox.x, wBox.y - p.y) / (2.0 * wBox.z) + 0.5; return wBox.w < 0.5 || abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5 ? 0.0 : wSpan.x - texture2D(wCover, q).r * wSpan.y; }`;

/**
 * Falling rain: streaks close by, sheets of it further off, and a splash wherever a drop lands. One value,
 * how hard it rains, sets how many drops there are; the wind slants them, and driving into them does too.
 */
export class Rain {
  readonly group = new THREE.Group();
  private cover: Cover;
  private streaks!: THREE.Mesh; private splashes!: THREE.Mesh; private sheets: THREE.Mesh[] = [];
  private shift = new THREE.Vector3(); private last = new THREE.Vector3(); private going = new THREE.Vector3(); private fwd = new THREE.Vector3();
  private uniforms = {
    wCover: water.cover, wBox: water.box, wSpan: water.span,
    eye: { value: new THREE.Vector3() }, box: { value: BOX }, shift: { value: this.shift }, dir: { value: new THREE.Vector3(0, -1, 0) }, len: { value: 0.4 },
    amount: { value: 0 }, pixel: { value: 0.001 }, time: { value: 0 }, colour: { value: new THREE.Color() }, sheet: { value: 0 },
    lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, shell: { value: new THREE.Matrix4().makeScale(0, 0, 0) },
  };

  constructor(scene: THREE.Scene, private world: THREE.Object3D, quality: keyof typeof HOW_MANY) {
    this.cover = new Cover(world, HOW_MANY[quality].map); this.fill(quality);
    this.group.name = 'rain'; this.group.visible = false; scene.add(this.group);
  }

  setQuality(q: keyof typeof HOW_MANY) {
    for (const m of [this.streaks, this.splashes, ...this.sheets]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.sheets = []; this.cover.dispose(); this.cover = new Cover(this.world, HOW_MANY[q].map); this.fill(q);
  }

  private fill(q: keyof typeof HOW_MANY) {
    const n = HOW_MANY[q], many = (count: number, material: THREE.ShaderMaterial) => {
      const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = count;
      const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.renderOrder = 21; this.group.add(m); return m;
    };
    const glsl = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.streaks = many(n.drops, glsl(/* glsl */`
      attribute vec4 seed; uniform vec3 eye, box, shift, dir; uniform vec4 lamps[${LAMPS}]; uniform float len, amount, pixel; uniform mat4 shell; varying float vA; varying vec2 vAt; varying float vLit; ${HEIGHT}
      void main() {
        vec3 p = seed.xyz * box * 2.0 + shift * (0.88 + 0.24 * fract(seed.w * 31.7));
        p = eye + mod(p - eye, box * 2.0) - box;
        vec3 v = p - cameraPosition; float far = length(v), wide = max(0.0028, pixel * far * 0.7);
        vec3 side = normalize(cross(dir, v)), at = p + dir * position.y * len * (0.7 + 0.6 * seed.y) + side * position.x * wide;
        vec3 edge = abs(p - eye) / box, dry = abs((shell * vec4(p, 1.0)).xyz); // none of it falls inside the vehicle
        vA = step(seed.w, amount) * step(topAt(p.xz), p.y) * (dry.x + dry.y + dry.z > 0.0 ? step(1.0, max(dry.x, max(dry.y, dry.z))) : 1.0) * min(1.0, 0.0042 / wide) * mix(0.3, 1.0, smoothstep(1.0, 5.0, far)) * smoothstep(0.5, 1.4, far) * (1.0 - smoothstep(0.75, 1.0, max(edge.x, edge.z)));
        vLit = 0.0; for (int i = 0; i < ${LAMPS}; i++) { vec3 l = lamps[i].xyz - p; vLit += lamps[i].w / (1.0 + dot(l, l) * 0.22); }
        vAt = vec2(position.x, position.y); gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`, /* glsl */`
      uniform vec3 colour; varying float vA; varying vec2 vAt; varying float vLit;
      void main() { gl_FragColor = vec4(colour + vec3(1.0, 0.78, 0.5) * vLit, vA * (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.25, vAt.y) * smoothstep(1.0, 0.6, vAt.y) * 0.5); }`));

    this.splashes = many(n.splashes, glsl(/* glsl */`
      attribute vec4 seed; uniform vec3 eye; uniform float amount, time, pixel; varying float vA, vAge, vNear, vTurn; varying vec2 vAt; ${HEIGHT}
      void main() {
        float t = time * (4.2 + 2.2 * seed.z) + seed.x * 61.0, turn = floor(t); vAge = fract(t);
        vec2 h = fract(sin(vec2(dot(seed.xy, vec2(127.1, 311.7)), dot(seed.yz, vec2(269.5, 183.3))) * 91.7 + turn * vec2(12.9898, 78.233)) * 43758.5453) * 2.0 - 1.0;
        vec2 xz = eye.xz + h * abs(h) * 11.0; vec3 p = vec3(xz.x, topAt(xz) + 0.03, xz.y);
        float far = distance(p, cameraPosition), size = max(0.034 * (0.6 + 0.8 * seed.w), pixel * far * 1.6);
        vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vNear = 1.0 - smoothstep(4.0, 9.0, far); vTurn = seed.x * 6.28 + turn;
        vA = step(seed.w, amount) * (1.0 - smoothstep(9.0, 16.0, far)) * step(p.y, cameraPosition.y + 1.0);
        vAt = vec2(position.x, position.y); gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p + side * position.x * size + vec3(0.0, position.y * size * 1.7, 0.0), 1.0);
      }`, /* glsl */`
      uniform vec3 colour; varying float vA, vAge, vNear, vTurn; varying vec2 vAt;
      void main() {
        // five droplets thrown up and out of a low crown; from further off, one soft fleck
        float a = 0.0, up = 4.0 * vAge * (1.0 - vAge);
        for (int i = 0; i < 5; i++) {
          float k = float(i) - 2.0, r = fract(sin(vTurn + float(i) * 12.9) * 4375.85);
          vec2 d = vAt - vec2(k * 0.4 * (0.25 + vAge) + (r - 0.5) * 0.25, up * (0.35 + 0.55 * r) + 0.04); a += smoothstep(0.13, 0.03, length(d * vec2(1.0, 0.8)));
        }
        float crown = smoothstep(0.09, 0.0, abs(length(vec2(vAt.x, vAt.y * 3.2)) - 0.25 - 0.6 * vAge)) * (1.0 - vAge) * 0.5, fleck = smoothstep(0.7, 0.0, length(vec2(vAt.x, vAt.y - 0.35) * vec2(1.0, 1.4))) * (1.0 - vAge) * 0.55;
        gl_FragColor = vec4(colour * 1.1, vA * mix(fleck, min(1.0, a + crown) * (1.0 - vAge * vAge), vNear) * 0.5);
      }`));

    // further off single drops cannot be told apart: two walls of falling streaks round the camera
    const map = sheetTexture();
    for (const [r, tiles, alpha] of [[19, 9, 0.2], [42, 13, 0.24]]) {
      const g = new THREE.CylinderGeometry(r, r, r * 2, 40, 1, true), m = new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, map: { value: map }, spec: { value: new THREE.Vector4(r, tiles, alpha, r / 9) } }, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
        vertexShader: 'uniform vec3 eye; varying vec2 vUv; varying float vY; void main() { vUv = uv; vY = position.y; vec3 p = position + vec3(cameraPosition.x, cameraPosition.y, cameraPosition.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
        fragmentShader: /* glsl */`uniform sampler2D map; uniform vec4 spec; uniform vec3 colour; uniform float sheet, amount; varying vec2 vUv; varying float vY;
          void main() {
            vec2 p = vec2(vUv.x * spec.y * 2.0, vUv.y * spec.w); p.y += sheet / (spec.x * 2.0) * spec.w; p.x += vY * 0.012;
            float a = texture2D(map, p).r * 0.6 + texture2D(map, p * vec2(1.7, 1.3) + vec2(0.37, sheet / (spec.x * 2.0) * spec.w * 0.35)).r * 0.4;
            gl_FragColor = vec4(colour, a * spec.z * smoothstep(0.05, 0.8, amount) * (1.0 - smoothstep(0.55, 1.0, abs(vY) / spec.x)));
          }`,
      });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; this.group.add(mesh); this.sheets.push(mesh);
    }
  }

  update(dt: number, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, air: Air, sky: THREE.Color, night: number, lamps: { position: THREE.Vector3; intensity: number }[], hidden: boolean) {
    const u = this.uniforms, eye = camera.position;
    if (air.rain > 0.01 || air.wet > 0.01 || air.pools > 0.01) this.cover.update(renderer, eye.x, eye.z);
    this.group.visible = air.rain > 0.01 && !hidden;
    if (dt > 0) { this.going.lerp(this.fwd.subVectors(eye, this.last).divideScalar(dt).clampLength(0, 45), Math.min(1, dt * 8)); if (eye.distanceToSquared(this.last) > 400) this.going.set(0, 0, 0); }
    this.last.copy(eye); if (!this.group.visible) { this.shift.set(0, 0, 0); return; } // counted from the start of each rain, so it never grows too long for a shader
    // a storm blows in from the east, the monsoon from the south-west; big drops fall at 9 m/s, drizzle at 5
    const fall = 5 + 4 * Math.min(1, air.rain * 1.4), push = 1 + 5.5 * air.wind, [tx, tz] = windTo(air), vx = push * tx, vz = push * tz;
    this.shift.x += vx * dt; this.shift.y -= fall * dt; this.shift.z += vz * dt; u.sheet.value = (u.sheet.value + fall * 1.6 * dt) % 1e5;
    u.time.value = (u.time.value + dt) % 1000;
    camera.getWorldDirection(this.fwd); this.fwd.y = 0; this.fwd.normalize(); u.eye.value.copy(eye).addScaledVector(this.fwd, BOX.x * 0.55);
    u.dir.value.set(vx, -fall, vz).addScaledVector(this.going, -0.75); const speed = u.dir.value.length(); u.dir.value.divideScalar(speed); u.len.value = THREE.MathUtils.clamp(speed / 26, 0.22, 0.95);
    u.amount.value = air.rain; u.pixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / renderer.domElement.height;
    u.colour.value.copy(sky).multiplyScalar(1.1).addScalar(0.035 * night);
    for (let i = 0; i < LAMPS; i++) { const l = lamps[i]; if (l && l.intensity > 0) u.lamps.value[i].set(l.position.x, l.position.y, l.position.z, Math.min(1, l.intensity / 30) * 1.5); else u.lamps.value[i].w = 0; }
  }

  /** The vehicle that keeps the rain off: where it stands, and two corners of the space inside it. */
  shelter(root: THREE.Object3D | null, lo = new THREE.Vector3(), hi = new THREE.Vector3()) {
    const m = this.uniforms.shell.value; if (!root) { m.makeScale(0, 0, 0); return; }
    const mid = lo.clone().add(hi).multiplyScalar(0.5), size = hi.clone().sub(lo).multiplyScalar(0.5);
    m.makeScale(1 / size.x, 1 / size.y, 1 / size.z).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z)).multiply(new THREE.Matrix4().compose(root.position, root.quaternion, root.scale).invert());
  }

  dispose() { this.cover.dispose(); this.group.removeFromParent(); }
}

/** Long thin streaks of many strengths, tiling both ways. */
function sheetTexture() {
  const W = 256, H = 256, d = new Uint8Array(W * H), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 620; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H), len = 26 + rnd() * 70, a = 40 + 190 * rnd() ** 2;
    for (let k = 0; k < len; k++) { const j = ((y + k) % H) * W + x, f = Math.sin((k / len) * Math.PI); d[j] = Math.max(d[j], a * f); }
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
