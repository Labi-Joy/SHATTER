"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import {
  EffectComposer,
  Bloom,
  Vignette,
  ChromaticAberration,
  DepthOfField,
  Noise,
} from "@react-three/postprocessing";
import { BlendFunction } from "postprocessing";
import { useMemo, useRef } from "react";
import { Color, DoubleSide, Fog, Group, Vector2 } from "three";

/**
 * Cinematic first-person glass bridge scene. Full-bleed hero on /.
 *
 * Composition follows design/shatter.jpeg:
 * - two-lane deck of 6 rows over a warm night city
 * - steel rails, posts, cables, center beam
 * - one cracked near-right pane as hero
 * - loose glass shards suspended in the fog
 * - green FINISH gate at the far end with three silhouettes
 *
 * Quality tiers:
 *   high   - MeshPhysicalMaterial transmission on 3 near rows,
 *            N8AO, DOF, film grain, DPR up to 2
 *   medium - mobile default, no transmission, DPR up to 1.5, grain on
 *   low    - mobile fallback, flat materials, no DOF, no grain
 */

const ROWS = 6;
const ROW_DEPTH = 2.6;
const LANE_WIDTH = 1.9;
const PANE_HEIGHT = 0.06;
const RAIL_HEIGHT = 1.05;
const DECK_Z_START = -1.2;
const FINISH_Z = DECK_Z_START - ROWS * ROW_DEPTH - 1.2;

type Quality = "high" | "medium" | "low";

export function BridgeScene3D({ quality = "high" }: { quality?: Quality }) {
  const dpr = quality === "high" ? [1, 2] : quality === "medium" ? [1, 1.5] : [1, 1];
  const bloomRadius = quality === "high" ? 0.9 : 0.65;
  const samples = quality === "high" ? 8 : 4;

  return (
    <Canvas
      dpr={dpr as [number, number]}
      gl={{ antialias: quality !== "low", alpha: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 1.55, DECK_Z_START + 1.6], fov: 58, near: 0.1, far: 240 }}
      onCreated={({ scene }) => {
        scene.background = new Color("#040812");
        scene.fog = new Fog("#0a1726", 7, 48);
      }}
    >
      <CameraRig />

      <ambientLight intensity={0.16} color={"#8ea9c7"} />
      <hemisphereLight args={["#9fd2ff", "#120a1a", 0.32]} />

      {/* Warm city uplight from below */}
      <pointLight position={[0, -16, -18]} intensity={95} color={"#ff9d44"} distance={75} decay={2} />
      <pointLight position={[-6, -10, -22]} intensity={30} color={"#ffb860"} distance={55} decay={2.2} />

      {/* Green finish glow */}
      <pointLight position={[0, 2.3, FINISH_Z]} intensity={42} color={"#59ffa0"} distance={28} />
      <pointLight position={[0, 1.5, FINISH_Z - 0.4]} intensity={18} color={"#1dffb3"} distance={14} />

      {/* Cool rim behind + above camera */}
      <directionalLight position={[3, 5, 4]} intensity={0.55} color={"#cfe8ff"} />
      <directionalLight position={[-4, 3, 2]} intensity={0.35} color={"#7fd3e8"} />

      <Environment preset="night" background={false} />

      <CityBackdrop />
      <SkylineSilhouette />
      <FogFloor />
      <BridgeDeck quality={quality} />
      <Rails />
      <SupportCables />
      <FinishGate />
      <Silhouettes />
      <FloatingShards quality={quality} />
      <CyanSweep />

      <EffectComposer multisampling={samples} enableNormalPass={false}>
        {quality === "high" ? (
          <DepthOfField focusDistance={0.021} focalLength={0.03} bokehScale={2.4} />
        ) : (
          <></>
        )}
        <Bloom intensity={1.4} mipmapBlur luminanceThreshold={0.38} luminanceSmoothing={0.2} radius={bloomRadius} />
        <ChromaticAberration offset={new Vector2(0.0008, 0.0014)} radialModulation={false} modulationOffset={0} />
        {quality !== "low" ? <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.35} /> : <></>}
        <Vignette eskil={false} offset={0.22} darkness={1} blendFunction={BlendFunction.NORMAL} />
      </EffectComposer>
    </Canvas>
  );
}

// Breathing camera + occasional slow head-turn.
function CameraRig() {
  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime();
    camera.position.y = 1.55 + Math.sin(t * 0.55) * 0.015;
    camera.rotation.x = -0.16 + Math.sin(t * 0.4) * 0.006;
    camera.rotation.y = Math.sin(t * 0.18) * 0.012;
  });
  return null;
}

function CityBackdrop() {
  const canvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 1440;
    c.height = 810;
    const ctx = c.getContext("2d");
    if (!ctx) return null;

    // Base night-sky vertical gradient
    const g = ctx.createLinearGradient(0, 0, 0, 810);
    g.addColorStop(0, "#040812");
    g.addColorStop(0.35, "#0e1726");
    g.addColorStop(0.55, "#1a1811");
    g.addColorStop(0.75, "#0f0708");
    g.addColorStop(1, "#040408");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1440, 810);

    // Horizon glow
    const glow = ctx.createRadialGradient(720, 460, 20, 720, 460, 540);
    glow.addColorStop(0, "rgba(255, 170, 90, 0.42)");
    glow.addColorStop(0.5, "rgba(255, 130, 60, 0.18)");
    glow.addColorStop(1, "rgba(255, 120, 60, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1440, 810);

    // Distant layered buildings (dark)
    for (let layer = 0; layer < 3; layer++) {
      const base = 500 + layer * 55;
      const tint = `rgba(${6 + layer * 10}, ${10 + layer * 12}, ${22 + layer * 14}, ${0.6 + layer * 0.1})`;
      let x = 0;
      ctx.fillStyle = tint;
      while (x < 1440) {
        const w = 24 + Math.random() * 64;
        const h = 60 + Math.random() * (90 + layer * 25);
        ctx.fillRect(x, base - h, w, h);
        x += w;
      }
    }

    // City lights
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 1440;
      const y = 360 + Math.random() * 380;
      const r = Math.random() * 1.9 + 0.3;
      const warm = Math.random() < 0.84;
      ctx.fillStyle = warm
        ? `rgba(255, ${155 + Math.random() * 70}, ${50 + Math.random() * 70}, ${0.35 + Math.random() * 0.55})`
        : `rgba(170, 220, 255, ${0.3 + Math.random() * 0.5})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }, []);
  if (!canvas) return null;
  return (
    <mesh position={[0, -14, -42]} rotation={[-0.12, 0, 0]}>
      <planeGeometry args={[250, 135, 1, 1]} />
      <meshBasicMaterial toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} />
      </meshBasicMaterial>
    </mesh>
  );
}

function SkylineSilhouette() {
  const canvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 1800;
    c.height = 420;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1800, 420);
    ctx.fillStyle = "#030610";
    ctx.beginPath();
    let x = 0;
    while (x < 1800) {
      const w = 26 + Math.random() * 90;
      const h = 70 + Math.random() * 270;
      ctx.rect(x, 420 - h, w, h);
      x += w;
    }
    ctx.fill();
    // A few lit windows along the silhouette
    for (let i = 0; i < 180; i++) {
      const sx = Math.random() * 1800;
      const sy = 200 + Math.random() * 180;
      ctx.fillStyle = `rgba(255, 180, 100, ${0.5 + Math.random() * 0.45})`;
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }
    return c;
  }, []);
  if (!canvas) return null;
  return (
    <mesh position={[0, -3.1, -24]}>
      <planeGeometry args={[82, 20, 1, 1]} />
      <meshBasicMaterial transparent toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} />
      </meshBasicMaterial>
    </mesh>
  );
}

function FogFloor() {
  return (
    <>
      <mesh position={[0, -4.2, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[140, 140, 1, 1]} />
        <meshBasicMaterial color={"#6a93ac"} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.3, -8]} rotation={[-Math.PI / 2.1, 0, 0]}>
        <planeGeometry args={[18, 8, 1, 1]} />
        <meshBasicMaterial color={"#9fc6d8"} transparent opacity={0.07} depthWrite={false} />
      </mesh>
      {/* Volumetric haze band at mid-height */}
      <mesh position={[0, -1.5, -22]}>
        <planeGeometry args={[100, 4, 1, 1]} />
        <meshBasicMaterial color={"#a8c6d2"} transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </>
  );
}

function BridgeDeck({ quality }: { quality: Quality }) {
  const panes = useMemo(() => {
    const out: { key: string; x: number; z: number; cracked: boolean; row: number }[] = [];
    for (let r = 0; r < ROWS; r++) {
      const z = DECK_Z_START - r * ROW_DEPTH - ROW_DEPTH / 2;
      out.push({ key: `${r}-L`, x: -LANE_WIDTH / 2, z, cracked: false, row: r });
      out.push({ key: `${r}-R`, x: LANE_WIDTH / 2, z, cracked: r === 1, row: r });
    }
    return out;
  }, []);

  return (
    <group>
      {/* Steel center divider */}
      <mesh position={[0, PANE_HEIGHT / 2, DECK_Z_START - (ROWS * ROW_DEPTH) / 2]}>
        <boxGeometry args={[0.06, 0.1, ROWS * ROW_DEPTH]} />
        <meshStandardMaterial color={"#9bb0c2"} metalness={0.95} roughness={0.28} />
      </mesh>
      {/* Steel row dividers */}
      {Array.from({ length: ROWS + 1 }).map((_, i) => (
        <mesh key={`div-${i}`} position={[0, PANE_HEIGHT / 2, DECK_Z_START - i * ROW_DEPTH]}>
          <boxGeometry args={[LANE_WIDTH * 2 + 0.1, 0.06, 0.09]} />
          <meshStandardMaterial color={"#73879a"} metalness={0.9} roughness={0.38} />
        </mesh>
      ))}
      {panes.map((p) => (
        <GlassPane3D key={p.key} x={p.x} z={p.z} cracked={p.cracked} usePhysical={quality === "high" && p.row <= 2} />
      ))}
    </group>
  );
}

function GlassPane3D({
  x,
  z,
  cracked,
  usePhysical,
}: {
  x: number;
  z: number;
  cracked: boolean;
  usePhysical: boolean;
}) {
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[LANE_WIDTH - 0.08, ROW_DEPTH - 0.14]} />
        {usePhysical ? (
          <meshPhysicalMaterial
            color={cracked ? "#223344" : "#102030"}
            metalness={0.05}
            roughness={0.08}
            transmission={0.85}
            thickness={0.6}
            ior={1.45}
            clearcoat={1}
            clearcoatRoughness={0.1}
            attenuationDistance={2.4}
            attenuationColor={"#1e3a52"}
            envMapIntensity={1.2}
            transparent
            opacity={0.95}
            side={DoubleSide}
          />
        ) : (
          <meshStandardMaterial
            color={cracked ? "#223344" : "#13202c"}
            metalness={0.1}
            roughness={0.12}
            transparent
            opacity={0.5}
            envMapIntensity={1.2}
            side={DoubleSide}
          />
        )}
      </mesh>
      {/* Rim highlight */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[LANE_WIDTH - 0.08, ROW_DEPTH - 0.14]} />
        <meshBasicMaterial color={"#7fd3e8"} transparent opacity={0.08} depthWrite={false} />
      </mesh>
      {/* Specular streak */}
      <mesh position={[-0.3, 0.003, -0.5]} rotation={[-Math.PI / 2, 0, 0.55]}>
        <planeGeometry args={[0.95, 0.14]} />
        <meshBasicMaterial color={"#ffffff"} transparent opacity={0.11} depthWrite={false} toneMapped={false} />
      </mesh>
      {cracked ? <CrackedOverlay /> : null}
    </group>
  );
}

function CrackedOverlay() {
  const canvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(220,240,255,0.95)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const cx = 256,
      cy = 256;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + Math.random() * 0.22;
      const len = 110 + Math.random() * 150;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      if (Math.random() < 0.65) {
        const bx = cx + Math.cos(a) * len * 0.5;
        const by = cy + Math.sin(a) * len * 0.5;
        const ba = a + (Math.random() - 0.5) * 1.1;
        const bl = 32 + Math.random() * 80;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
      }
    }
    for (let r = 22; r < 230; r += 22) {
      let first = true;
      for (let a = 0; a <= Math.PI * 2 + 0.3; a += 0.24) {
        const jitter = 1 + (Math.random() - 0.5) * 0.18;
        const x = cx + Math.cos(a) * r * jitter;
        const y = cy + Math.sin(a) * r * jitter;
        if (first) {
          ctx.moveTo(x, y);
          first = false;
        } else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 48);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.fill();
    return c;
  }, []);
  if (!canvas) return null;
  return (
    <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[LANE_WIDTH - 0.08, ROW_DEPTH - 0.14]} />
      <meshBasicMaterial transparent opacity={0.95} depthWrite={false} toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} />
      </meshBasicMaterial>
    </mesh>
  );
}

function Rails() {
  const totalDepth = ROWS * ROW_DEPTH;
  const midZ = DECK_Z_START - totalDepth / 2;
  const sideX = LANE_WIDTH + 0.12;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * sideX, 0, midZ]}>
          <mesh position={[0, RAIL_HEIGHT, 0]}>
            <boxGeometry args={[0.07, 0.07, totalDepth]} />
            <meshStandardMaterial color={"#a0b6c8"} metalness={0.95} roughness={0.24} />
          </mesh>
          <mesh position={[0, RAIL_HEIGHT * 0.55, 0]}>
            <boxGeometry args={[0.05, 0.05, totalDepth]} />
            <meshStandardMaterial color={"#73879a"} metalness={0.9} roughness={0.35} />
          </mesh>
          {Array.from({ length: ROWS + 1 }).map((_, i) => (
            <mesh key={i} position={[0, RAIL_HEIGHT / 2, -totalDepth / 2 + i * ROW_DEPTH]}>
              <cylinderGeometry args={[0.03, 0.03, RAIL_HEIGHT, 10]} />
              <meshStandardMaterial color={"#8fa2b3"} metalness={0.92} roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function SupportCables() {
  const totalDepth = ROWS * ROW_DEPTH;
  const sideX = LANE_WIDTH + 0.12;
  return (
    <group>
      {[-1, 1].map((s) =>
        Array.from({ length: 6 }).map((_, i) => {
          const z = DECK_Z_START - (i + 0.5) * (totalDepth / 6);
          const topY = 2.4 + Math.abs(i - 2.5) * 0.12;
          return (
            <group key={`c-${s}-${i}`} position={[s * sideX, 0, z]}>
              <mesh position={[0, topY / 2 + 0.5, 0]}>
                <cylinderGeometry args={[0.008, 0.008, topY, 6]} />
                <meshStandardMaterial color={"#c6d4e0"} metalness={0.9} roughness={0.3} />
              </mesh>
            </group>
          );
        }),
      )}
    </group>
  );
}

function FinishGate() {
  const gateY = 2.8;
  return (
    <group position={[0, 0, FINISH_Z]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.95, gateY / 2, 0]}>
          <boxGeometry args={[0.16, gateY, 0.16]} />
          <meshStandardMaterial color={"#7a8898"} metalness={0.9} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, gateY - 0.16, 0]}>
        <boxGeometry args={[4.2, 0.3, 0.22]} />
        <meshStandardMaterial color={"#8a9bad"} metalness={0.9} roughness={0.32} />
      </mesh>
      {/* FINISH neon plate */}
      <mesh position={[0, gateY - 0.48, 0.12]}>
        <planeGeometry args={[2.7, 0.52]} />
        <meshBasicMaterial color={"#7dffb0"} toneMapped={false} />
      </mesh>
      {/* Neon tube underline */}
      <mesh position={[0, gateY - 0.82, 0.12]}>
        <planeGeometry args={[3.2, 0.04]} />
        <meshBasicMaterial color={"#9effc8"} toneMapped={false} />
      </mesh>
      {/* Gate halo */}
      <mesh position={[0, 1.3, -0.1]}>
        <planeGeometry args={[4.6, 2.7]} />
        <meshBasicMaterial color={"#2effb8"} transparent opacity={0.24} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.4, -0.7]}>
        <planeGeometry args={[10, 5.5]} />
        <meshBasicMaterial color={"#2effb8"} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Silhouettes() {
  // Three teammates at the finish, each with a soft green rim light.
  const positions: [number, number, number][] = [
    [-0.85, 0.9, FINISH_Z + 0.18],
    [0, 0.95, FINISH_Z + 0.22],
    [0.85, 0.9, FINISH_Z + 0.18],
  ];
  return (
    <group>
      {positions.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <planeGeometry args={[0.68, 1.75]} />
            <meshBasicMaterial color={"#000000"} transparent opacity={0.95} />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <planeGeometry args={[0.4, 0.44]} />
            <meshBasicMaterial color={"#000000"} transparent opacity={0.97} />
          </mesh>
          {/* Rim highlight in front to separate from the green gate */}
          <mesh position={[0, 0.2, 0.01]}>
            <planeGeometry args={[0.03, 1.7]} />
            <meshBasicMaterial color={"#1affa0"} transparent opacity={0.6} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function FloatingShards({ quality }: { quality: Quality }) {
  const count = quality === "low" ? 5 : quality === "medium" ? 11 : 18;
  const groupRef = useRef<Group>(null);
  const shards = useMemo(() => {
    const items: { pos: [number, number, number]; rot: [number, number, number]; size: number }[] = [];
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.6 ? 1 : -1;
      items.push({
        pos: [side * (1.5 + Math.random() * 1.6), 0.4 + Math.random() * 1.6, DECK_Z_START - 2 - Math.random() * 7],
        rot: [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI],
        size: 0.1 + Math.random() * 0.26,
      });
    }
    return items;
  }, [count]);
  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    g.children.forEach((c, i) => {
      c.position.y = shards[i].pos[1] + Math.sin(t * 0.6 + i) * 0.09;
      c.rotation.z = shards[i].rot[2] + t * 0.14 * (i % 2 ? 1 : -1);
    });
  });
  return (
    <group ref={groupRef}>
      {shards.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={s.rot}>
          <planeGeometry args={[s.size, s.size * 1.6, 1, 1]} />
          <meshStandardMaterial
            color={"#d6ecf5"}
            metalness={0.5}
            roughness={0.08}
            transparent
            opacity={0.8}
            side={DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

function CyanSweep() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const total = ROWS * ROW_DEPTH + 2;
    const z = DECK_Z_START - ((t * 0.45) % total);
    g.position.z = z;
  });
  return (
    <group ref={ref}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[LANE_WIDTH * 2 + 0.2, 1.4]} />
        <meshBasicMaterial color={"#7fd3e8"} transparent opacity={0.08} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
