import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Chess } from "chess.js";
import { OPERA_GAME_SANS } from "./script";

// The hero: a chess board that replays the Opera Game on a loop. Pieces are
// turned-wood silhouettes (lathe geometry), so the whole scene is a few hundred
// triangles and no assets. This file is a separate chunk; Landing lazy-loads it.

export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
type Side = "w" | "b";

interface Piece {
  id: number;
  type: PieceType;
  color: Side;
  start: string;
}

interface Step {
  piece: number;
  from: string;
  to: string;
  captured?: number;
  rook?: { piece: number; from: string; to: string };
}

const MOVE_SECONDS = 0.65;
const PAUSE_SECONDS = 1.15;
const END_SECONDS = 3.5;

export function squareToXZ(square: string): [number, number] {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  return [file - 3.5, 3.5 - rank]; // white sits at +z, nearest the camera
}

/** Play the scripted game once with chess.js to learn what moves where. */
function buildTimeline(): { pieces: Piece[]; steps: Step[] } {
  const chess = new Chess();
  const pieces: Piece[] = [];
  const at = new Map<string, number>();
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const id = pieces.length;
      pieces.push({ id, type: cell.type, color: cell.color, start: cell.square });
      at.set(cell.square, id);
    }
  }
  const steps: Step[] = [];
  for (const san of OPERA_GAME_SANS) {
    const m = chess.move(san);
    const step: Step = { piece: at.get(m.from)!, from: m.from, to: m.to };
    if (m.captured) {
      const capturedSquare = m.flags.includes("e") ? m.to[0] + m.from[1] : m.to;
      step.captured = at.get(capturedSquare);
      at.delete(capturedSquare);
    }
    at.delete(m.from);
    at.set(m.to, step.piece);
    const castle = m.flags.includes("k") ? "k" : m.flags.includes("q") ? "q" : null;
    if (castle) {
      const rank = m.from[1];
      const from = (castle === "k" ? "h" : "a") + rank;
      const to = (castle === "k" ? "f" : "d") + rank;
      const rook = at.get(from)!;
      at.delete(from);
      at.set(to, rook);
      step.rook = { piece: rook, from, to };
    }
    steps.push(step);
  }
  return { pieces, steps };
}

// --- Geometry: lathe profiles as [radius, height] from the base up ---

type Pt = [number, number];

function base(r: number): Pt[] {
  return [
    [0, 0],
    [r, 0],
    [r, 0.08],
    [r * 0.85, 0.14],
  ];
}

function dome(cy: number, r: number, n = 6): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * (Math.PI / 2);
    return [r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

const PROFILES: Record<PieceType, Pt[]> = {
  p: [...base(0.32), [0.17, 0.2], [0.15, 0.4], [0.23, 0.46], [0.13, 0.52], ...dome(0.56, 0.18)],
  r: [...base(0.34), [0.23, 0.2], [0.21, 0.68], [0.29, 0.72], [0.29, 0.9], [0.21, 0.9], [0.21, 0.82], [0, 0.82]],
  n: [...base(0.34), [0.22, 0.2], [0.19, 0.5], [0.24, 0.55], [0, 0.55]],
  b: [...base(0.34), [0.2, 0.2], [0.15, 0.6], [0.26, 0.68], [0.15, 0.74], [0.2, 0.8], [0.13, 0.98], [0.06, 1.1], ...dome(1.12, 0.07)],
  q: [...base(0.38), [0.22, 0.2], [0.15, 0.7], [0.3, 0.8], [0.17, 0.88], [0.23, 1.14], [0.3, 1.22], [0.19, 1.24], ...dome(1.26, 0.12)],
  k: [...base(0.38), [0.22, 0.2], [0.16, 0.75], [0.3, 0.85], [0.19, 0.92], [0.24, 1.2], [0.3, 1.26], [0.15, 1.3], [0, 1.3]],
};

function latheOf(profile: Pt[]): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    28
  );
  geo.computeVertexNormals();
  return geo;
}

export function useGeometries() {
  return useMemo(() => {
    const geos = {} as Record<PieceType, THREE.LatheGeometry>;
    for (const t of Object.keys(PROFILES) as PieceType[]) geos[t] = latheOf(PROFILES[t]);
    return geos;
  }, []);
}

export function useMaterials() {
  return useMemo(
    () => ({
      w: new THREE.MeshStandardMaterial({ color: "#efe6d3", roughness: 0.45, metalness: 0.05 }),
      b: new THREE.MeshStandardMaterial({ color: "#262a33", roughness: 0.35, metalness: 0.15 }),
      light: new THREE.MeshStandardMaterial({ color: "#d9c9a8", roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: "#6b4a33", roughness: 0.8 }),
      rim: new THREE.MeshStandardMaterial({ color: "#3a2a1f", roughness: 0.9 }),
    }),
    []
  );
}

/** Horse head in profile: neck, muzzle, brow and ear, extruded with rounded edges. */
function horseHeadGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(0.17, 0);
  s.quadraticCurveTo(0.19, 0.22, 0.04, 0.36); // throat
  s.quadraticCurveTo(0.16, 0.34, 0.3, 0.3); // jaw
  s.lineTo(0.35, 0.42); // muzzle
  s.quadraticCurveTo(0.2, 0.52, 0.09, 0.66); // face
  s.lineTo(0.07, 0.82); // ear
  s.lineTo(-0.02, 0.68);
  s.quadraticCurveTo(-0.3, 0.56, -0.2, 0); // mane
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -0.08);
  return geo;
}
const horseHead = horseHeadGeometry();

// --- Scene pieces ---

type Registry = Map<number, THREE.Group>;

export function PieceMesh({
  piece,
  registry,
  geos,
  mats,
}: {
  piece: Piece;
  registry?: Registry;
  geos: Record<PieceType, THREE.BufferGeometry>;
  mats: ReturnType<typeof useMaterials>;
}) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    if (ref.current) registry?.set(piece.id, ref.current);
    return () => {
      registry?.delete(piece.id);
    };
  }, [piece.id, registry]);

  const [x, z] = squareToXZ(piece.start);
  const mat = mats[piece.color];
  return (
    <group ref={ref} position={[x, 0, z]} rotation-y={piece.color === "b" ? Math.PI : 0}>
      <mesh geometry={geos[piece.type]} material={mat} castShadow receiveShadow />
      {piece.type === "n" && (
        /* Drawn facing +x; only slightly turned to the opponent, so the profile reads from behind. */
        <mesh geometry={horseHead} material={mat} castShadow position={[0, 0.5, 0]} rotation-y={0.55} />
      )}
      {piece.type === "k" && (
        <group position={[0, 1.44, 0]}>
          <mesh material={mat} castShadow>
            <boxGeometry args={[0.07, 0.28, 0.07]} />
          </mesh>
          <mesh material={mat} castShadow position={[0, 0.03, 0]}>
            <boxGeometry args={[0.2, 0.07, 0.07]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export function Board({ mats }: { mats: ReturnType<typeof useMaterials> }) {
  const squares = useMemo(() => {
    const out: { x: number; z: number; light: boolean }[] = [];
    for (let f = 0; f < 8; f++)
      for (let r = 0; r < 8; r++) out.push({ x: f - 3.5, z: 3.5 - r, light: (f + r) % 2 === 1 });
    return out;
  }, []);
  return (
    <group>
      {squares.map((s) => (
        <mesh key={`${s.x},${s.z}`} position={[s.x, -0.05, s.z]} material={s.light ? mats.light : mats.dark} receiveShadow>
          <boxGeometry args={[1, 0.1, 1]} />
        </mesh>
      ))}
      <mesh position={[0, -0.12, 0]} material={mats.rim} receiveShadow>
        <boxGeometry args={[8.6, 0.16, 8.6]} />
      </mesh>
    </group>
  );
}

/** Drives every piece from refs inside the frame loop; no React state per frame. */
function Animator({
  steps,
  pieces,
  registry,
  highlights,
  onMove,
}: {
  steps: Step[];
  pieces: Piece[];
  registry: Registry;
  highlights: React.RefObject<THREE.Mesh | null>[];
  onMove: (index: number) => void;
}) {
  const state = useRef({ index: 0, phase: "pause" as "move" | "pause" | "end", t: PAUSE_SECONDS - 0.4 });
  const from = useMemo(() => new THREE.Vector3(), []);
  const to = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => onMove(-1), [onMove]);

  function place(group: THREE.Group, square: string, y = 0) {
    const [x, z] = squareToXZ(square);
    group.position.set(x, y, z);
  }

  function glide(id: number, a: string, b: string, p: number) {
    const g = registry.get(id);
    if (!g) return;
    const [ax, az] = squareToXZ(a);
    const [bx, bz] = squareToXZ(b);
    from.set(ax, 0, az);
    to.set(bx, 0, bz);
    g.position.lerpVectors(from, to, p);
    g.position.y = Math.sin(p * Math.PI) * 0.45;
  }

  function showHighlight(i: number, square: string | null, opacity: number) {
    const h = highlights[i].current;
    if (!h) return;
    h.visible = square !== null;
    if (square) {
      const [x, z] = squareToXZ(square);
      h.position.set(x, 0.006, z);
      (h.material as THREE.MeshBasicMaterial).opacity = opacity;
    }
  }

  function reset() {
    for (const p of pieces) {
      const g = registry.get(p.id);
      if (!g) continue;
      place(g, p.start);
      g.scale.setScalar(1);
      g.visible = true;
    }
    showHighlight(0, null, 0);
    showHighlight(1, null, 0);
  }

  useFrame((_, delta) => {
    const s = state.current;
    s.t += Math.min(delta, 0.1);

    if (s.phase === "pause") {
      if (s.t >= PAUSE_SECONDS) {
        if (s.index >= steps.length) {
          s.phase = "end";
        } else {
          s.phase = "move";
          onMove(s.index);
        }
        s.t = 0;
      }
      return;
    }

    if (s.phase === "end") {
      if (s.t >= END_SECONDS) {
        reset();
        s.index = 0;
        s.phase = "pause";
        s.t = 0;
        onMove(-1);
      }
      return;
    }

    const step = steps[s.index];
    const raw = Math.min(s.t / MOVE_SECONDS, 1);
    const p = raw * raw * (3 - 2 * raw); // smoothstep
    glide(step.piece, step.from, step.to, p);
    if (step.rook) glide(step.rook.piece, step.rook.from, step.rook.to, p);
    if (step.captured !== undefined) {
      const g = registry.get(step.captured);
      if (g) {
        const shrink = Math.max(0, (raw - 0.45) / 0.55);
        g.scale.setScalar(1 - shrink);
        g.visible = shrink < 1;
      }
    }
    showHighlight(0, step.from, 0.18 * (1 - p));
    showHighlight(1, step.to, 0.18 + 0.22 * p);

    if (raw >= 1) {
      const g = registry.get(step.piece);
      if (g) place(g, step.to);
      if (step.rook) {
        const r = registry.get(step.rook.piece);
        if (r) place(r, step.rook.to);
      }
      s.index += 1;
      s.phase = "pause";
      s.t = 0;
    }
  });

  return null;
}

function Highlight({ innerRef }: { innerRef: React.RefObject<THREE.Mesh | null> }) {
  return (
    <mesh ref={innerRef} rotation-x={-Math.PI / 2} visible={false}>
      <planeGeometry args={[0.96, 0.96]} />
      <meshBasicMaterial color="#4f8cff" transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

function Scene({ onMove }: { onMove: (index: number) => void }) {
  const { pieces, steps } = useMemo(buildTimeline, []);
  const geos = useGeometries();
  const mats = useMaterials();
  const registry = useMemo<Registry>(() => new Map(), []);
  const hFrom = useRef<THREE.Mesh>(null);
  const hTo = useRef<THREE.Mesh>(null);

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight
        position={[4, 9, 4]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={25}
        shadow-bias={-0.0006}
      />
      <pointLight position={[-6, 4, -4]} intensity={18} color="#4f8cff" />
      <Board mats={mats} />
      <Highlight innerRef={hFrom} />
      <Highlight innerRef={hTo} />
      {pieces.map((p) => (
        <PieceMesh key={p.id} piece={p} registry={registry} geos={geos} mats={mats} />
      ))}
      <Animator steps={steps} pieces={pieces} registry={registry} highlights={[hFrom, hTo]} onMove={onMove} />
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        enableDamping
        autoRotate
        autoRotateSpeed={0.35}
        minPolarAngle={0.75}
        maxPolarAngle={1.2}
        target={[0, 0.2, 0]}
      />
    </>
  );
}

export interface HeroSceneProps {
  /** Called with the half-move index as each move starts, and -1 on reset. */
  onMove: (index: number) => void;
  /** When false the frame loop stops (for example when scrolled out of view). */
  active: boolean;
}

export default function HeroScene({ onMove, active }: HeroSceneProps) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 9.5, 12.5], fov: 36 }}
      style={{ touchAction: "pan-y" }}
      aria-label="Animated chess board replaying the Opera Game"
    >
      <Scene onMove={onMove} />
    </Canvas>
  );
}
