import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Color } from 'three';
import { groundMaterial } from '../render/groundMaterial';
import { noiseTexture } from '../render/textures';
import { smoothstep } from '../math';
import { track } from './Track';
import { CELL, field, fieldHeight, groundHeight } from './terrainData';
import { world } from '../GameLoop';
import { useFrame } from '@react-three/fiber';

const CHUNK = 28;

function buildField() {
  const g = new Group(), mat = groundMaterial();
  const { nx, nz, h, x0, z0 } = field;
  const H = (i: number, j: number) => h[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let cj = 0; cj < nz - 1; cj += CHUNK) for (let ci = 0; ci < nx - 1; ci += CHUNK) {
    const w = Math.min(CHUNK, nx - 1 - ci), d = Math.min(CHUNK, nz - 1 - cj);
    const pos = new Float32Array((w + 1) * (d + 1) * 3), nor = new Float32Array(pos.length), idx: number[] = [];
    let max = -Infinity;
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const k = (j * (w + 1) + i) * 3, a = ci + i, b = cj + j, y = H(a, b);
      max = Math.max(max, y);
      pos.set([x0 + a * CELL, y, z0 + b * CELL], k);
      const gx = (H(a - 1, b) - H(a + 1, b)) / (2 * CELL), gz = (H(a, b - 1) - H(a, b + 1)) / (2 * CELL), l = Math.hypot(gx, 1, gz);
      nor.set([gx / l, 1 / l, gz / l], k);
      if (i < w && j < d) { const q = j * (w + 1) + i; idx.push(q, q + w + 1, q + 1, q + 1, q + w + 1, q + w + 2); }
    }
    if (max < -4) continue; // open water
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('normal', new BufferAttribute(nor, 3));
    geo.setIndex(idx);
    const m = new Mesh(geo, mat);
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Verge strips: a fine ribbon from the shoulder out to where the heightfield takes over. */
function buildVerge() {
  const offs = [5.9, 7.5, 9.5, 12, 15, 18, 20], step = 3;
  const rows = Math.floor((track.end - track.start) / step);
  const g = new Group(), mat = groundMaterial();
  for (const side of [-1, 1]) for (let r0 = 0; r0 < rows; r0 += 60) {
    const n = Math.min(60, rows - r0), pos: number[] = [], idx: number[] = [], w = offs.length;
    for (let r = 0; r <= n; r++) {
      const s = track.start + (r0 + r) * step;
      offs.forEach((o, i) => {
        const p = track.point(s, o * side, -0.02);
        if (i > 1) p.y = groundHeight(p.x, p.z) + 0.1;
        if (i === w - 1) p.y -= 1.2;
        pos.push(p.x, p.y, p.z);
        if (r < n && i < w - 1) {
          const a = r * w + i, b = a + w;
          if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      });
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new Mesh(geo, mat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    g.add(m);
  }
  return g;
}

function buildSea() {
  const size = 7000, seg = 140;
  const cz = (track.frame(0).z + track.frame(track.end).z) / 2;
  const geo = new PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).translate(900, 0, cz);
  const p = geo.attributes.position, shallow = new Float32Array(p.count);
  const inside = (x: number, z: number) => x > field.x0 && x < field.x0 + (field.nx - 1) * CELL && z > field.z0 && z < field.z0 + (field.nz - 1) * CELL;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    shallow[i] = inside(x, z) ? smoothstep(-14.5, -3, fieldHeight(x, z)) : 0;
  }
  geo.setAttribute('shallow', new BufferAttribute(shallow, 1));
  const mat = new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, {
      tNoise: { value: null }, uTime: { value: 0 },
      cDeep: { value: new Color('#1560b4') }, cMid: { value: new Color('#2b8fd0') }, cShallow: { value: new Color('#4fd6d2') },
    }]),
    vertexShader: `attribute float shallow; varying float vS; varying vec2 vP;
      #include <fog_pars_vertex>
      void main(){ vS = shallow; vP = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D tNoise; uniform float uTime; uniform vec3 cDeep, cMid, cShallow; varying float vS; varying vec2 vP;
      uniform vec3 fogColor; varying float vFogDepth;
      void main(){
        float a = texture2D(tNoise, vP * vec2(0.0011, 0.0024) + uTime * 0.002).r;
        float b = texture2D(tNoise, vP * vec2(0.004, 0.011) - uTime * 0.004).g;
        float t = a * 0.7 + b * 0.35;
        vec3 c = mix(cDeep, cMid, smoothstep(0.42, 0.58, t));
        c = mix(c, cShallow, clamp(smoothstep(0.6, 0.72, t) * 0.55 + smoothstep(0.1, 0.9, vS + (b - 0.5) * 0.4), 0.0, 1.0));
        float foam = smoothstep(0.63, 0.67, texture2D(tNoise, vP * vec2(0.008, 0.03) + uTime * 0.006).g);
        c = mix(c, vec3(0.86, 0.96, 1.0), foam * (0.3 + 0.5 * vS));
        gl_FragColor = vec4(c, 1.0);
        // Lighter haze than the land gets, so the bay stays a saturated blue to the horizon.
        float haze = 1.0 - exp(-vFogDepth * vFogDepth * 0.00000009);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze * 0.8);
        #include <colorspace_fragment>
      }`,
  });
  mat.uniforms.tNoise.value = noiseTexture();
  return new Mesh(geo, mat);
}

export function Terrain() {
  const parts = useMemo(() => ({ field: buildField(), verge: buildVerge(), sea: buildSea() }), []);
  useFrame(() => { (parts.sea.material as ShaderMaterial).uniforms.uTime.value = world.clock; });
  return <><primitive object={parts.field} /><primitive object={parts.verge} /><primitive object={parts.sea} /></>;
}
