import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, ShaderMaterial, type Mesh } from 'three';
import { SKY_GLSL, skyUniforms } from '../render/skyShader';

export function Sky() {
  const ref = useRef<Mesh>(null);
  const material = useMemo(() => new ShaderMaterial({
    uniforms: skyUniforms(),
    side: BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p; }`,
    fragmentShader: `varying vec3 vDir; ${SKY_GLSL} void main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);\n#include <colorspace_fragment>\n}`,
  }), []);
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={material} renderOrder={-10} frustumCulled={false} onUpdate={(m) => m.layers.enable(1)}>
      <sphereGeometry args={[50, 48, 32]} />
    </mesh>
  );
}
