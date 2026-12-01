'use client';
// WebGL-слой (r3f): свет из окна процедурного кабинета + стеклянный знак-слот на первом экране.
// Грузится лениво после прелоадера; на телефоне — только свет, без стекла.
import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, MeshTransmissionMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { sceneState } from '@/lib/gsap';

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// Полосы света от жалюзи на стене: угол, положение и цвет зависят от «времени суток» uDay.
const fragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uDay;
  uniform vec2 uRes;
  uniform float uMotion;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    float t = uTime * uMotion;

    // Пятно окна: утром справа сверху, вечером уходит влево и вниз.
    vec2 center = mix(vec2(0.55, 0.28), vec2(-0.45, -0.05), uDay);
    float angle = mix(-0.55, -1.05, uDay);
    mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
    vec2 q = rot * (p - center);
    q.x *= mix(1.0, 1.6, uDay); // вечером свет ложится длиннее

    float window = smoothstep(0.75, 0.15, length(q * vec2(0.85, 1.25)));
    // Ламели жалюзи, слегка «дышат» от сквозняка.
    float slats = sin(q.y * 46.0 + noise(q * 3.0 + t * 0.08) * 1.4);
    slats = smoothstep(-0.15, 0.55, slats);
    float light = window * slats;
    // Тень ветки за окном.
    light *= 1.0 - 0.35 * smoothstep(0.45, 0.8, noise(q * 2.2 + vec2(t * 0.05, 0.0)));

    vec3 morning = vec3(0.98, 1.0, 0.97);
    vec3 noon = vec3(0.86, 0.97, 0.88);
    vec3 evening = vec3(0.95, 0.70, 0.24);
    vec3 col = uDay < 0.5 ? mix(morning, noon, uDay * 2.0) : mix(noon, evening, uDay * 2.0 - 1.0);

    // На светлом утреннем фоне свет заметнее, на малахите и графите — приглушён, чтобы не спорить с текстом.
    float strength = uDay < 0.5 ? mix(0.5, 0.13, uDay * 2.0) : mix(0.13, 0.2, uDay * 2.0 - 1.0);
    float grain = (hash(uv * uRes + t) - 0.5) * 0.035;
    float a = clamp(light * strength + grain * window, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`;

function LightPlane() {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const { viewport, size, camera } = useThree();
  const vp = viewport.getCurrentViewport(camera, [0, 0, -3]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDay: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uMotion: { value: sceneState.reduced ? 0 : 1 },
    }),
    [],
  );
  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    uniforms.uDay.value = sceneState.day;
    uniforms.uRes.value.set(size.width, size.height);
  });
  return (
    <mesh position={[0, 0, -3]} scale={[vp.width * 1.02, vp.height * 1.02, 1]} renderOrder={-1}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial ref={mat} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} />
    </mesh>
  );
}

function pillShape(w: number, h: number) {
  const r = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -r);
  s.lineTo(w / 2 - r, -r);
  s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, r);
  s.absarc(-w / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
  return s;
}

const talc = new THREE.Color('#e7e9e4');

function GlassSlot() {
  const group = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const { viewport, camera, size } = useThree();
  const anchor = useRef<HTMLElement | null>(null);

  const glassGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(pillShape(3, 1), {
      depth: 0.32, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 10, curveSegments: 48,
    });
    g.center();
    return g;
  }, []);
  const fillGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(pillShape(1.45, 0.5), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 6, curveSegments: 32 });
    g.center();
    return g;
  }, []);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    anchor.current ??= document.getElementById('glass-anchor');
    const el = anchor.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const visible = r.bottom > -50 && r.top < size.height + 50 && r.width > 0;
    g.visible = visible;
    if (!visible) return;
    const vp = viewport.getCurrentViewport(camera, [0, 0, 0]);
    const cx = ((r.left + r.width / 2) / size.width - 0.5) * vp.width;
    const cy = -((r.top + r.height / 2) / size.height - 0.5) * vp.height;
    const scale = (r.width / size.width) * vp.width / 3.3;
    g.position.set(cx, cy, 0);
    g.scale.setScalar(scale);

    const k = 1 - Math.pow(0.002, dt);
    const tx = sceneState.reduced ? 0.2 : sceneState.pointerY * 0.25 + 0.15;
    const ty = sceneState.reduced ? -0.35 : sceneState.pointerX * 0.45 - 0.3;
    g.rotation.x += (tx - g.rotation.x) * k;
    g.rotation.y += (ty - g.rotation.y) * k;
    if (!sceneState.reduced) g.position.y += Math.sin(state.clock.elapsedTime * 0.8) * 0.04 * scale;
    if (fill.current) fill.current.position.x = -0.62 + Math.sin(state.clock.elapsedTime * 0.5) * (sceneState.reduced ? 0 : 0.03);
  });

  return (
    <group ref={group}>
      <mesh geometry={glassGeo}>
        <MeshTransmissionMaterial
          samples={6}
          resolution={512}
          thickness={0.55}
          roughness={0.12}
          transmission={1}
          ior={1.42}
          chromaticAberration={0.06}
          anisotropicBlur={0.2}
          distortion={0.12}
          distortionScale={0.4}
          temporalDistortion={0.06}
          backside
          backsideThickness={0.3}
          color="#f3f7f4"
          background={talc}
        />
      </mesh>
      <mesh ref={fill} geometry={fillGeo} position={[-0.62, 0, 0]}>
        <meshStandardMaterial color="#f2b33d" emissive="#f2b33d" emissiveIntensity={0.35} roughness={0.35} />
      </mesh>
    </group>
  );
}

export default function Scene({ glass }: { glass: boolean }) {
  return (
    <div className="scene" aria-hidden="true">
      <Canvas
        dpr={[1, glass ? 1.75 : 1.25]}
        gl={{ alpha: true, antialias: glass, powerPreference: 'high-performance' }}
        camera={{ position: [0, 0, 10], fov: 30 }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <LightPlane />
        {glass && (
          <>
            <ambientLight intensity={0.6} />
            <directionalLight position={[3, 4, 5]} intensity={1.4} />
            <Environment resolution={256} frames={1}>
              <Lightformer form="rect" intensity={3} position={[2, 3, 4]} scale={[6, 1.2, 1]} />
              <Lightformer form="rect" intensity={1.5} position={[-4, -1, 3]} scale={[3, 5, 1]} color="#dfe9e6" />
              <Lightformer form="ring" intensity={2} position={[0, 0, -6]} scale={4} color="#f2b33d" />
            </Environment>
            <GlassSlot />
          </>
        )}
      </Canvas>
    </div>
  );
}
