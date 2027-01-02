import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Color, DirectionalLight, FogExp2, HemisphereLight, Object3D, PCFShadowMap, PerspectiveCamera } from 'three';
import { useGame } from '../store/gameStore';
import { audio } from '../audio/AudioManager';
import { world } from './GameLoop';
import { debugFrame } from './debug';
import { FollowCamera } from './camera/FollowCamera';
import { Effects } from './environment/Effects';
import { Obstacles, Roadside } from './environment/Obstacles';
import { Road } from './environment/Road';
import { Sky } from './environment/Sky';
import { Terrain } from './environment/Terrain';
import { track } from './environment/Track';
import { Trees } from './environment/Trees';
import { Skateboarder } from './player/Skateboarder';
import { MIRROR_LAYER, renderMirror } from './render/mirror';
import { PAL, SUN } from './render/palette';
import { QUALITY, type Quality } from './render/quality';

/** Advances the simulation before anything reads it. */
function Simulation() {
  useFrame((_, dt) => {
    const { phase, settings, finish } = useGame.getState();
    world.sensitivity = settings.controls;
    if (phase !== 'paused') {
      world.advance(dt);
      if (phase === 'playing' && world.result) finish(world.result);
    }
    audio.update(phase === 'paused');
  }, -2);
  return null;
}

function Lights({ quality }: { quality: Quality }) {
  const lights = useMemo(() => {
    const sun = new DirectionalLight(PAL.sunLight, 2.5), sky = new HemisphereLight(PAL.skyLight, PAL.groundLight, 1.55), target = new Object3D();
    sun.target = target;
    sun.layers.enable(MIRROR_LAYER); sky.layers.enable(MIRROR_LAYER);
    if (quality.shadowMap) {
      sun.castShadow = true;
      sun.shadow.mapSize.setScalar(quality.shadowMap);
      const c = sun.shadow.camera;
      c.left = -34; c.right = 34; c.top = 42; c.bottom = -26; c.near = 1; c.far = 190;
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.intensity = 0.85;
    }
    return { sun, sky, target };
  }, [quality]);
  useEffect(() => () => lights.sun.dispose(), [lights]);
  useFrame(() => {
    const p = track.point(world.player.s + 14, 0);
    // Move in whole-metre steps so shadow edges don't crawl.
    lights.target.position.set(Math.round(p.x), Math.round(p.y), Math.round(p.z));
    lights.sun.position.copy(lights.target.position).addScaledVector(SUN, 90);
  }, -1);
  return <><primitive object={lights.sun} /><primitive object={lights.sky} /><primitive object={lights.target} /></>;
}

function CameraRig() {
  const rig = useMemo(() => new FollowCamera(), []);
  const runId = useGame((s) => s.runId), time = useRef(0);
  useEffect(() => { rig.snap(world); }, [rig, runId]);
  useEffect(() => world.on((e) => {
    if (e.type === 'bail') rig.kick(1); else if (e.type === 'hit') rig.kick(0.6); else if (e.type === 'land' && e.hard) rig.kick(0.4);
  }), [rig]);
  useFrame(({ camera }, dt) => {
    const { phase, settings } = useGame.getState();
    if (phase === 'paused') return;
    time.current += Math.min(dt, 0.1);
    rig.sensitivity = settings.camera;
    rig.update(camera as PerspectiveCamera, world, Math.min(dt, 0.1), time.current);
  }, -1);
  return null;
}

/** Takes over the frame: puddle mirror first, then the real view. */
function Pipeline({ quality }: { quality: Quality }) {
  const setReady = useGame((s) => s.setReady), frames = useRef(0);
  useFrame(({ gl, scene, camera }) => {
    renderMirror(gl, scene, camera as PerspectiveCamera, world.player.s, quality.mirror);
    gl.render(scene, camera);
    debugFrame(gl);
    if (++frames.current === 2) setReady();
  }, 1);
  return null;
}

function Atmosphere() {
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.fog = new FogExp2(new Color(PAL.fog).getHex(), 0.00125); }, [scene]);
  return null;
}

export function GameScene() {
  const id = useGame((s) => s.settings.quality), quality = QUALITY[id];
  // Resolution adapts below the preset's ceiling when a device can't hold its frame rate.
  const [scale, setScale] = useState(1);
  useEffect(() => setScale(1), [id]);
  const shadow = quality.shadowMap > 0;
  return (
    <Canvas
      className="stage" flat shadows={{ type: PCFShadowMap }} dpr={Math.max(0.6, Math.min(window.devicePixelRatio, quality.dpr) * scale)}
      gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 60, near: 0.3, far: 5200 }}
    >
      <PerformanceMonitor
        key={id} ms={300} iterations={6} bounds={() => [42, 57]} step={0.25} factor={1}
        onChange={({ factor }) => { setScale(0.6 + 0.4 * factor); if (factor === 0) useGame.getState().stepDown(); }}
      />
      <Atmosphere />
      <Simulation />
      <CameraRig />
      <Lights quality={quality} />
      <Sky />
      <Terrain />
      <Road />
      <Trees quality={quality} />
      <Roadside shadow={shadow} />
      <Obstacles shadow={shadow} />
      <Skateboarder key={id} outlines={quality.outlines} blobShadow={!shadow} />
      <Effects />
      <Pipeline quality={quality} />
    </Canvas>
  );
}
