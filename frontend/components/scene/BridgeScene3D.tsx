"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette, ChromaticAberration } from "@react-three/postprocessing";
import { BlendFunction } from "postprocessing";
import { useMemo, useRef } from "react";
import { Color, DoubleSide, Fog, Group, PlaneGeometry, Vector2 } from "three";

/**
 * Step 1 visual spike. Procedural geometry + canvas-painted "city" so there
 * is no external image dependency. Composition matches design/shatter.jpeg:
 * first-person POV of a two-lane glass bridge over a glowing night city,
 * steel rails, green FINISH gate with 3 silhouettes, one cracked pane, and
 * loose shards drifting in the air.
 */

const ROWS = 6;
const ROW_DEPTH = 2.6;
const LANE_WIDTH = 1.9;
const PANE_HEIGHT = 0.06;
const RAIL_HEIGHT = 1.05;
const DECK_Z_START = -1.2;
const FINISH_Z = DECK_Z_START - ROWS * ROW_DEPTH - 1.2;

export function BridgeScene3D({
  quality = "high",
}: {
  quality?: "high" | "medium" | "low";
}) {
  const dpr = quality === "high" ? [1, 2] : quality === "medium" ? [1, 1.5] : [1, 1];
  const bloomRadius = quality === "high" ? 0.85 : 0.6;
  const samples = quality === "high" ? 8 : 4;

  return (
    <Canvas
      dpr={dpr as [number, number]}
      gl={{ antialias: quality !== "low", alpha: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 1.55, DECK_Z_START + 1.6], fov: 62, near: 0.1, far: 240 }}
      onCreated={({ scene }) => {
        scene.background = new Color("#040812");
        scene.fog = new Fog("#0b1a28", 7, 55);
      }}
    >
      <CameraRig />

      <ambientLight intensity={0.22} color={"#8ea9c7"} />
      <hemisphereLight args={["#9fd2ff", "#120a1a", 0.35]} />
      {/* Warm city uplight */}
      <pointLight position={[0, -18, -22]} intensity={85} color={"#ff9a3c"} distance={90} decay={2} />
      {/* Green finish glow */}
      <pointLight position={[0, 2.2, FINISH_Z]} intensity={34} color={"#55ff9c"} distance={26} />
      {/* Cool rim behind camera */}
      <directionalLight position={[3, 5, 6]} intensity={0.45} color={"#cfe8ff"} />

      <Environment preset="night" background={false} />

      <CityBackdrop />
      <SkylineSilhouette />
      <FogFloor />
      <BridgeDeck />
      <Rails />
      <SupportCables />
      <FinishGate />
      <Silhouettes />
      <FloatingShards quality={quality} />
      <CyanSweep />

      <EffectComposer multisampling={samples} enableNormalPass={false}>
        <Bloom intensity={1.3} mipmapBlur luminanceThreshold={0.4} luminanceSmoothing={0.2} radius={bloomRadius} />
        <ChromaticAberration offset={new Vector2(0.0008, 0.0012)} radialModulation={false} modulationOffset={0} />
        <Vignette eskil={false} offset={0.22} darkness={0.95} blendFunction={BlendFunction.NORMAL} />
      </EffectComposer>
    </Canvas>
  );
}

// Breathing camera + occasional slow head-turn so the frame feels alive.
function CameraRig() {
  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime();
    camera.position.y = 1.55 + Math.sin(t * 0.55) * 0.015;
    camera.rotation.x = -0.15 + Math.sin(t * 0.4) * 0.006;
    camera.rotation.y = Math.sin(t * 0.18) * 0.012;
  });
  return null;
}

function CityBackdrop() {
  const canvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 720;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    // Base sky → warm horizon → deep ground
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, "#050b16");
    g.addColorStop(0.45, "#111a28");
    g.addColorStop(0.62, "#2a1e14");
    g.addColorStop(0.78, "#120a10");
    g.addColorStop(1, "#04070c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    // Soft horizon glow
    const glow = ctx.createRadialGradient(640, 420, 20, 640, 420, 420);
    glow.addColorStop(0, "rgba(255, 180, 110, 0.35)");
    glow.addColorStop(1, "rgba(255, 180, 110, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1280, 720);
    // City lights
    for (let i = 0; i < 2200; i++) {
      const x = Math.random() * 1280;
      const y = 340 + Math.random() * 320;
      const r = Math.random() * 1.8 + 0.3;
      const warm = Math.random() < 0.82;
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
      <planeGeometry args={[240, 130, 1, 1]} />
      <meshBasicMaterial toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} />
      </meshBasicMaterial>
    </mesh>
  );
}

// A ragged skyline silhouette sits in front of the painted city, giving depth.
function SkylineSilhouette() {
  const canvas = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 400;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1600, 400);
    ctx.fillStyle = "#040812";
    ctx.beginPath();
    ctx.moveTo(0, 400);
    let x = 0;
    while (x < 1600) {
      const w = 40 + Math.random() * 90;
      const h = 90 + Math.random() * 230;
      ctx.rect(x, 400 - h, w, h);
      x += w;
    }
    ctx.fill();
    return c;
  }, []);
  if (!canvas) return null;
  return (
    <mesh position={[0, -3, -24]}>
      <planeGeometry args={[80, 20, 1, 1]} />
      <meshBasicMaterial transparent toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} />
      </meshBasicMaterial>
    </mesh>
  );
}

function FogFloor() {
  return (
    <>
      {/* High fog slab under bridge */}
      <mesh position={[0, -4.2, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[140, 140, 1, 1]} />
        <meshBasicMaterial color={"#6a93ac"} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      {/* Thin veil near the camera */}
      <mesh position={[0, 0.35, -8]} rotation={[-Math.PI / 2.1, 0, 0]}>
        <planeGeometry args={[18, 8, 1, 1]} />
        <meshBasicMaterial color={"#9fc6d8"} transparent opacity={0.06} depthWrite={false} />
      </mesh>
    </>
  );
}

function BridgeDeck() {
  const panes = useMemo(() => {
    const out: { key: string; x: number; z: number; cracked: boolean }[] = [];
    for (let r = 0; r < ROWS; r++) {
      const z = DECK_Z_START - r * ROW_DEPTH - ROW_DEPTH / 2;
      out.push({ key: `${r}-L`, x: -LANE_WIDTH / 2, z, cracked: false });
      out.push({ key: `${r}-R`, x: LANE_WIDTH / 2, z, cracked: r === 1 });
    }
    return out;
  }, []);

  return (
    <group>
      {/* Steel center divider */}
      <mesh position={[0, PANE_HEIGHT / 2, DECK_Z_START - (ROWS * ROW_DEPTH) / 2]}>
        <boxGeometry args={[0.06, 0.1, ROWS * ROW_DEPTH]} />
        <meshStandardMaterial color={"#8ea0b0"} metalness={0.95} roughness={0.3} />
      </mesh>
      {/* Steel row dividers */}
      {Array.from({ length: ROWS + 1 }).map((_, i) => (
        <mesh key={`div-${i}`} position={[0, PANE_HEIGHT / 2, DECK_Z_START - i * ROW_DEPTH]}>
          <boxGeometry args={[LANE_WIDTH * 2 + 0.1, 0.06, 0.09]} />
          <meshStandardMaterial color={"#6c7d8c"} metalness={0.9} roughness={0.38} />
        </mesh>
      ))}
      {panes.map((p) => (
        <GlassPane3D key={p.key} x={p.x} z={p.z} cracked={p.cracked} />
      ))}
    </group>
  );
}

function GlassPane3D({ x, z, cracked }: { x: number; z: number; cracked: boolean }) {
  return (
    <group position={[x, 0, z]}>
      {/* Base glass slab */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[LANE_WIDTH - 0.08, ROW_DEPTH - 0.14]} />
        <meshStandardMaterial
          color={cracked ? "#223344" : "#13202c"}
          metalness={0.1}
          roughness={0.12}
          transparent
          opacity={0.46}
          envMapIntensity={1.2}
          side={DoubleSide}
        />
      </mesh>
      {/* Rim highlight (fresnel-ish, cheaper than a shader) */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[LANE_WIDTH - 0.08, ROW_DEPTH - 0.14]} />
        <meshBasicMaterial color={"#7fd3e8"} transparent opacity={0.07} depthWrite={false} />
      </mesh>
      {/* Reflective shine streak on the top-left corner */}
      <mesh position={[-0.3, 0.003, -0.5]} rotation={[-Math.PI / 2, 0, 0.6]}>
        <planeGeometry args={[0.85, 0.12]} />
        <meshBasicMaterial color={"#ffffff"} transparent opacity={0.09} depthWrite={false} toneMapped={false} />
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
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
      const len = 110 + Math.random() * 140;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      // Secondary branches
      if (Math.random() < 0.6) {
        const bx = cx + Math.cos(a) * len * 0.5;
        const by = cy + Math.sin(a) * len * 0.5;
        const ba = a + (Math.random() - 0.5) * 1.1;
        const bl = 30 + Math.random() * 70;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
      }
    }
    for (let r = 22; r < 220; r += 22) {
      let first = true;
      for (let a = 0; a <= Math.PI * 2 + 0.3; a += 0.25) {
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
    // Impact hole
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 44);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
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
            <meshStandardMaterial color={"#9bb0c2"} metalness={0.95} roughness={0.26} />
          </mesh>
          <mesh position={[0, RAIL_HEIGHT * 0.55, 0]}>
            <boxGeometry args={[0.05, 0.05, totalDepth]} />
            <meshStandardMaterial color={"#6b8294"} metalness={0.9} roughness={0.35} />
          </mesh>
          {Array.from({ length: ROWS + 1 }).map((_, i) => (
            <mesh key={i} position={[0, RAIL_HEIGHT / 2, -totalDepth / 2 + i * ROW_DEPTH]}>
              <cylinderGeometry args={[0.03, 0.03, RAIL_HEIGHT, 8]} />
              <meshStandardMaterial color={"#8a9dad"} metalness={0.92} roughness={0.3} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

// Thin suspension cables from the finish arch down to the rails. Pure chrome.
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
      {/* Uprights */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.95, gateY / 2, 0]}>
          <boxGeometry args={[0.16, gateY, 0.16]} />
          <meshStandardMaterial color={"#7a8898"} metalness={0.9} roughness={0.32} />
        </mesh>
      ))}
      {/* Top beam */}
      <mesh position={[0, gateY - 0.16, 0]}>
        <boxGeometry args={[4.2, 0.3, 0.22]} />
        <meshStandardMaterial color={"#8a9bad"} metalness={0.9} roughness={0.32} />
      </mesh>
      {/* FINISH neon */}
      <mesh position={[0, gateY - 0.48, 0.12]}>
        <planeGeometry args={[2.7, 0.52]} />
        <meshBasicMaterial color={"#7dffb0"} toneMapped={false} />
      </mesh>
      {/* Gate volumetric glow */}
      <mesh position={[0, 1.3, -0.1]}>
        <planeGeometry args={[4.4, 2.6]} />
        <meshBasicMaterial color={"#2effb8"} transparent opacity={0.22} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Secondary wide halo */}
      <mesh position={[0, 1.4, -0.7]}>
        <planeGeometry args={[9, 5]} />
        <meshBasicMaterial color={"#2effb8"} transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Silhouettes() {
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
            <meshBasicMaterial color={"#000000"} transparent opacity={0.93} />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <planeGeometry args={[0.4, 0.44]} />
            <meshBasicMaterial color={"#000000"} transparent opacity={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function FloatingShards({ quality }: { quality: "high" | "medium" | "low" }) {
  const count = quality === "low" ? 6 : quality === "medium" ? 12 : 18;
  const groupRef = useRef<Group>(null);
  const shards = useMemo(() => {
    const items: { pos: [number, number, number]; rot: [number, number, number]; size: number }[] = [];
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.6 ? 1 : -1;
      items.push({
        pos: [side * (1.5 + Math.random() * 1.6), 0.4 + Math.random() * 1.6, DECK_Z_START - 2 - Math.random() * 7],
        rot: [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI],
        size: 0.12 + Math.random() * 0.26,
      });
    }
    return items;
  }, [count]);
  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    g.children.forEach((c, i) => {
      c.position.y = shards[i].pos[1] + Math.sin(t * 0.6 + i) * 0.08;
      c.rotation.z = shards[i].rot[2] + t * 0.12 * (i % 2 ? 1 : -1);
    });
  });
  return (
    <group ref={groupRef}>
      {shards.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={s.rot}>
          <planeGeometry args={[s.size, s.size * 1.6, 1, 1]} />
          <meshStandardMaterial
            color={"#cfe9f5"}
            metalness={0.4}
            roughness={0.1}
            transparent
            opacity={0.75}
            side={DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

// A slow cyan light sweep down the deck so the whole frame has a heartbeat.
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
