// Final position of the Opera Game (17. Rd8#), drawn as SVG. Shown while the 3D
// chunk loads, when reduced motion is on, and when WebGL is unavailable.
const ROWS = [
  ".n.Rkb.r",
  "p....ppp",
  "....q...",
  "....p.B.",
  "....P...",
  "........",
  "PPP..PPP",
  "..K.....",
];

const GLYPH: Record<string, string> = {
  K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};

export function StaticBoard() {
  const cells: React.ReactNode[] = [];
  ROWS.forEach((row, r) => {
    [...row].forEach((ch, f) => {
      const light = (r + f) % 2 === 0;
      cells.push(
        <rect key={`s${r}${f}`} x={f * 10} y={r * 10} width={10} height={10} className={light ? "fill-ivory" : "fill-walnut"} />
      );
      if (ch !== ".") {
        const white = ch === ch.toUpperCase();
        cells.push(
          <text
            key={`p${r}${f}`}
            x={f * 10 + 5}
            y={r * 10 + 8.2}
            textAnchor="middle"
            fontSize="8.4"
            fill={white ? "#f7f1e4" : "#1a1d24"}
            stroke={white ? "#5a4632" : "#000"}
            strokeWidth="0.25"
          >
            {GLYPH[ch]}
          </text>
        );
      }
    });
  });
  return (
    <div className="flex h-full w-full items-center justify-center" style={{ perspective: "900px" }}>
      <svg
        viewBox="-2 -2 84 84"
        role="img"
        aria-label="Chess board, final position: white rook on d8 delivers checkmate"
        className="w-[78%] max-w-[420px]"
        style={{ transform: "rotateX(32deg)", filter: "drop-shadow(0 24px 30px rgba(0,0,0,.55))" }}
      >
        <rect x={-2} y={-2} width={84} height={84} rx={1.5} fill="#3a2a1f" />
        {cells}
      </svg>
    </div>
  );
}
