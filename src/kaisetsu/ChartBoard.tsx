import type { KaisetsuBars, KaisetsuChart, KaisetsuPie } from "./schema";
import { fontFamily, kaisetsu as t } from "../theme";
import { FPS } from "../metadata";

// 板が出てから、グラフの要素を順に描く(docs/spec.md §16.7)。frame は板が出てからのフレーム。
// frame を渡さないときは描き終わった形(サムネイルや静止画)。
const REVEAL_START_SEC = 0.2; // 板のフェードが済んでから
export const REVEAL_STAGGER_SEC = 0.35; // 次の要素が動き出すまで
const REVEAL_DURATION_SEC = 0.5; // 1つの要素が伸びきるまで
const LINE_DURATION_SEC = 1.4; // 折れ線を左から右まで描くまで
const smooth = (x: number) => x * x * (3 - 2 * x);
export const revealProgress = (frame: number | undefined, index: number, durationSec = REVEAL_DURATION_SEC, staggerSec = REVEAL_STAGGER_SEC): number => {
  if (frame === undefined) return 1;
  const start = (REVEAL_START_SEC + index * staggerSec) * FPS;
  return smooth(Math.max(0, Math.min(1, (frame - start) / (durationSec * FPS))));
};
// 棒や線が描き終わる少し前から、値の文字をフェードで出す(文字の動きはフェード + 4px)
const textReveal = (progress: number) => Math.max(0, Math.min(1, (progress - 0.6) / 0.4));
const textStyle = (progress: number) => ({ opacity: textReveal(progress), transform: `translateY(${(1 - textReveal(progress)) * 4}px)` });

// 折れ線を x の左から limit まで切り出す(途中は直線で補う)
export const clipLine = <P extends { x: number; y: number }>(points: P[], limit: number): { x: number; y: number }[] => {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (point.x <= limit) { out.push(point); continue; }
    const prev = points[i - 1];
    if (prev) out.push({ x: limit, y: prev.y + (point.y - prev.y) * (limit - prev.x) / (point.x - prev.x) });
    break;
  }
  return out;
};

type Point = { x: number; y: number };
// 1本のグラフは points、複数の折れ線は series。描くときはどちらも系列の配列として扱う
export const chartLines = (chart: KaisetsuChart): { name?: string; points: Point[]; dashed?: boolean }[] =>
  chart.series ?? (chart.points ? [{ points: chart.points }] : []);

// x は数値の間隔どおりに描画し、y 軸にはゼロを含める。外部の画像や描画ライブラリは不要。
export const chartDomain = (chart: KaisetsuChart) => {
  const all = chartLines(chart).flatMap(line => line.points);
  const xs = [...new Set(all.map(point => point.x))].sort((a, b) => a - b);
  const gaps = xs.slice(1).map((value, i) => value - xs[i]);
  const minGap = Math.min(...gaps);
  const leftPad = chart.kind === "bar" ? gaps[0] / 2 : 0;
  const rightPad = chart.kind === "bar" ? gaps[gaps.length - 1] / 2 : 0;
  const xMin = xs[0] - leftPad;
  const xMax = xs[xs.length - 1] + rightPad;
  const rawMin = Math.min(0, ...all.map(point => point.y));
  const rawMax = Math.max(0, ...all.map(point => point.y));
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

// 全角を1、半角を0.6とした文字幅
const columns = (text: string) => Array.from(text).reduce((sum, ch) => sum + (/[\x20-\x7e]/.test(ch) ? 0.6 : 1), 0);

const seriesColor = (i: number) => t.chart.palette[i % t.chart.palette.length];

// 縦に並ぶ文字が重ならないよう、y の順に並べて最低 gap ずつ下へずらす(並び順は変えない)
export const spreadLabels = <T extends { y: number }>(labels: T[], gap: number): T[] => {
  const sorted = [...labels].sort((a, b) => a.y - b.y);
  let prev = -Infinity;
  const moved = new Map<T, number>();
  for (const label of sorted) {
    const y = Math.max(label.y, prev + gap);
    moved.set(label, y);
    prev = y;
  }
  return labels.map(label => ({ ...label, y: moved.get(label) ?? label.y }));
};

export const ChartBoard: React.FC<{ chart: KaisetsuChart; frame?: number }> = ({ chart, frame }) => {
  const domain = chartDomain(chart);
  const lines = chartLines(chart);
  const multi = lines.length > 1;
  // 複数の線のときは、上に凡例、右に最後の値を出す分だけ余白を取る
  const left = 138, right = multi ? 990 : 1056, top = multi ? 62 : 30, bottom = 264;
  const x = (value: number) => left + (value - domain.xMin) / (domain.xMax - domain.xMin) * (right - left);
  const y = (value: number) => bottom - (value - domain.yMin) / (domain.yMax - domain.yMin) * (bottom - top);
  const zeroY = y(0);
  const barWidth = Math.min(74, (right - left) * (domain.minGap / (domain.xMax - domain.xMin)) * 0.7);
  const yTicks = Array.from({ length: 5 }, (_, i) => domain.yMin + (domain.yMax - domain.yMin) * i / 4);
  const single = lines[0]?.points ?? [];
  // 棒は実際の x 値から選ぶ。曲線は数値軸の等間隔目盛り。
  const xTicks = chart.kind === "bar"
    ? single.filter((_, i) => i % Math.ceil(single.length / 7) === 0 || i === single.length - 1).map(point => point.x)
    : Array.from({ length: 5 }, (_, i) => domain.xMin + (domain.xMax - domain.xMin) * i / 4);
  const axisText = { fontFamily: fontFamily.jp, fill: t.boardInk, fontSize: 20 };
  // 凡例は名前の長さに合わせて横に詰めて並べ、入りきらなければ文字を縮める(1項目 = 線36 + すき間10 + 名前 + 次までの余白24)
  const legend = (() => {
    const names = lines.map(line => columns(line.name ?? ""));
    const fontSize = Math.min(20, Math.floor((1100 - 24 - left - lines.length * 70) / Math.max(1, names.reduce((a, b) => a + b, 0))));
    const x: number[] = [];
    names.reduce((at, cols) => { x.push(at); return at + 70 + cols * fontSize; }, left);
    return { fontSize, x };
  })();
  // 線の右端の値。近い値どうしが重ならないよう、上から順に最低 24 ずつ離す
  const lineProgress = revealProgress(frame, 0, LINE_DURATION_SEC);
  const lineLimit = domain.xMin + (domain.xMax - domain.xMin) * lineProgress;
  const endLabels = spreadLabels(lines.map((line, i) => {
    const last = line.points[line.points.length - 1];
    return { i, x: x(last.x), y: y(last.y), text: formatTick(last.y) };
  }), 24);
  return (
    <svg viewBox="0 0 1100 336" role="img" aria-label={chart.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{chart.heading}</title>
      {yTicks.map((value, i) => (
        <g key={i}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke={t.chart.grid} strokeWidth={1.5} />
          <text x={left - 12} y={y(value) + 6} textAnchor="end" {...axisText}>{formatTick(value)}</text>
        </g>
      ))}
      <line x1={left} x2={right} y1={zeroY} y2={zeroY} stroke={t.boardInk} strokeWidth={2} />
      <line x1={left} x2={left} y1={top} y2={bottom} stroke={t.boardInk} strokeWidth={2} />
      {chart.kind === "bar" ? single.map((point, i) => {
        const grow = revealProgress(frame, i, REVEAL_DURATION_SEC, Math.min(REVEAL_STAGGER_SEC, 1.6 / single.length));
        const top = zeroY + (y(point.y) - zeroY) * grow;
        return <rect key={i} x={x(point.x) - barWidth / 2} y={Math.min(top, zeroY)} width={barWidth}
          height={Math.abs(top - zeroY)} fill={seriesColor(0)} rx={3} />;
      }) : lines.map((line, i) => (
        <g key={i}>
          <polyline points={clipLine(line.points, lineLimit).map(point => `${x(point.x)},${y(point.y)}`).join(" ")}
            fill="none" stroke={seriesColor(i)} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round"
            strokeDasharray={line.dashed ? "14 10" : undefined} />
          {multi && line.points.filter(point => point.x <= lineLimit).map((point, j) => (
            <circle key={j} cx={x(point.x)} cy={y(point.y)} r={6} fill={seriesColor(i)} />
          ))}
        </g>
      ))}
      {multi && endLabels.map(label => (
        <text key={`end-${label.i}`} x={label.x + 12} y={label.y + 7} {...axisText} fill={seriesColor(label.i)} fontWeight={700} style={textStyle(lineProgress)}>{label.text}</text>
      ))}
      {multi && lines.map((line, i) => {
        const at = legend.x[i];
        return (
          <g key={`legend-${i}`}>
            <line x1={at} x2={at + 36} y1={22} y2={22} stroke={seriesColor(i)} strokeWidth={5}
              strokeDasharray={line.dashed ? "10 6" : undefined} />
            <text x={at + 46} y={29} {...axisText} fontSize={legend.fontSize}>{line.name}</text>
          </g>
        );
      })}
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

// 円グラフの割合(%)。小数1桁に丸めて表示する
export const pieShares = (slices: KaisetsuPie["groups"][number]["slices"]): number[] => {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  return slices.map(slice => slice.value / total * 100);
};

const arcPath = (cx: number, cy: number, r1: number, r0: number, a0: number, a1: number): string => {
  const pt = (r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0} ${y0} A${r1} ${r1} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 ${large} 0 ${x3} ${y3} Z`;
};

// 円(ドーナツ)を横に並べる。円が1つなら右に、2〜3個なら円の下に、区切りの名前と割合を出す。
// 強調した区切りは太字と縁どり。文字は区切りの多さと名前の長さに合わせて縮める
export const PieBoard: React.FC<{ pie: KaisetsuPie; frame?: number }> = ({ pie, frame }) => {
  const W = 1100, H = 420;
  const groupWidth = W / pie.groups.length;
  const side = pie.groups.length === 1;
  const text = { fontFamily: fontFamily.jp, fill: t.boardInk };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={pie.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{pie.heading}</title>
      {pie.groups.map((group, g) => {
        const gx = groupWidth * g;
        const r1 = side ? 150 : 64, r0 = r1 * 0.55;
        const cx = side ? gx + 60 + r1 : gx + groupWidth / 2;
        const cy = side ? 60 + r1 : 40 + r1;
        const legendLeft = side ? cx + r1 + 60 : gx + 16;
        const legendRight = side ? W - 60 : gx + groupWidth - 16;
        const legendTop = side ? 60 : cy + r1 + 12;
        const legendBottom = H - (pie.note ? 30 : 6);
        const rowHeight = Math.min(side ? 44 : 30, (legendBottom - legendTop) / group.slices.length);
        const widest = Math.max(...group.slices.map(slice => columns(slice.label)));
        const fontSize = Math.floor(Math.min(side ? 32 : 24, rowHeight - 4, (legendRight - legendLeft - 30) / (widest + 3.6)));
        const shares = pieShares(group.slices);
        let acc = 0;
        return (
          <g key={g}>
            <text x={side ? cx : gx + groupWidth / 2} y={side ? 36 : 26} textAnchor="middle" fontSize={26} fontWeight={700} {...text}>{group.label}</text>
            {group.slices.map((slice, i) => {
              const a0 = acc / 100 * 2 * Math.PI;
              acc += shares[i];
              const sweep = revealProgress(frame, g + i * pie.groups.length, 0.4, 0.22 / pie.groups.length);
              const a1 = a0 + (acc / 100 * 2 * Math.PI - a0) * sweep;
              if (sweep <= 0) return null;
              return <path key={i} d={arcPath(cx, cy, r1, r0, a0, Math.max(a0, a1 - 0.012))} fill={seriesColor(i)}
                stroke={slice.highlight ? t.boardInk : t.chart.sliceGap} strokeWidth={slice.highlight ? 3 : 1} />;
            })}
            {group.slices.map((slice, i) => {
              const baseline = legendTop + rowHeight * i + (rowHeight + fontSize) / 2 - 3;
              return (
                <g key={`l${i}`} fontWeight={slice.highlight ? 700 : 400} style={textStyle(revealProgress(frame, g + i * pie.groups.length, 0.4, 0.22 / pie.groups.length))}>
                  <rect x={legendLeft} y={baseline - fontSize * 0.8} width={fontSize * 0.8} height={fontSize * 0.8} fill={seriesColor(i)}
                    stroke={slice.highlight ? t.boardInk : "none"} strokeWidth={2} />
                  <text x={legendLeft + fontSize * 0.8 + 10} y={baseline} fontSize={fontSize} {...text}>{slice.label}</text>
                  <text x={legendRight} y={baseline} textAnchor="end" fontSize={fontSize}
                    {...text} style={{ fontVariantNumeric: "tabular-nums" }}>{shares[i].toFixed(1)}%</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {pie.note && <text x={W / 2} y={H - 6} textAnchor="middle" fontSize={20} fill={t.boardMute} fontFamily={fontFamily.jp}>{pie.note}</text>}
    </svg>
  );
};

// 横棒グラフの値の文字。decimals が無ければ、値に書かれた小数の桁数の最大(2桁まで)にそろえる
export const barDecimals = (bars: KaisetsuBars): number =>
  bars.decimals ?? Math.min(2, Math.max(0, ...bars.items.flatMap(item => item.values).map(value => (String(value).split(".")[1] ?? "").length)));
export const formatBarValue = (value: number, decimals: number, suffix = "", signed = false): string =>
  new Intl.NumberFormat("ja-JP", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, signDisplay: signed ? "exceptZero" : "auto" }).format(value) + suffix;

// 棒の軸はゼロを含める。負の値があるときは左に伸ばす
export const barsDomain = (bars: KaisetsuBars) => {
  const values = bars.items.flatMap(item => item.values);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  return { min, max: max === min ? min + 1 : max };
};

// 項目を上から並べる横棒グラフ。項目名を左に、値を棒の先に出す。強調した項目は太字と縁どり
export const BarsBoard: React.FC<{ bars: KaisetsuBars; frame?: number }> = ({ bars, frame }) => {
  const W = 1100, H = 420;
  const text = { fontFamily: fontFamily.jp, fill: t.boardInk };
  const names = bars.series ?? [];
  const perItem = names.length || 1;
  const decimals = barDecimals(bars);
  const label = (value: number) => formatBarValue(value, decimals, bars.valueSuffix, bars.signed);
  const top = names.length ? 48 : 8, bottom = H - (bars.note ? 34 : 8);
  const rowHeight = (bottom - top) / bars.items.length;
  const fontSize = Math.floor(Math.min(34, rowHeight * 0.5));
  const labelWidth = Math.max(...bars.items.map(item => columns(item.label))) * fontSize + 24;
  const valueWidth = Math.max(...bars.items.flatMap(item => item.values).map(value => columns(label(value)))) * fontSize * 0.9 + 16;
  const domain = barsDomain(bars);
  const left = labelWidth + (domain.min < 0 ? valueWidth : 0), right = W - (domain.max > 0 ? valueWidth : 0);
  const x = (value: number) => left + (value - domain.min) / (domain.max - domain.min) * (right - left);
  const zeroX = x(0);
  const barHeight = Math.min(48, rowHeight * 0.74 / perItem);
  const valueFont = Math.floor(Math.min(fontSize, barHeight * 0.9 + 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={bars.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{bars.heading}</title>
      {names.map((name, s) => {
        const at = labelWidth + s * 280;
        return (
          <g key={`legend-${s}`}>
            <rect x={at} y={12} width={24} height={24} fill={seriesColor(s)} rx={3} />
            <text x={at + 34} y={32} fontSize={24} {...text}>{name}</text>
          </g>
        );
      })}
      <line x1={zeroX} x2={zeroX} y1={top} y2={bottom} stroke={t.boardInk} strokeWidth={2} />
      {bars.items.map((item, i) => {
        const rowTop = top + rowHeight * i;
        const groupTop = rowTop + (rowHeight - barHeight * perItem) / 2;
        const weight = item.highlight ? 700 : 400;
        // 上の項目から順に、棒を0から伸ばす
        const grow = revealProgress(frame, i);
        return (
          <g key={i} fontWeight={weight}>
            <text x={labelWidth - 20} y={rowTop + rowHeight / 2 + fontSize * 0.36} textAnchor="end" fontSize={fontSize} {...text}>{item.label}</text>
            {item.values.map((value, s) => {
              const y0 = groupTop + barHeight * s;
              const end = zeroX + (x(value) - zeroX) * grow;
              const negative = value < 0;
              return (
                <g key={s}>
                  <rect x={Math.min(end, zeroX)} y={y0 + 2} width={Math.abs(end - zeroX)} height={barHeight - 4}
                    fill={seriesColor(names.length ? s : 0)} rx={3}
                    stroke={item.highlight ? t.boardInk : "none"} strokeWidth={3} />
                  <text x={negative ? end - 10 : end + 10} y={y0 + barHeight / 2 + valueFont * 0.36} textAnchor={negative ? "end" : "start"}
                    fontSize={valueFont} {...text} style={{ fontVariantNumeric: "tabular-nums", ...textStyle(grow) }}>{label(value)}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {bars.note && <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={20} fill={t.boardMute} fontFamily={fontFamily.jp}>{bars.note}</text>}
    </svg>
  );
};
