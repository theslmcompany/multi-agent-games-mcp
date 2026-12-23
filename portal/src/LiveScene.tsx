import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Board, PieceMesh, squareToXZ, useGeometries, useMaterials, type PieceType } from "./landing/HeroScene";
import type { MatchView } from "./api";

// The live match board: the landing page's wooden set, driven by the match's FEN.

interface Placed {
  square: string;
  type: PieceType;
  color: "w" | "b";
}

function piecesOf(fen: string): Placed[] {
  return fen
    .split(" ")[0]
    .split("/")
    .flatMap((row, r) => {
      let file = 0;
      return [...row].flatMap((ch) => {
        if (/\d/.test(ch)) {
          file += Number(ch);
          return [];
        }
        const square = `${"abcdefgh"[file++]}${8 - r}`;
        return [{ square, type: ch.toLowerCase() as PieceType, color: ch === ch.toLowerCase() ? ("b" as const) : ("w" as const) }];
      });
    });
}

/** Lifts a piece in from `from` to where it now stands; `fallen` tips it over. */
function Motion({ square, from, fallen, children }: { square: string; from?: string; fallen: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    t.current = Math.min(t.current + delta / 0.6, 1);
    const p = t.current * t.current * (3 - 2 * t.current);
    if (from) {
      const [ax, az] = squareToXZ(from);
      const [bx, bz] = squareToXZ(square);
      g.position.set((ax - bx) * (1 - p), Math.sin(p * Math.PI) * 0.6, (az - bz) * (1 - p));
    }
    if (fallen) {
      // Tip about the edge of the base, to the side.
      const [x, z] = squareToXZ(square);
      g.position.set(x, 0, z);
      const inner = g.children[0];
      inner.position.set(0, 0.1 * p, 0);
      inner.rotation.z = p * 1.45;
    }
  });
  // PieceMesh places itself on its square; the fallen king is moved to the origin of this group instead.
  return (
    <group ref={ref}>
      <group>{children}</group>
    </group>
  );
}

function Glow({ square, color }: { square: string; color: string }) {
  const [x, z] = squareToXZ(square);
  return (
    <mesh position={[x, 0.008, z]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[0.96, 0.96]} />
      <meshBasicMaterial color={color} transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}

function Scene({ match }: { match: MatchView }) {
  const geos = useGeometries();
  const mats = useMaterials();
  const pieces = useMemo(() => piecesOf(match.fen!), [match.fen]);
  const last = match.lastMove;
  const loser = match.winnerSeat === 1 ? "b" : match.winnerSeat === 2 ? "w" : null;
  const king = pieces.find((p) => p.type === "k" && p.color === match.turn);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[4, 9, 4]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0006}
      />
      <pointLight position={[-6, 4, -4]} intensity={18} color="#4f8cff" />
      <Board mats={mats} />
      {last?.from && <Glow square={last.from} color="#8fb4ff" />}
      {last?.to && <Glow square={last.to} color="#4f8cff" />}
      {match.inCheck && king && <Glow square={king.square} color="#ff4d4d" />}
      {pieces.map((p, i) => {
        const moved = p.square === last?.to;
        const fallen = p.type === "k" && p.color === loser;
        const [x, z] = squareToXZ(p.square);
        return (
          <Motion
            key={`${p.square}${p.color}${p.type}${moved ? match.moveCount : ""}${fallen ? "x" : ""}`}
            square={p.square}
            from={moved ? last?.from : undefined}
            fallen={fallen}
          >
            <group position={fallen ? [-x, 0, -z] : [0, 0, 0]}>
              <PieceMesh piece={{ id: i, type: p.type, color: p.color, start: p.square }} geos={geos} mats={mats} />
            </group>
          </Motion>
        );
      })}
      <OrbitControls enablePan={false} enableDamping minDistance={9} maxDistance={18} minPolarAngle={0.2} maxPolarAngle={1.25} target={[0.3, 0, 0]} />
    </>
  );
}

export default function LiveScene({ match }: { match: MatchView }) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [10, 11.5, 0], fov: 38 }} // side on: White left, Black right
      aria-label={`Chess board after ${match.moveCount} moves. Drag to turn it.`}
    >
      <Scene match={match} />
    </Canvas>
  );
}
