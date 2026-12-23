import { color } from "./theme";

// ゲームの generateCharacter() と同じ形の顔を、乱数なしで描く。
// 座標・サイズ・色はゲーム本体(game.js)の値をそのまま使っている。

export type NoseHairStrand = { side: "l" | "r"; angle: number; c1: [number, number]; end: [number, number] };

export type FaceSpec = {
  skin: string;
  hair: "short" | "pompadour" | "curly" | "bald";
  hairColor: string;
  eye: "normal" | "sharp" | "narrow";
  iris: string;
  brow: "normal" | "thick" | "arched";
  mouth: "smile" | "neutral" | "frown";
  glasses?: string;
  noseHair?: { strokeWidth: number; length: number; opacity: number; strands: NoseHairStrand[] };
};

const W = 160;
const H = 180;
const cx = 80;
const cy = 95;
const fw = 70;
const fh = 80;

const Hair: React.FC<{ s: FaceSpec }> = ({ s }) => {
  const top = cy - fh;
  if (s.hair === "bald") return <ellipse cx={cx} cy={top + 5} rx={fw - 5} ry={18} fill={s.skin} />;
  const base = <ellipse cx={cx} cy={top + 5} rx={fw} ry={22} fill={s.hairColor} />;
  if (s.hair === "pompadour")
    return (
      <>
        {base}
        <ellipse cx={cx} cy={top - 14} rx={fw - 20} ry={14} fill={s.hairColor} />
      </>
    );
  if (s.hair === "curly")
    return (
      <>
        {base}
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={cx - fw + 15 + i * 14} cy={top - 2} r={9} fill={s.hairColor} />
        ))}
      </>
    );
  return base;
};

const Eyes: React.FC<{ s: FaceSpec }> = ({ s }) => {
  const y = cy - 18;
  return (
    <>
      {[cx - 22, cx + 22].map((x, i) => {
        if (s.eye === "narrow")
          return (
            <g key={i}>
              <ellipse cx={x} cy={y} rx={10} ry={4} fill={color.eyeWhite} stroke={color.eyeLine} strokeWidth={1} />
              <ellipse cx={x} cy={y} rx={5} ry={3} fill={s.iris} />
            </g>
          );
        return (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={10} ry={7} fill={color.eyeWhite} stroke={color.eyeLine} strokeWidth={1} />
            <ellipse cx={x} cy={y} rx={6} ry={6} fill={s.iris} />
            {s.eye === "sharp" ? (
              <line
                x1={x - 12}
                y1={i === 0 ? y - 5 : y - 3}
                x2={x + 12}
                y2={i === 0 ? y - 3 : y - 5}
                stroke="#333"
                strokeWidth={1.5}
              />
            ) : (
              <circle cx={x + 2} cy={y - 2} r={2} fill={color.eyeWhite} />
            )}
          </g>
        );
      })}
    </>
  );
};

const Brows: React.FC<{ s: FaceSpec }> = ({ s }) => {
  const y = cy - 30;
  return (
    <>
      {[cx - 22, cx + 22].map((x, i) => {
        if (s.brow === "thick") return <rect key={i} x={x - 12} y={y - 3} width={24} height={6} rx={3} fill={color.brow} />;
        if (s.brow === "arched")
          return (
            <path
              key={i}
              d={`M${x - 12},${y + 2} Q${x},${y - 8} ${x + 12},${y + 2}`}
              fill="none"
              stroke={color.brow}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
          );
        return (
          <path
            key={i}
            d={`M${x - 12},${y} Q${x},${y - 4} ${x + 12},${y}`}
            fill="none"
            stroke={color.brow}
            strokeWidth={3}
            strokeLinecap="round"
          />
        );
      })}
    </>
  );
};

const Nose: React.FC = () => {
  const ny = cy + 8;
  return (
    <>
      <path
        d={`M${cx - 10},${ny - 10} Q${cx - 14},${ny + 4} ${cx - 10},${ny + 8} Q${cx},${ny + 14} ${cx + 10},${ny + 8} Q${cx + 14},${ny + 4} ${cx + 10},${ny - 10}`}
        fill="none"
        stroke={color.noseLine}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <ellipse cx={cx - 10} cy={ny + 8} rx={6} ry={5} fill={color.nostril} />
      <ellipse cx={cx + 10} cy={ny + 8} rx={6} ry={5} fill={color.nostril} />
    </>
  );
};

// 鼻毛。grow(0〜1)で伸びていく途中を描ける
const NoseHair: React.FC<{ s: NonNullable<FaceSpec["noseHair"]>; grow: number }> = ({ s, grow }) => {
  const ny = cy + 8;
  return (
    <>
      {s.strands.map((st, i) => {
        const nx = st.side === "l" ? cx - 10 : cx + 10;
        const rad = (st.angle * Math.PI) / 180;
        const L = s.length * grow;
        const c1x = nx + Math.cos(rad) * L * 0.4 + st.c1[0] * grow;
        const c1y = ny + 8 + Math.sin(rad) * L * 0.4 + st.c1[1] * grow;
        const ex = nx + Math.cos(rad) * L + st.end[0] * grow;
        const ey = ny + 8 + Math.sin(rad) * L + st.end[1] * grow;
        return (
          <path
            key={i}
            d={`M${nx},${ny + 8} Q${c1x},${c1y} ${ex},${ey}`}
            fill="none"
            stroke={`rgba(30,15,5,${s.opacity})`}
            strokeWidth={s.strokeWidth}
            strokeLinecap="round"
          />
        );
      })}
    </>
  );
};

const Mouth: React.FC<{ s: FaceSpec }> = ({ s }) => {
  const my = cy + fh * 0.45;
  if (s.mouth === "neutral")
    return <line x1={cx - 15} y1={my} x2={cx + 15} y2={my} stroke={color.mouth} strokeWidth={2.5} strokeLinecap="round" />;
  const d =
    s.mouth === "frown"
      ? `M${cx - 18},${my - 4} Q${cx},${my + 6} ${cx + 18},${my - 4}`
      : `M${cx - 18},${my - 4} Q${cx},${my + 12} ${cx + 18},${my - 4}`;
  return <path d={d} fill="none" stroke={color.mouth} strokeWidth={2.5} strokeLinecap="round" />;
};

const Glasses: React.FC<{ c: string }> = ({ c }) => {
  const gy = cy - 18;
  const lx = cx - 22;
  const rx = cx + 22;
  return (
    <>
      <circle cx={lx} cy={gy} r={13} fill="none" stroke={c} strokeWidth={2.5} />
      <circle cx={rx} cy={gy} r={13} fill="none" stroke={c} strokeWidth={2.5} />
      <line x1={lx + 13} y1={gy} x2={rx - 13} y2={gy} stroke={c} strokeWidth={2} />
      <line x1={lx - 13} y1={gy - 2} x2={lx - fw + 12} y2={gy - 6} stroke={c} strokeWidth={2} />
      <line x1={rx + 13} y1={gy - 2} x2={rx + fw - 12} y2={gy - 6} stroke={c} strokeWidth={2} />
    </>
  );
};

export const Face: React.FC<{
  s: FaceSpec;
  width: number;
  grow?: number;
  // 鼻のまわりだけを切り出す(虫めがね用)
  zoomNose?: boolean;
}> = ({ s, width, grow = 1, zoomNose = false }) => {
  const vb = zoomNose ? `${cx - 20} ${cy - 2} 40 40` : `0 0 ${W} ${H}`;
  const height = zoomNose ? width : (width * H) / W;
  return (
    <svg width={width} height={height} viewBox={vb}>
      <Hair s={s} />
      <ellipse cx={cx} cy={cy} rx={fw} ry={fh} fill={s.skin} stroke={color.faceLine} strokeWidth={1} />
      <Brows s={s} />
      <Eyes s={s} />
      <Nose />
      {s.noseHair ? <NoseHair s={s.noseHair} grow={grow} /> : null}
      <Mouth s={s} />
      {s.glasses ? <Glasses c={s.glasses} /> : null}
    </svg>
  );
};

// 動画に出す顔。見た目の組み合わせはゲームの候補の中から選んだもの
export const faces: Record<"title" | "clean" | "subtle" | "player", FaceSpec> = {
  title: {
    skin: "#FDDBB4",
    hair: "pompadour",
    hairColor: "#2c1810",
    eye: "normal",
    iris: "#5a3e28",
    brow: "thick",
    mouth: "smile",
    noseHair: {
      strokeWidth: 2.3,
      length: 16,
      opacity: 0.95,
      strands: [
        { side: "l", angle: 215, c1: [-2, 1], end: [0, 0] },
        { side: "l", angle: 250, c1: [2, -1], end: [-1, 1] },
        { side: "r", angle: 310, c1: [2, 1], end: [1, 0] },
      ],
    },
  },
  clean: {
    skin: "#E8A87C",
    hair: "short",
    hairColor: "#4a3728",
    eye: "sharp",
    iris: "#2e5d9f",
    brow: "normal",
    mouth: "neutral",
    glasses: "#1a3a6b",
  },
  subtle: {
    skin: "#F5C5A3",
    hair: "curly",
    hairColor: "#1a1a1a",
    eye: "normal",
    iris: "#2d7a2d",
    brow: "arched",
    mouth: "smile",
    noseHair: {
      strokeWidth: 1.5,
      length: 11,
      opacity: 0.85,
      strands: [{ side: "r", angle: 300, c1: [1, 1], end: [0, 0] }],
    },
  },
  player: {
    skin: "#FFCBA4",
    hair: "short",
    hairColor: "#1a1a1a",
    eye: "narrow",
    iris: "#1a1a1a",
    brow: "normal",
    mouth: "frown",
    noseHair: {
      strokeWidth: 2.4,
      length: 17,
      opacity: 1,
      strands: [
        { side: "l", angle: 220, c1: [-2, 2], end: [0, 1] },
        { side: "l", angle: 255, c1: [1, 0], end: [0, 0] },
        { side: "r", angle: 305, c1: [3, 1], end: [1, 1] },
      ],
    },
  },
};
