import { HalfFloatType, Matrix4, PerspectiveCamera, Plane, Scene, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';
import { track, type Frame } from '../environment/Track';
import { SKY_GLSL, skyUniforms } from './skyShader';

/** Objects on this layer are drawn in the puddle mirror. */
export const MIRROR_LAYER = 1;

export const mirrorUniforms = {
  tMirror: { value: null as WebGLRenderTarget['texture'] | null },
  uMirror: { value: new Matrix4() },
  uMirrorOn: { value: 0 },
};
export const mirrorGLSL = SKY_GLSL;
export const mirrorSkyUniforms = skyUniforms;

const cam = new PerspectiveCamera();
cam.layers.set(MIRROR_LAYER);
const plane = new Plane(), n = new Vector3(), p = new Vector3(), dir = new Vector3(), up = new Vector3(), target = new Vector3();
const bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const clip = new Vector4(), q = new Vector4();
const f = {} as Frame;
let rt: WebGLRenderTarget | null = null;

/**
 * Planar reflection about the road surface just ahead of the rider. The road is
 * not one plane, but puddles are only legible nearby, where the error is small.
 */
export function renderMirror(gl: WebGLRenderer, scene: Scene, view: PerspectiveCamera, s: number, height: number) {
  mirrorUniforms.uMirrorOn.value = height > 0 ? 1 : 0;
  if (!height) return;
  const width = Math.round(height * Math.min(2.2, view.aspect));
  if (!rt) rt = new WebGLRenderTarget(width, height, { type: HalfFloatType });
  if (rt.width !== width || rt.height !== height) rt.setSize(width, height);
  mirrorUniforms.tMirror.value = rt.texture;

  track.frame(s + 3, f);
  const ch = Math.cos(f.heading), sh = Math.sin(f.heading);
  // forward = (sh, -slope, -ch), right = (ch, -bank, sh); normal = right x forward
  n.set(ch, -f.bank, sh).cross(dir.set(sh, -f.slope, -ch)).normalize();
  if (n.y < 0) n.negate();
  plane.setFromNormalAndCoplanarPoint(n, p.set(f.x, f.y, f.z));

  const reflect = (v: Vector3) => v.addScaledVector(n, -2 * v.dot(n));
  view.getWorldDirection(dir);
  target.copy(view.position).add(dir);
  cam.position.copy(view.position).addScaledVector(n, -2 * plane.distanceToPoint(view.position));
  target.addScaledVector(n, -2 * plane.distanceToPoint(target));
  cam.up.copy(reflect(up.set(0, 1, 0).applyQuaternion(view.quaternion)));
  cam.lookAt(target);
  cam.near = view.near; cam.far = view.far;
  cam.projectionMatrix.copy(view.projectionMatrix);
  cam.updateMatrixWorld();
  mirrorUniforms.uMirror.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

  // Oblique near plane (Lengyel): nothing below the road surface leaks into the reflection.
  const local = plane.clone().applyMatrix4(cam.matrixWorldInverse), e = cam.projectionMatrix.elements;
  clip.set(local.normal.x, local.normal.y, local.normal.z, local.constant);
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

  const shadows = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false;
  gl.setRenderTarget(rt);
  gl.render(scene, cam);
  gl.setRenderTarget(null);
  gl.shadowMap.autoUpdate = shadows;
}
