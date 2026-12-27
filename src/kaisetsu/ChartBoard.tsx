import type { KaisetsuChart } from "./schema";
import { fontFamily, kaisetsu as t } from "../theme";

// x は数値の間隔どおりに描画し、y 軸にはゼロを含める。外部の画像や描画ライブラリは不要。
export const chartDomain = (chart: KaisetsuChart) => {
  const points = chart.points;
  const gaps = points.slice(1).map((point, i) => point.x - points[i].x);
  const minGap = Math.min(...gaps);
  const leftPad = chart.kind === "bar" ? gaps[0] / 2 : 0;
  const rightPad = chart.kind === "bar" ? gaps[gaps.length - 1] / 2 : 0;
  const xMin = points[0].x - leftPad;
  const xMax = points[points.length - 1].x + rightPad;
  const rawMin = Math.min(0, ...points.map(point => point.y));
  const rawMax = Math.max(0, ...points.map(point => point.y));
  const yMin = rawMin;
  const yMax = rawMax === rawMin ? rawMin + 1 : rawMax;
  return { xMin, xMax, yMin, yMax, minGap };
};

const formatTick = (value: number): string => {
  if (value === 0) return "0";
  return Math.abs(value) < 0.0001 || Math.abs(value) >= 1e8
    ? value.toExponential(2)
    : Number(value.toPrecision(4)).toString();
};

export const ChartBoard: React.FC<{ chart: KaisetsuChart }> = ({ chart }) => {
  const domain = chartDomain(chart);
  const left = 138, right = 1056, top = 30, bottom = 264;
  const x = (value: number) => left + (value - domain.xMin) / (domain.xMax - domain.xMin) * (right - left);
  const y = (value: number) => bottom - (value - domain.yMin) / (domain.yMax - domain.yMin) * (bottom - top);
  const zeroY = y(0);
  const barWidth = Math.min(74, (right - left) * (domain.minGap / (domain.xMax - domain.xMin)) * 0.7);
  const yTicks = Array.from({ length: 5 }, (_, i) => domain.yMin + (domain.yMax - domain.yMin) * i / 4);
  // 棒は実際の x 値から選ぶ。曲線は数値軸の等間隔目盛り。
  const xTicks = chart.kind === "bar"
    ? chart.points.filter((_, i) => i % Math.ceil(chart.points.length / 7) === 0 || i === chart.points.length - 1).map(point => point.x)
    : Array.from({ length: 5 }, (_, i) => domain.xMin + (domain.xMax - domain.xMin) * i / 4);
  const axisText = { fontFamily: fontFamily.jp, fill: t.boardInk, fontSize: 20 };
  return (
    <svg viewBox="0 0 1100 336" role="img" aria-label={chart.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{chart.heading}</title>
      {yTicks.map((value, i) => (
        <g key={i}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#C5CCD3" strokeWidth={1.5} />
          <text x={left - 12} y={y(value) + 6} textAnchor="end" {...axisText}>{formatTick(value)}</text>
        </g>
      ))}
      <line x1={left} x2={right} y1={zeroY} y2={zeroY} stroke={t.boardInk} strokeWidth={2} />
      <line x1={left} x2={left} y1={top} y2={bottom} stroke={t.boardInk} strokeWidth={2} />
      {chart.kind === "bar" ? chart.points.map((point, i) => (
        <rect key={i} x={x(point.x) - barWidth / 2} y={Math.min(y(point.y), zeroY)} width={barWidth}
          height={Math.abs(y(point.y) - zeroY)} fill="#2C718E" rx={3} />
      )) : (
        <polyline points={chart.points.map(point => `${x(point.x)},${y(point.y)}`).join(" ")}
          fill="none" stroke="#2C718E" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {xTicks.map((value, i) => (
        <g key={i}>
          <line x1={x(value)} x2={x(value)} y1={bottom} y2={bottom + 6} stroke={t.boardInk} strokeWidth={2} />
          <text x={x(value)} y={bottom + 27} textAnchor="middle" {...axisText}>{formatTick(value)}</text>
        </g>
      ))}
      <text x={(left + right) / 2} y={325} textAnchor="middle" fontWeight={700} {...axisText}>{chart.xLabel}</text>
      <text x={24} y={(top + bottom) / 2} transform={`rotate(-90 24 ${(top + bottom) / 2})`}
        textAnchor="middle" fontWeight={700} {...axisText}>{chart.yLabel}</text>
    </svg>
  );
};
