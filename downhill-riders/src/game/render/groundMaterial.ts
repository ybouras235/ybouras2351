import { Color, MeshLambertMaterial } from 'three';
import { noiseTexture } from './textures';

/** Painterly grass/rock/sand, patterned in world space so that ribbon and heightfield match seamlessly. */
export function groundMaterial() {
  const m = new MeshLambertMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tNoise: { value: noiseTexture() },
      cA: { value: new Color('#2f8a3a') }, cB: { value: new Color('#55b23c') }, cC: { value: new Color('#96d04a') },
      cRock: { value: new Color('#8d8798') }, cRockD: { value: new Color('#655f78') }, cSand: { value: new Color('#ecd9a6') },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN;
        uniform sampler2D tNoise; uniform vec3 cA, cB, cC, cRock, cRockD, cSand;`)
      .replace('#include <color_fragment>', `
        float big = texture2D(tNoise, vW.xz * 0.0045).r;
        float med = texture2D(tNoise, vW.xz * 0.021).g;
        float dab = texture2D(tNoise, vec2(vW.x * 0.09, vW.z * 0.09 + vW.y * 0.1)).g;
        float tone = big * 0.55 + med * 0.3 + dab * 0.28;
        vec3 g = mix(cA, cB, smoothstep(0.46, 0.53, tone));
        g = mix(g, cC, smoothstep(0.6, 0.66, tone));
        g = mix(g, g * 0.84, smoothstep(0.62, 0.68, texture2D(tNoise, vW.xz * 0.35).g) * 0.8);
        float flatness = normalize(vWN).y;
        float strata = texture2D(tNoise, vec2((vW.x + vW.z) * 0.02, vW.y * 0.09)).g;
        vec3 rock = mix(cRockD, cRock, smoothstep(0.42, 0.56, strata));
        g = mix(rock, g, smoothstep(0.66, 0.74, flatness + (dab - 0.5) * 0.25));
        g = mix(cSand, g, smoothstep(1.2, 2.6, vW.y + (med - 0.5) * 3.0));
        diffuseColor.rgb = g;`);
  };
  return m;
}
