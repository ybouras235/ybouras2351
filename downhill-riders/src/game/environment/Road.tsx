import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial } from 'three';
import { noiseTexture, wetTexture } from '../render/textures';
import { mirrorGLSL, mirrorSkyUniforms, mirrorUniforms } from '../render/mirror';
import { track } from './Track';
import { world } from '../GameLoop';

const time = { value: 0 };

function roadMaterial() {
  const m = new MeshLambertMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mirrorSkyUniforms(), mirrorUniforms, {
      tNoise: { value: noiseTexture() }, tWet: { value: wetTexture() }, uTime: time,
      cDark: { value: new Color('#484a60') }, cLight: { value: new Color('#74758c') }, cGravel: { value: new Color('#85808a') },
      cYellow: { value: new Color('#ffc21f') }, cWhite: { value: new Color('#f6f8ff') },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 rd; varying vec2 vRd; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd = rd; vW = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRd; varying vec3 vW;
        uniform sampler2D tWet, tMirror; uniform mat4 uMirror; uniform float uMirrorOn, uTime;
        uniform vec3 cDark, cLight, cGravel, cYellow, cWhite;
        ${mirrorGLSL}
        float band(float x, float c, float w, float soft) { return 1.0 - smoothstep(w - soft, w + soft, abs(x - c)); }`)
      .replace('#include <color_fragment>', `
        float d = vRd.x, s = vRd.y;
        float aa = fwidth(d) + 0.006;
        float big = texture2D(tNoise, vec2(d * 0.03, s * 0.011)).r;
        float streak = texture2D(tNoise, vec2(d * 0.055, s * 0.012)).a;
        float fine = texture2D(tNoise, vec2(d, s) * 0.45).b;
        float chip = texture2D(tNoise, vec2(d * 0.3, s * 0.3)).g;
        vec3 c = mix(cDark, cLight, smoothstep(0.34, 0.66, big * 0.5 + streak * 0.5));
        c = mix(c, cDark * 0.72, smoothstep(0.6, 0.72, streak) * 0.75);
        c = mix(c, cLight * 1.12, smoothstep(0.64, 0.7, texture2D(tNoise, vec2(d * 0.07 + 0.4, s * 0.006)).a) * 0.5);
        c *= 0.95 + 0.1 * fine;
        float worn = smoothstep(0.3, 0.42, chip);
        // Solid centre line through bends' approaches, dashed on the rest; white edges.
        float dash = step(0.38, fract(s / 9.0));
        float solid = step(0.5, fract(s / 430.0));
        c = mix(c, cYellow, band(d, 0.0, 0.11, aa) * max(dash, solid) * worn);
        c = mix(c, cWhite, band(abs(d), 4.72, 0.09, aa) * (0.35 + 0.65 * worn));
        // Chequered line at the start and finish.
        float line = step(abs(s - ${track.finish.toFixed(1)}), 1.5) + step(abs(s - 15.0), 0.75);
        float chk = mod(floor(d / 0.75) + floor(s / 0.75), 2.0);
        c = mix(c, mix(cDark * 0.4, cWhite, chk), clamp(line, 0.0, 1.0) * step(abs(d), 4.6));
        float edge = smoothstep(5.0, 5.12, abs(d) + (chip - 0.5) * 0.35);
        c = mix(c, cGravel * (0.78 + 0.4 * chip), edge);

        vec2 wuv = vec2((d + (chip - 0.5) * 0.5) / 12.0 + 0.5, (s + (chip - 0.5) * 1.2 - ${track.start.toFixed(1)} + 0.5) / ${track.n.toFixed(1)});
        float wet = texture2D(tWet, wuv).r * (1.0 - smoothstep(5.0, 5.9, abs(d)));
        float puddle = smoothstep(0.5, 0.6, wet);
        c *= 1.0 - 0.34 * smoothstep(0.06, 0.45, wet);
        diffuseColor.rgb = c;`)
      .replace('#include <opaque_fragment>', `
        if (puddle > 0.001) {
          float r1 = texture2D(tNoise, vW.xz * 0.16 + uTime * 0.05).g - 0.5;
          float r2 = texture2D(tNoise, vW.zx * 0.21 - uTime * 0.04).g - 0.5;
          vec3 V = normalize(vW - cameraPosition);
          vec3 R = reflect(V, normalize(vec3(r1 * 0.05, 1.0, r2 * 0.05)));
          vec3 refl = skyColor(R);
          if (uMirrorOn > 0.5) {
            vec4 mp = uMirror * vec4(vW, 1.0);
            vec2 muv = mp.xy / mp.w + vec2(r1, r2) * 0.018;
            refl = texture2D(tMirror, clamp(muv, 0.002, 0.998)).rgb;
          }
          float fres = 0.62 + 0.38 * pow(1.0 - clamp(-V.y, 0.0, 1.0), 2.0);
          float rim = smoothstep(0.5, 0.57, wet) * (1.0 - smoothstep(0.57, 0.68, wet));
          outgoingLight = mix(outgoingLight, refl * 0.93 + rim * 0.05, puddle * fres * 0.94);
        }
        #include <opaque_fragment>`);
  };
  return m;
}

function buildRoad() {
  const ds = [-6.1, -5, -2.5, 0, 2.5, 5, 6.1], step = 1.5, w = ds.length;
  const rows = Math.floor((track.end - track.start) / step);
  const g = new Group(), mat = roadMaterial();
  for (let r0 = 0; r0 < rows; r0 += 120) {
    const n = Math.min(120, rows - r0), pos: number[] = [], rd: number[] = [], idx: number[] = [];
    for (let r = 0; r <= n; r++) {
      const s = track.start + (r0 + r) * step;
      ds.forEach((d, i) => {
        const p = track.point(s, d, Math.abs(d) > 6 ? -0.05 : 0);
        pos.push(p.x, p.y, p.z); rd.push(d, s);
        if (r < n && i < w - 1) { const a = r * w + i, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      });
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('rd', new BufferAttribute(new Float32Array(rd), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new Mesh(geo, mat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    g.add(m);
  }
  return g;
}

export function Road() {
  const road = useMemo(buildRoad, []);
  useFrame(() => { time.value = world.clock; });
  return <primitive object={road} />;
}
