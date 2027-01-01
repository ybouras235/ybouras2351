import * as T from 'three';
import * as S from './shaders.js';
import { SPECIES } from './flowers.js';
import { Water } from './water.js';
import { Audio } from './audio.js';

const $ = id => document.getElementById(id), canvas = $('c'), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX = 32, DEPTH = 1.55, TOP = .42, CORNER = .5, LIFT = 1.35;
let renderer;
try { renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); } catch { $('fail').style.display = 'grid'; throw new Error('WebGL 2 unavailable'); }
renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.autoClear = true;
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); note('The picture was lost. Reload to refill the pool.', 1e9); });

/* ---------- light and shared uniforms ---------- */
const sun = new T.Vector3(-.50, .74, -.52).normalize();
const sunR = new T.Vector3(sun.x / 1.33, 0, sun.z / 1.33); sunR.y = Math.sqrt(1 - sunR.lengthSq());
const U = { uTime: { value: 0 }, uRaw: { value: 0 }, uSun: { value: sun }, uSunR: { value: sunR }, uPool: { value: new T.Vector4(4, 2, CORNER, DEPTH) }, uShadowMat: { value: new T.Matrix4() },
  uShadow: { value: null }, uPalm: { value: null }, uCaus: { value: null }, uSim: { value: null }, uPalmScale: { value: 10 }, uCope: { value: .56 } };
const mat = (v, f, extra = {}, o = {}) => new T.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...U, ...extra }, ...o });
const rt = (w, h, o) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, generateMipmaps: false, ...o });
const shadowRT = rt(1024, 1024, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
const causRT = rt(512, 512, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false });
U.uShadow.value = shadowRT.texture; U.uCaus.value = causRT.texture;

const scene = new T.Scene(), cam = new T.PerspectiveCamera(37, 1, .8, 70), shCam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 30);
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qScene = new T.Scene().add(quad), qCam = new T.Camera(); quad.frustumCulled = false;
const causMat = new T.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: S.causFrag, uniforms: { uTime: U.uTime }, depthTest: false, depthWrite: false });
const shadowMat = mat(S.shadowVert, S.shadowFrag, {}, { side: T.DoubleSide });

/* ---------- generated textures ---------- */
{ // tileable ripple slopes
  const N = 256, d = new Uint8Array(N * N * 4), w = []; for (let i = 0; i < 46; i++) { const a = rnd(0, 6.283), f = rnd(3, 21), x = Math.round(Math.cos(a) * f), z = Math.round(Math.sin(a) * f); w.push([x, z, rnd(0, 6.283), 1 / (2 + Math.hypot(x, z))]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let sx = 0, sz = 0; for (const [x, z, p, a] of w) { const c = Math.cos((x * i + z * j) / N * 6.28318 + p) * a; sx += c * x; sz += c * z; }
    const o = (j * N + i) * 4; d[o] = clamp(128 + sx * 16, 0, 255); d[o + 1] = clamp(128 + sz * 16, 0, 255); d[o + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; U.uRipple = { value: t };
}
{ // palm fronds seen as shadow
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.fillStyle = g.strokeStyle = '#000';
  const frond = (x, y, a, L, bend) => {
    const P = t => { const b = a + bend * t; return [x + Math.cos(b) * L * t, y + Math.sin(b) * L * t]; };
    g.lineWidth = 5; g.beginPath(); for (let t = 0; t <= 1; t += .05) g.lineTo(...P(t)); g.stroke();
    for (let t = .10; t < 1; t += .026) { const p = P(t), q = P(t + .01), d = Math.atan2(q[1] - p[1], q[0] - p[0]), l = L * .36 * Math.sin(Math.PI * Math.pow(t, .7) * .93 + .12);
      for (const s of [-1, 1]) { const e = d + s * (1.12 - .5 * t) + Math.sin(t * 41 + s) * .06, w = 4.6, ex = p[0] + Math.cos(e) * l, ey = p[1] + Math.sin(e) * l, mx = p[0] + Math.cos(e) * l * .4, my = p[1] + Math.sin(e) * l * .4;
        g.beginPath(); g.moveTo(...p); g.quadraticCurveTo(mx + Math.cos(e + 1.57) * w, my + Math.sin(e + 1.57) * w, ex, ey); g.quadraticCurveTo(mx - Math.cos(e + 1.57) * w, my - Math.sin(e + 1.57) * w, ...p); g.fill(); } } };
  const crown = (x, y, L, n, a0, a1) => { for (let i = 0; i < n; i++) frond(x, y, a0 + (a1 - a0) * i / (n - 1) + Math.sin(i * 7) * .1, L * (.85 + .2 * Math.abs(Math.sin(i * 3.1))), (i % 2 ? .34 : -.3)); };
  crown(60, 330, 340, 9, -1.5, 1.75); crown(985, 640, 330, 9, 1.5, 4.7); crown(560, 1010, 260, 6, 3.4, 5.9);
  const t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; U.uPalm.value = t;
}

/* ---------- pool ---------- */
const arch = k => mat(S.archVert, S.archFrag, { uKind: { value: k } }, { side: T.DoubleSide });
const archM = [0, 1, 2].map(arch); let archMeshes = [], water, hx = 4, hz = 2;
function outline(o) { // rounded rectangle offset outward by o: points, outward normals, arc length on the base line
  const r = CORNER, pts = []; let s = 0, px, pz; const add = (x, z, nx, nz) => { if (px !== undefined) s += Math.hypot(x - px, z - pz); px = x; pz = z; pts.push([x + nx * o, z + nz * o, nx, nz, s]); };
  const cs = [[hx - r, hz - r, 0], [r - hx, hz - r, 1], [r - hx, r - hz, 2], [hx - r, r - hz, 3]];
  for (const [cx, cz, q] of cs) for (let i = 0; i <= 12; i++) { const a = (q + i / 12) * Math.PI / 2; add(cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)); }
  const f = pts[0]; add(f[0] - f[2] * o, f[1] - f[3] * o, f[2], f[3]); return pts;
}
function buildPool() {
  for (const m of archMeshes) { scene.remove(m); m.geometry.dispose(); }
  const geo = (p, n, s, i) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(s, 1)); g.setIndex(i); return g; };
  // profile: [offset, y, normal offset, normal y]
  const prof = [[-.12, -DEPTH, -.1, 1], [-.035, -DEPTH + .035, -.7, .7], [0, -DEPTH + .12, -1, 0], [0, -.5, -1, 0], [0, 0, -1, 0], [0, .27, -1, 0], [0, .27, 0, -1], [-.04, .27, 0, -1]];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 - i / 8 * Math.PI; prof.push([-.04 + Math.cos(a) * .075, .345 + Math.sin(a) * .075, Math.cos(a), Math.sin(a)]); }
  prof.push([U.uCope.value, TOP, 0, 1]);
  const p = [], n = [], s = [], ix = []; let c = 0;
  for (const [o, y, no, ny] of prof) { const L = outline(o), l = Math.hypot(no, ny); c = L.length; for (const q of L) { p.push(q[0], y, q[1]); n.push(q[2] * no / l, ny / l, q[3] * no / l); s.push(q[4]); } }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < c - 1; i++) { const k = j * c + i; ix.push(k, k + c, k + 1, k + 1, k + c, k + c + 1); }
  const flat = (y, pts, hole) => { const sh = new T.Shape(pts.map(q => new T.Vector2(q[0], q[1]))); if (hole) sh.holes.push(new T.Path(hole.map(q => new T.Vector2(q[0], q[1])))); const g = new T.ShapeGeometry(sh), a = g.attributes.position, P = [], N = [], Q = []; for (let i = 0; i < a.count; i++) { P.push(a.getX(i), y, a.getY(i)); N.push(0, 1, 0); Q.push(0); } return geo(P, N, Q, [...g.index.array]); };
  archMeshes = [flat(-DEPTH, outline(-.11)), geo(p, n, s, ix), flat(TOP, [[-40, -40], [40, -40], [40, 40], [-40, 40]], outline(U.uCope.value).slice(0, -1).reverse())].map((g, i) => { const m = new T.Mesh(g, archM[i]); m.frustumCulled = false; scene.add(m); return m; });
  U.uPool.value.set(hx, hz, CORNER, DEPTH);
  const w = water?.whirl; water = new Water(hx, hz); water.time = U.uTime.value; if (w) { water.whirl.s = w.s; } U.uSim.value = water.tex; resetWhirl();
  const e = Math.max(hx, hz) + 1.2; Object.assign(shCam, { left: -e, right: e, top: e, bottom: -e }); shCam.position.copy(sun).multiplyScalar(13); shCam.lookAt(0, 0, 0); shCam.near = 3; shCam.far = 23; shCam.updateProjectionMatrix(); shCam.updateMatrixWorld();
  U.uShadowMat.value.makeScale(.5, .5, .5).setPosition(.5, .5, .5).multiply(shCam.projectionMatrix).multiply(shCam.matrixWorldInverse);
  U.uPalmScale.value = 2 * Math.max(hx, hz) + 4.5;
}
const resetWhirl = () => { water.whirl.x = 0; water.whirl.z = 0; };

/* ---------- camera: fixed pitch, pool fitted between the title and the dock ---------- */
const v3 = new T.Vector3(), v4 = new T.Vector3(); let W = 1, H = 1, pitch = 53;
const poolRim = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => [a + Math.sign(a) * U.uCope.value, TOP, b + Math.sign(b) * U.uCope.value]);
function place(d, tz) { const a = pitch * Math.PI / 180; cam.position.set(0, Math.sin(a) * d, tz + Math.cos(a) * d); cam.lookAt(0, 0, tz); cam.updateMatrixWorld(); }
function bounds(pts) { let b = [9, -9, 9, -9]; for (const p of pts) { v3.set(...p).project(cam); b = [Math.min(b[0], v3.x), Math.max(b[1], v3.x), Math.min(b[2], v3.y), Math.max(b[3], v3.y)]; } return b; }
function fit(pts, safe) { // nearest camera that keeps the rim inside the safe box
  let lo = 4, hi = 60, tz = 0; const cy = (safe[2] + safe[3]) / 2, solve = d => { let a = -14, b = 14; for (let i = 0; i < 16; i++) { tz = (a + b) / 2; place(d, tz); const q = bounds(pts); (q[2] + q[3]) / 2 < cy ? a = tz : b = tz; } return bounds(pts); };
  for (let i = 0; i < 16; i++) { const d = (lo + hi) / 2, q = solve(d); (q[0] >= safe[0] && q[1] <= safe[1] && q[2] >= safe[2] && q[3] <= safe[3]) ? hi = d : lo = d; }
  const q = solve(hi); return { d: hi, tz, fill: (q[1] - q[0]) * (q[3] - q[2]) };
}
let sceneRT, scale = 1, waterMat; const safePx = {};
function resize() {
  const nw = Math.max(1, innerWidth), nh = Math.max(1, innerHeight); W = nw; H = nh;
  const portrait = W / H < .95, dock = $('dock').getBoundingClientRect(), h1 = document.querySelector('header').getBoundingClientRect();
  const mx = Math.max(10, W * .025), bot = dock.top - Math.max(8, H * .02);
  let top = portrait ? h1.bottom + 12 : Math.max(10, H * .035); pitch = portrait ? 58 : 53; cam.fov = portrait ? 38 : 36; cam.aspect = W / H; cam.updateProjectionMatrix();
  U.uCope.value = portrait ? .36 : .56; const area = portrait ? 25 : 36; let best;
  for (let tries = 0; tries < 14; tries++, top += H * .02) { best = null; const safe = [mx / W * 2 - 1, 1 - mx / W * 2, 1 - bot / H * 2, 1 - top / H * 2];
  for (let a = portrait ? .44 : 1.4; a <= (portrait ? 1.05 : 2.4); a += .05) { const z = Math.sqrt(area / a) / 2, x = z * a, r = fit(poolRim(x, z), safe); if (!best || r.fill > best.fill + .004) best = { ...r, x, z }; }
    if (portrait) break; place(best.d, best.tz); // on wide screens the water must also clear the title
    const px = p => { v3.set(...p).project(cam); return [(v3.x + 1) * W / 2, (1 - v3.y) * H / 2]; }, A = px([-best.x, TOP, -best.z]), B = px([-best.x, TOP, best.z]);
    const y = h1.bottom + 10, x = A[0] + (B[0] - A[0]) * clamp((y - A[1]) / (B[1] - A[1]), 0, 1); if (A[1] > y || x > h1.right + 22) break; }
  if (Math.abs(best.x - hx) + Math.abs(best.z - hz) > .02 || !water) { const ox = hx, oz = hz; hx = best.x; hz = best.z; buildPool(); for (const f of flowers) { f.x *= hx / ox; f.z *= hz / oz; } }
  place(best.d, best.tz); Object.assign(safePx, { top, bot, mx }); buffers();
}
function buffers() {
  const dpr = clamp(devicePixelRatio || 1, 1.25, 2) * scale; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  const s = renderer.getDrawingBufferSize(new T.Vector2()); sceneRT?.dispose(); sceneRT?.depthTexture.dispose();
  sceneRT = rt(s.x, s.y, { samples: 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); sceneRT.depthTexture = new T.DepthTexture(s.x, s.y, T.UnsignedIntType); 
  waterMat.uniforms.uScene.value = sceneRT.texture; waterMat.uniforms.uDepth.value = sceneRT.depthTexture;
  waterMat.uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); waterMat.uniforms.uInvVP.value.copy(waterMat.uniforms.uVP.value).invert(); waterMat.uniforms.uCam.value.copy(cam.position);
}
waterMat = mat(S.quadVert, S.waterFrag, { uScene: { value: null }, uDepth: { value: null }, uRipple: U.uRipple, uInvVP: { value: new T.Matrix4() }, uVP: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() }, uWhirl: { value: new T.Vector3() } }, { depthTest: false, depthWrite: false });

/* ---------- flowers ---------- */
const flowers = []; for (const s of SPECIES) { s.g = s.geo(); s.g.computeBoundingSphere(); }
const flowerMat = s => mat(S.flowerVert, S.flowerFrag, { uTip: { value: s.tip }, uMid: { value: s.mid }, uThroat: { value: s.throat }, uGlow: { value: new T.Vector3(...s.glow) }, uMark: { value: new T.Vector4(...s.mark) }, uTint: { value: 0 }, uFlex: { value: 0 }, uLap: { value: s.id === "lily" ? .35 : 1 } }, { side: T.DoubleSide });
function add(k, x, y, z) {
  const s = SPECIES[k], m = new T.Mesh(s.g, flowerMat(s)); m.frustumCulled = false; scene.add(m); const size = s.scale * rnd(.93, 1.1);
  const f = { k, m, size, R: s.R * size, x, y, z, vx: 0, vy: 0, vz: 0, tx: rnd(-.2, .2), tz: rnd(-.2, .2), wx: 0, wz: 0, yaw: rnd(0, 6.28), spin: rnd(-.5, .5), flex: 0, vf: 0, dip: 0, seed: rnd(0, 99), age: 0, wet: y < .5, push: 0, out: 0 };
  m.material.uniforms.uTint.value = rnd(-1, 1); flowers.push(f); return f;
}
const live = () => flowers.filter(f => !f.out).length;
function inside(f, m) { // keep a circle of radius m inside the rounded pool, returning the wall normal when touching
  const ax = Math.abs(f.x), az = Math.abs(f.z), lx = hx - m, lz = hz - m; let hit = 0, nx = 0, nz = 0; if (ax > lx) { nx = Math.sign(f.x); f.x = nx * lx; hit = 1; } if (az > lz) { nz = Math.sign(f.z); f.z = nz * lz; hit = 1; }
  if (hit) { const d = f.vx * nx + f.vz * nz; if (d > 0) { f.vx -= 1.35 * d * nx; f.vz -= 1.35 * d * nz; } } return hit;
}
function spawn(k) {
  if (live() >= MAX) { note('The pool holds 32 flowers. Clear it to start again.'); return; }
  const s = SPECIES[k], m = s.R + .2; let best, bs = -1; // the emptiest of a few landing spots
  for (let i = 0; i < 14; i++) { const x = rnd(-hx + m, hx - m), z = rnd(-hz + m, hz - m); let d = 3; for (const f of flowers) d = Math.min(d, Math.hypot(f.x - x, f.z - z) - f.R); if (d > bs) { bs = d; best = [x, z]; } }
  let y = .8; for (let h = .8; h < 14; h += .1) { // highest point still fully on screen
    v3.set(best[0], h, best[1]); const d = v3.distanceTo(cam.position), ndc = v4.copy(v3).project(cam), r = s.R * 1.05 / (d * Math.tan(cam.fov * Math.PI / 360)); if (d < 3.2 || ndc.y + r * .9 > 1 || Math.abs(ndc.x) + r / cam.aspect > 1) break; y = h; }
  const f = add(k, best[0], y, best[1]); f.wet = false; f.spin = rnd(1.2, 2.6) * (Math.random() < .5 ? -1 : 1); f.wx = rnd(-1, 1); f.wz = rnd(-1, 1); return f;
}
const q0 = new T.Quaternion(), up = new T.Vector3(0, 1, 0), nrm = new T.Vector3();
function stepFlower(f, dt) {
  f.age += dt; const [h, sx, sz] = water.at(f.x, f.z), t = water.time, held = grab?.f === f, wh = water.whirl;
  let ax = 0, az = 0, ay = -7.2; const rest = h + .012 + (f.seed % 1) * .03, sub = rest - f.y, near = sub > -.06;
  if (held && mode === 'lift') {
    const ty = LIFT + .05 * Math.sin(t * 2), k = 70; ax = (grab.x - f.x) * k - f.vx * 14; az = (grab.z - f.z) * k - f.vz * 14; ay = (ty - f.y) * 42 - f.vy * 11;
    f.wx += clamp(f.vz * .9, -3, 3) * dt * 6; f.wz -= clamp(f.vx * .9, -3, 3) * dt * 6; f.wet = f.y < rest + .05 && f.wet;
  } else {
    if (near) {
      const s = clamp(sub / .10 + .6, 0, 2.3); ay += s * 7.2; const dv = f.vy; ay -= dv * 3.6 + dv * Math.abs(dv) * 1.1; 
      let fx = .05 * Math.sin(t * .13 + f.seed) + .03 * Math.sin(f.z * 1.3 + t * .2), fz = .05 * Math.cos(t * .11 + f.seed * 2) + .03 * Math.sin(f.x * 1.1 - t * .17), grip = 1.3;
      if (wh.s > .01) { const dx = f.x - wh.x, dz = f.z - wh.z, r = Math.hypot(dx, dz) + .05, u = wh.s * 1.5 * (r / .75) / (1 + (r / .75) ** 2) * 2 * Math.exp(-((r / 4) ** 2)), v = wh.s * .36 * Math.exp(-((r / 3.5) ** 2));
        fx += (-dz * u - dx * v) / r; fz += (dx * u - dz * v) / r; grip += 1.4 * wh.s; f.spin += (u / (r + .5) * .9 - f.spin) * dt * wh.s; }
      ax = (fx - f.vx) * grip - clamp(sx - wh.s * 0, -.6, .6) * 2.4 * (1 - .8 * wh.s); az = (fz - f.vz) * grip - clamp(sz, -.6, .6) * 2.4 * (1 - .8 * wh.s);
      if (!f.wet) { f.wet = true; impact(f); }
    } else if (f.y > rest + .5) f.wet = false;
    if (held) { // touch mode: follow the finger; a still press sinks the flower
      ax = (grab.x - f.x) * 60 - f.vx * 13; az = (grab.z - f.z) * 60 - f.vz * 13; const still = performance.now() - grab.moved > 220 || grab.force;
      f.push = clamp(f.push + (still ? dt * 2.3 : -dt * 2), 0, 1); if (f.push > 0) ay += f.push * (((h - .95) - f.y) * 30 - f.vy * 6) - 9 * f.push;
    }
  }
  if (!held && f.push) { if (f.y < h - .25) { f.vy += 1.1 + 2.0 * f.push; f.pop = true; } f.push = 0; }
  if (f.pop && f.y > h - .05) { f.pop = false; water.poke(f.x, f.z, .34, 1.5, .5); drops(f.x, f.z, 9, 1.5); audio.splash(.35, f.x / hx); }
  f.vx += ax * dt; f.vy += ay * dt; f.vz += az * dt; f.vy = clamp(f.vy, -7.5, 7); f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
  if (f.y < -DEPTH + .16) { f.y = -DEPTH + .16; f.vy = Math.max(0, f.vy); } 
  if (inside(f, f.R * .96) && f.wet) f.wz += f.vz * .2;
  // tilt follows the surface with its own inertia, so it rocks
  const inWater = f.wet && near, wob = f.y > h + .4 ? .16 : .05, ox = (inWater ? clamp(-sx, -.55, .55) : 0) + wob * Math.sin(t * 1.15 + f.seed), oz = (inWater ? clamp(-sz, -.55, .55) : 0) + wob * Math.cos(t * .97 + f.seed * 1.7), k = inWater ? 26 : 9, c = inWater ? 3.1 : 1.8;
  f.wx += ((ox - f.tx) * k - f.wx * c) * dt; f.wz += ((oz - f.tz) * k - f.wz * c) * dt; f.tx = clamp(f.tx + f.wx * dt, -.9, .9); f.tz = clamp(f.tz + f.wz * dt, -.9, .9);
  f.spin *= Math.exp(-(inWater ? .9 : .05) * dt); if (inWater) f.spin += .05 * Math.sin(t * .2 + f.seed * 3) * dt; f.yaw += f.spin * dt;
  const goal = f.y > h + .15 ? clamp(-f.vy * .085, -.3, .55) : clamp(-f.vy * .22, -.35, .6); f.vf += ((goal - f.flex) * 90 - f.vf * 8) * dt; f.flex += f.vf * dt;
  f.dip += ((near && f.y > h - .3 ? 1 : 0) - f.dip) * Math.min(1, dt * 9);
  const sp = Math.hypot(f.vx, f.vz); if (inWater && sp > .35 && f.y > h - .4) water.poke(f.x - f.vx * .05, f.z - f.vz * .05, f.R * .42, -Math.min(sp, 4) * 2.2 * dt, 0);
  if (f.out) { f.out += dt; const a = clamp(f.out - f.delay, 0, 1.1) / 1.1; f.fade = 1 - a * a * (3 - 2 * a); f.spin += a * 6 * dt; f.y -= a * .5 * dt; f.dip *= f.fade; if (a >= 1) f.dead = true; else if (a > .05 && !f.bid) { f.bid = 1; water.poke(f.x, f.z, .3, -.9, .15); audio.plink(.06, f.x / hx, 420 + f.k * 130); } }
}
function impact(f) { const s = clamp(-f.vy / 6.5, 0, 1); if (s < .08) return; water.poke(f.x, f.z, f.R * .55, -4.6 * s, .9 * s); drops(f.x, f.z, 5 + s * 26 | 0, 1.1 + 2.3 * s); audio.splash(s, f.x / hx); f.wx += rnd(-3, 3) * s; f.wz += rnd(-3, 3) * s; f.spin *= .4; f.vx *= .4; f.vz *= .4; }
function collide(dt) {
  for (let i = 0; i < flowers.length; i++) for (let j = i + 1; j < flowers.length; j++) { const a = flowers[i], b = flowers[j]; if (Math.abs(a.y - b.y) > .45 || a.out || b.out) continue; const dx = b.x - a.x, dz = b.z - a.z, r = (a.R + b.R) * .93, d = Math.hypot(dx, dz) || .01;
    if (d < r) { const p = (r - d) * 26 * dt, nx = dx / d, nz = dz / d; a.vx -= nx * p; a.vz -= nz * p; b.vx += nx * p; b.vz += nz * p; const rel = ((b.vx - a.vx) * -nz + (b.vz - a.vz) * nx) * .25 * dt; a.spin += rel; b.spin += rel; } }
}

/* ---------- droplets ---------- */
const DN = 260, dg = new T.InstancedBufferGeometry(); { const ico = new T.IcosahedronGeometry(1, 1); dg.setAttribute('position', ico.attributes.position); dg.setAttribute('aD', new T.InstancedBufferAttribute(new Float32Array(DN * 4), 4).setUsage(T.DynamicDrawUsage)); dg.instanceCount = 0; }
const dm = new T.Mesh(dg, mat(S.dropVert, S.dropFrag)); dm.frustumCulled = false; scene.add(dm); const dl = [];
function drops(x, z, n, v) { for (let i = 0; i < n && dl.length < DN; i++) { const a = rnd(0, 6.283), s = rnd(.25, 1) * v * .42, r = rnd(.1, .3); dl.push({ x: x + Math.cos(a) * r, y: .04, z: z + Math.sin(a) * r, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: v * rnd(.55, 1.15), s: rnd(.012, .038) }); } }
function stepDrops(dt) { for (let i = dl.length - 1; i >= 0; i--) { const d = dl[i]; d.vy -= 7.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const over = Math.abs(d.x) < hx - .05 && Math.abs(d.z) < hz - .05; if (d.y < (over ? 0 : TOP)) { if (over) water.poke(d.x, d.z, .07, -d.s * 22); dl.splice(i, 1); } } }

/* ---------- input ---------- */
let mode = 'touch', grab = null; const audio = new Audio(), ray = new T.Ray();
function onPlane(e, y) { v3.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2, .5).unproject(cam).sub(cam.position).normalize(); const t = (y - cam.position.y) / v3.y; return t > 0 ? { x: cam.position.x + v3.x * t, z: cam.position.z + v3.z * t } : null; }
function pick(e) { // ellipse around each flower as the tilted camera sees it
  let best = null, bd = e.pointerType === 'touch' ? 1.3 : 1.05; const sq = Math.sin(pitch * Math.PI / 180);
  for (const f of flowers) { if (f.out) continue; v3.set(f.x, f.y + .1, f.z); const d = v3.distanceTo(cam.position); v3.project(cam); const r = Math.max(f.R / (d * Math.tan(cam.fov * Math.PI / 360)) * H / 2, e.pointerType === 'touch' ? 24 : 10), dx = (e.clientX - (v3.x + 1) * W / 2) / r, dy = (e.clientY - (1 - v3.y) * H / 2) / (r * (sq * .9 + .1)), q = Math.hypot(dx, dy) - clamp(f.y, -1, 2) * .05; if (q < bd) { bd = q; best = f; } } return best; }
const inPool = (p, m = 0) => p && Math.abs(p.x) < hx - m && Math.abs(p.z) < hz - m;
const keep = (p, R) => ({ x: clamp(p.x, -hx + R * .96, hx - R * .96), z: clamp(p.z, -hz + R * .96, hz - R * .96) });
function down(e) {
  if (grab || e.button > 0) return; const p = onPlane(e, 0), f = mode === 'swirl' ? null : pick(e); try { canvas.setPointerCapture(e.pointerId); } catch {}
  if (f) { const g = onPlane(e, mode === 'lift' ? LIFT : 0); grab = { id: e.pointerId, f, x: f.x, z: f.z, ox: mode === 'lift' ? 0 : f.x - g.x, oz: mode === 'lift' ? 0 : f.z - g.z, moved: performance.now(), sx: e.clientX, sy: e.clientY };
    if (mode === 'lift') { Object.assign(grab, keep(g, f.R)); if (f.y > -.3) { drops(f.x, f.z, 8, 1); water.poke(f.x, f.z, .32, 1.6, .3); audio.splash(.18, f.x / hx); } } canvas.classList.add('grabbing'); return; }
  grab = { id: e.pointerId, lx: p?.x, lz: p?.z }; if (!inPool(p)) return;
  if (mode === 'swirl') Object.assign(water.whirl, keep(p, 1)); else { water.poke(p.x, p.z, .17, -2.3, .12); drops(p.x, p.z, 4, 1); audio.splash(.14, p.x / hx); }
}
function move(e) {
  if (!grab) { if (e.pointerType === 'mouse') canvas.classList.toggle('grab', mode !== 'swirl' && !!pick(e)); return; } if (grab.id !== e.pointerId) return;
  if (grab.f) { const g = onPlane(e, mode === 'lift' ? LIFT : 0); if (!g) return; Object.assign(grab, keep({ x: g.x + grab.ox, z: g.z + grab.oz }, grab.f.R)); if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) > 7) { grab.sx = e.clientX; grab.sy = e.clientY; grab.moved = performance.now(); } return; }
  const p = onPlane(e, 0); if (!p) return; if (mode === 'swirl') { if (inPool(p)) Object.assign(water.whirl, keep(p, 1)); }
  else { const d = Math.hypot(p.x - grab.lx, p.z - grab.lz), n = Math.min(12, Math.ceil(d / .09)); for (let i = 1; i <= n; i++) { const q = { x: grab.lx + (p.x - grab.lx) * i / n, z: grab.lz + (p.z - grab.lz) * i / n }; if (inPool(q)) water.poke(q.x, q.z, .12, -.55, .05); }
    if (d > .05 && inPool(p)) { for (const f of flowers) { const r = Math.hypot(f.x - p.x, f.z - p.z); if (r < 1.2 && f.y < .2) { f.vx += (p.x - grab.lx) * (1.2 - r) * .9; f.vz += (p.z - grab.lz) * (1.2 - r) * .9; } } if (Math.random() < .12) audio.plink(.05, p.x / hx); } }
  grab.lx = p.x; grab.lz = p.z;
}
function release(e) { if (grab && (!e || grab.id === e.pointerId)) { grab = null; canvas.classList.remove('grabbing'); } }
canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, release); addEventListener('blur', () => release());
canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });

/* ---------- interface ---------- */
let noteT; function note(s, ms = 2600) { const n = $('note'); n.textContent = s; n.style.bottom = H - $('dock').getBoundingClientRect().top + 12 + 'px'; n.classList.add('show'); clearTimeout(noteT); noteT = setTimeout(() => n.classList.remove('show'), ms); }
const HINT = { touch: 'Drag a flower, or hold it under', lift: 'Pick a flower up and let it fall', swirl: 'Drag to move the whirlpool' };
function setMode(m) { release(); if (m === 'swirl' && mode !== 'swirl' && water.whirl.s < .05) resetWhirl(); mode = m; for (const k of ['touch', 'lift', 'swirl']) $(k).setAttribute('aria-pressed', k === m); canvas.classList.remove('grab'); note(HINT[m]); }
for (const k of ['touch', 'lift', 'swirl']) $(k).onclick = () => setMode(k);
function clear() { const l = flowers.filter(f => !f.out); if (!l.length) return note('The pool is already clear'); release(); l.forEach((f, i) => { f.out = .0001; f.delay = i * Math.min(.09, 1.1 / l.length); }); }
$('clear').onclick = clear;
function sound() { const on = audio.toggle(); $('sound').setAttribute('aria-pressed', on); $('sound').lastChild.textContent = on ? 'Sound on' : 'Sound off'; } $('sound').onclick = sound;
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = e.key.toLowerCase(); if ('1234'.includes(k)) spawn(+k - 1); else ({ t: () => setMode('touch'), l: () => setMode('lift'), s: () => setMode('swirl'), c: clear, m: sound })[k]?.(); });
document.addEventListener('visibilitychange', () => audio.hide(document.hidden));
{ // dock portraits come from the real models
  const s = new T.Scene(), c = new T.PerspectiveCamera(26, 1.18, .1, 20); c.position.set(0, 2.55, 1.9); c.lookAt(0, .06, 0); renderer.setPixelRatio(1); renderer.setSize(208, 176, false); renderer.setClearColor(0, 0); U.uRaw.value = 1;
  $('flowers').innerHTML = SPECIES.map(f => `<button id="add-${f.id}" aria-label="Drop a ${(f.label || f.name).toLowerCase()}"><img alt=""><span>${f.name}</span></button>`).join('');
  SPECIES.forEach((f, i) => { const m = new T.Mesh(f.g, flowerMat(f)); m.scale.setScalar(.72 / f.R); m.rotation.y = .3; s.add(m); renderer.render(s, c); const b = $('add-' + f.id); b.firstChild.src = canvas.toDataURL(); b.onclick = () => spawn(i); s.remove(m); }); U.uRaw.value = 0;
}

/* ---------- loop ---------- */
const STEP = 1 / 60; let acc = 0, last = 0, slow = 0, count = 0;
function step() {
  U.uTime.value += STEP; const w = water.whirl, g = mode === 'swirl' ? 1 : 0; w.s += (g - w.s) * STEP * (g ? 1.3 : 1.8); audio.swirl(w.s);
  water.step(STEP); collide(STEP); for (const f of flowers) stepFlower(f, STEP); stepDrops(STEP);
  for (let i = flowers.length - 1; i >= 0; i--) if (flowers[i].dead) { scene.remove(flowers[i].m); flowers[i].m.material.dispose(); flowers.splice(i, 1); }
}
function draw() {
  water.pack(flowers);
  for (const f of flowers) { nrm.set(f.tx, 1, f.tz).normalize(); f.m.quaternion.setFromUnitVectors(up, nrm).multiply(q0.setFromAxisAngle(up, f.yaw)); f.m.position.set(f.x, f.y, f.z); f.m.scale.setScalar(f.size * (f.fade ?? 1) + 1e-4); f.m.material.uniforms.uFlex.value = f.flex; }
  const a = dg.attributes.aD; dl.forEach((d, i) => a.setXYZW(i, d.x, d.y, d.z, d.s)); dg.instanceCount = dl.length; a.needsUpdate = true;
  waterMat.uniforms.uWhirl.value.set(water.whirl.x, water.whirl.z, water.whirl.s);
  quad.material = causMat; renderer.setRenderTarget(causRT); renderer.render(qScene, qCam);
  for (const m of archMeshes) m.visible = false; dm.visible = false; scene.overrideMaterial = shadowMat; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(shadowRT); renderer.render(scene, shCam);
  for (const m of archMeshes) m.visible = true; dm.visible = dl.length > 0; scene.overrideMaterial = null; renderer.setRenderTarget(sceneRT); renderer.render(scene, cam);
  quad.material = waterMat; renderer.setRenderTarget(null); renderer.render(qScene, qCam);
}
function adapt(ms) { // drop resolution only after a sustained run of slow frames
  if (ms > 200) return; count++; slow += ms; if (count < 50) return; const avg = slow / count; count = slow = 0; if (avg > 21 && scale > .5) { scale = Math.max(.5, scale * .84); buffers(); }
}
function frame(t) { if (!paused) { const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); if (last) adapt(t - last); last = t; acc += dt; while (acc >= STEP) { step(); acc -= STEP; } draw(); } requestAnimationFrame(frame); }
let paused = false;
resize(); [[0, -.48, -.30], [2, .30, -.42], [3, .02, .30], [1, .58, .36], [3, -.62, .44]].forEach(([k, x, z]) => add(k, x * hx, -.04, z * hz));
for (let i = 0; i < 60; i++) step();
addEventListener('resize', resize); document.fonts?.ready.then(resize); requestAnimationFrame(frame);
if (calm) for (const f of flowers) f.spin = 0;
window.__bloom = { flowers, spawn, clear, setMode, pool: () => ({ hx, hz }), safe: safePx, get water() { return water; }, audio, drops: dl, rim: () => bounds(poolRim(hx, hz)), pause: v => paused = v, run(n) { for (let i = 0; i < n; i++) step(); draw(); }, screen(f) { v3.set(f.x, f.y, f.z).project(cam); return [(v3.x + 1) * W / 2, (1 - v3.y) * H / 2]; }, get scale() { return scale; }, set grabForce(v) { if (grab) grab.force = v; } };
