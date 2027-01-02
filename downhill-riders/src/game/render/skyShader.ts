import { Color } from 'three';
import { cloudTexture, noiseTexture, SKY } from './textures';

export const skyUniforms = () => ({
  tCloud: { value: cloudTexture() },
  tNoise: { value: noiseTexture() },
  cZenith: { value: new Color('#0d2f96') },
  cMid: { value: new Color('#1f63d2') },
  cLow: { value: new Color('#62b2f0') },
  cHorizon: { value: new Color('#b5dcf4') },
});

/** vec3 skyColor(vec3 dir): gradient, wind-combed cirrus and the painted cloud strip. */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D tCloud;
uniform sampler2D tNoise;
uniform vec3 cZenith, cMid, cLow, cHorizon;
vec3 skyColor(vec3 dir) {
  float el = asin(clamp(dir.y, -1.0, 1.0));
  vec3 c = mix(cHorizon, cLow, smoothstep(0.0, 0.16, el));
  c = mix(c, cMid, smoothstep(0.1, 0.42, el));
  c = mix(c, cZenith, smoothstep(0.4, 1.1, el));
  // Cirrus lives on a flat layer overhead, so it fans out toward the horizon.
  vec2 p = dir.xz / (max(dir.y, 0.0) + 0.16);
  float warp = textureLod(tNoise, p * 0.07, 0.0).r - 0.5;
  vec2 cq = vec2(p.x * 0.62 + p.y * 0.2 + warp * 0.5, p.y * 1.15 + p.x * 0.18 + warp * 0.6);
  float streak = textureLod(tNoise, cq, 0.0).a * 0.55 + textureLod(tNoise, cq * 2.3 + 0.37, 0.0).a * 0.45;
  float patchy = textureLod(tNoise, p * 0.13 + 0.3, 0.0).r;
  float cirrus = smoothstep(0.5, 0.66, streak + (patchy - 0.5) * 0.7) * smoothstep(0.24, 0.6, el);
  c = mix(c, vec3(0.78, 0.88, 1.0), cirrus * 0.5);
  float v = (el - ${SKY.elMin.toFixed(4)}) / ${(SKY.elMax - SKY.elMin).toFixed(4)};
  float u = atan(dir.x, -dir.z) / ${SKY.azSpan.toFixed(6)} + 0.5;
  vec4 cl = textureLod(tCloud, vec2(u, clamp(v, 0.002, 0.998)), 0.0);
  return mix(c, cl.rgb, cl.a * step(v, 0.998));
}
`;
