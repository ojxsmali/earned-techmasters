"use client";

import { Canvas, useFrame, useThree, ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Scored } from "@/lib/engine";

// 600 strategies as 600 metal coins. Today's leaderboard top 12 line up in front.
// Reveal: lucky coins turn red and drop out of the sky; skilled ones turn gold.

export type FieldProps = {
  scored: Scored[];
  top: number[]; // ids of the current top 12, in rank order
  truth: boolean;
  selected: number | null;
  compact: boolean; // phone layout
  onHover: (id: number | null, x: number, y: number) => void;
  onSelect: (id: number) => void;
};

type Drag = { down: boolean; lastX: number; lastY: number; moved: number; rotX: number; rotY: number; vx: number; vy: number };

const STEEL = new THREE.Color("#a7afbb");
const GOLD = new THREE.Color("#f5b301");
const RED = new THREE.Color("#ef3b2d");
const LEADER = new THREE.Color("#e2c069");

export default function CoinField(props: FieldProps) {
  const drag = useRef<Drag>({ down: false, lastX: 0, lastY: 0, moved: 0, rotX: 0.25, rotY: 0, vx: 0, vy: 0 });
  return (
    <div
      className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      onPointerDown={(e) => { const d = drag.current; d.down = true; d.lastX = e.clientX; d.lastY = e.clientY; d.moved = 0; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d.down) return;
        const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
        d.lastX = e.clientX; d.lastY = e.clientY;
        d.moved += Math.abs(dx) + Math.abs(dy);
        d.rotY += dx * 0.006; d.rotX = Math.max(-0.9, Math.min(0.9, d.rotX + dy * 0.004));
        d.vx = dx * 0.006; d.vy = dy * 0.004;
      }}
      onPointerUp={() => { drag.current.down = false; }}
      onPointerLeave={() => { drag.current.down = false; props.onHover(null, 0, 0); }}
    >
      <Canvas camera={{ position: [0, 0, props.compact ? 19 : 15], fov: 38 }} dpr={[1, 1.6]} gl={{ antialias: true, alpha: true }}>
        <Env />
        <hemisphereLight args={["#ffffff", "#c9d2de", 0.9]} />
        <directionalLight position={[5, 8, 6]} intensity={2.2} />
        <directionalLight position={[-6, -3, 4]} intensity={0.6} color="#ffe8b0" />
        <Coins {...props} drag={drag} />
      </Canvas>
    </div>
  );
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = tex;
    return () => { tex.dispose(); pmrem.dispose(); scene.environment = null; };
  }, [gl, scene]);
  return null;
}

function Coins({ scored, top, truth, selected, compact, onHover, onSelect, drag }: FieldProps & { drag: React.RefObject<Drag> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const n = scored.length;

  // fixed per-coin layout: a loose sphere (fibonacci), plus spin speed and phase
  const base = useMemo(() => {
    const out = new Float32Array(n * 3), spin = new Float32Array(n), phase = new Float32Array(n);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), t = i * golden;
      const R = 3.5 * (0.8 + 0.4 * (((i * 7919) % 97) / 97));
      out.set([Math.cos(t) * r * R, y * R * 0.82, Math.sin(t) * r * R], i * 3);
      spin[i] = 0.4 + (((i * 31) % 17) / 17) * 1.6;
      phase[i] = (i * 1.7) % (Math.PI * 2);
    }
    return { out, spin, phase };
  }, [n]);

  const state = useMemo(() => ({ pos: new Float32Array(n * 3), vel: new Float32Array(n), scale: new Float32Array(n).fill(1), init: false }), [n]);
  const rank = useMemo(() => new Map(top.map((id, k) => [id, k])), [top]);

  // colours change only when the story changes
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < n; i++) {
      const c = truth ? (scored[i].skilled ? GOLD : RED) : rank.has(i) ? LEADER : STEEL;
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [truth, rank, scored, n]);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); // matrices move every frame
    m.frustumCulled = false;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);

  useFrame((s, rawDt) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.05);
    const t = s.clock.elapsedTime;
    const d = drag.current;
    if (!d.down) {
      d.rotY += d.vx + 0.12 * dt; // inertia + slow idle spin
      d.rotX = Math.max(-0.9, Math.min(0.9, d.rotX + d.vy));
      d.vx *= 0.94; d.vy *= 0.9;
    }
    euler.set(d.rotX, d.rotY, 0);
    quat.setFromEuler(euler);

    const center = compact ? [0, 1.5, 0] : [3.4, 0.9, 0];
    const ease = 1 - Math.exp(-5 * dt);

    for (let i = 0; i < n; i++) {
      const k = rank.get(i);
      let tx: number, ty: number, tz: number, ts: number;
      if (k !== undefined) {
        // two rows of six, in rank order, under the cloud
        if (compact) { tx = ((k % 6) - 2.5) * 0.92; ty = -3.1 - Math.floor(k / 6) * 0.95; tz = 4; ts = 1.7; }
        else { tx = 3.4 + ((k % 6) - 2.5) * 1.0; ty = -2.35 - Math.floor(k / 6) * 1.0; tz = 3.2; ts = 1.9; }
      } else {
        v.set(base.out[i * 3], base.out[i * 3 + 1], base.out[i * 3 + 2]).applyQuaternion(quat);
        tx = v.x + center[0]; ty = v.y + center[1]; tz = v.z + center[2]; ts = 1;
      }
      if (i === selected) ts *= 1.6;

      const p = state.pos;
      if (!state.init) { p[i * 3] = tx; p[i * 3 + 1] = ty; p[i * 3 + 2] = tz; }
      const falling = truth && !scored[i].skilled;
      p[i * 3] += (tx - p[i * 3]) * ease;
      p[i * 3 + 2] += (tz - p[i * 3 + 2]) * ease;
      if (falling) {
        // staggered drop so the sky empties in a wave, not all at once
        if (state.vel[i] === 0) state.vel[i] = -0.01 - ((i * 13) % 50) / 50;
        state.vel[i] -= 16 * dt;
        p[i * 3 + 1] = Math.max(-16, p[i * 3 + 1] + state.vel[i] * dt);
      } else {
        state.vel[i] = 0;
        p[i * 3 + 1] += (ty - p[i * 3 + 1]) * ease;
      }
      state.scale[i] += (ts - state.scale[i]) * ease;

      // leaders face you with a gentle wobble; the crowd spins freely
      const spinA = k !== undefined ? Math.sin(t * 1.3 + base.phase[i]) * 0.55 : base.phase[i] + t * base.spin[i];
      dummy.position.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      dummy.rotation.set(Math.PI / 2 + (falling ? t * 3 : 0), 0, spinA);
      dummy.scale.setScalar(state.scale[i]);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    state.init = true;
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, n]}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined) onHover(e.instanceId, e.nativeEvent.clientX, e.nativeEvent.clientY); }}
      onPointerOut={() => onHover(null, 0, 0)}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined && drag.current.moved < 8) onSelect(e.instanceId); }}
    >
      <cylinderGeometry args={[0.23, 0.23, 0.05, 40]} />
      <meshStandardMaterial metalness={0.85} roughness={0.28} color="#ffffff" />
    </instancedMesh>
  );
}
