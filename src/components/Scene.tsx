'use client';
// WebGL-слой (r3f): «аура» из размытых сфер, которые тянутся к курсору. Грузится лениво после прелоадера.
import { useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sceneState } from '@/lib/gsap';

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// Размытые сферы кобальта, барвинка и сирени плывут и тянутся к курсору.
// uDay: 0 — светлая дымка, 1 — тёмно-синий вечерний подвал.
const fragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uDay;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  uniform float uMotion;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float blob(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    float t = uTime * 0.12 * uMotion;
    vec2 m = uPointer * vec2(aspect, 1.0) * 0.5;

    vec2 c1 = vec2(-0.42 * aspect, 0.02) + 0.12 * vec2(sin(t * 1.1), cos(t * 0.9)) + m * 0.18;
    vec2 c2 = vec2(0.4 * aspect, -0.3) + 0.14 * vec2(cos(t * 0.8), sin(t * 1.3)) + m * 0.28;
    vec2 c3 = vec2(0.12 * aspect, 0.4) + 0.1 * vec2(sin(t * 1.4), cos(t)) + m * 0.12;
    vec2 c4 = m * 0.9;

    float b1 = blob(p, c1, 0.34);
    float b2 = blob(p, c2, 0.42);
    float b3 = blob(p, c3, 0.3);
    float b4 = blob(p, c4, 0.24) * (1.0 - uDay);

    vec3 cobalt = vec3(0.176, 0.357, 0.843);
    vec3 peri = vec3(0.56, 0.64, 0.9);
    vec3 lilac = vec3(0.73, 0.71, 0.93);

    float w1 = b1 * 0.8, w2 = b2 * 0.55, w3 = b3 * 0.45, w4 = b4 * 0.5;
    float a = w1 + w2 + w3 + w4;
    vec3 col = (cobalt * w1 + peri * w2 + lilac * w3 + vec3(1.0) * w4) / max(a, 0.0001);
    // Вечером на тёмно-синем сферы уходят в кобальт, чтобы не сереть.
    col = mix(col, cobalt * 1.15, uDay * 0.65);
    a = clamp(a, 0.0, 1.0) * mix(0.9, 0.55, uDay);
    a += (hash(vUv * uRes + uTime) - 0.5) * 0.02;
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

function Aura() {
  const { viewport, size, camera } = useThree();
  const vp = viewport.getCurrentViewport(camera, [0, 0, -3]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDay: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uMotion: { value: sceneState.reduced ? 0 : 1 },
    }),
    [],
  );
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    uniforms.uDay.value = sceneState.day;
    uniforms.uRes.value.set(size.width, size.height);
    if (!sceneState.reduced) {
      const k = 1 - Math.pow(0.03, dt);
      uniforms.uPointer.value.x += (sceneState.pointerX - uniforms.uPointer.value.x) * k;
      uniforms.uPointer.value.y += (sceneState.pointerY - uniforms.uPointer.value.y) * k;
    }
  });
  return (
    <mesh position={[0, 0, -3]} scale={[vp.width * 1.02, vp.height * 1.02, 1]} renderOrder={-1}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} />
    </mesh>
  );
}

export default function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
        camera={{ position: [0, 0, 10], fov: 30 }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <Aura />
      </Canvas>
    </div>
  );
}
