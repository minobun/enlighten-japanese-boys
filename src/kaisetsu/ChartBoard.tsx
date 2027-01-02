import type { KaisetsuBars, KaisetsuChart, KaisetsuPie } from "./schema";
import { fontFamily, kaisetsu as t } from "../theme";
import { FPS } from "../metadata";

// 板が出てから、グラフの要素を順に描く(docs/spec.md §16.7)。frame は板が出てからのフレーム。
// frame を渡さないときは描き終わった形(サムネイルや静止画)。
const REVEAL_START_SEC = 0.2; // 板のフェードが済んでから
export const REVEAL_STAGGER_SEC = 0.35; // 次の要素が動き出すまで
const REVEAL_DURATION_SEC = 0.5; // 1つの要素が伸びきるまで
const LINE_DURATION_SEC = 1.4; // 折れ線を左から右まで描くまで
export const SERIES_STAGGER_SEC = 1.0; // 複数の線は、1本描き終わるころに次の線を描き始める
const smooth = (x: number) => x * x * (3 - 2 * x);
export const revealProgress = (frame: number | undefined, index: number, durationSec = REVEAL_DURATION_SEC, staggerSec = REVEAL_STAGGER_SEC): number => {
  if (frame === undefined) return 1;
  const start = (REVEAL_START_SEC + index * staggerSec) * FPS;
  return smooth(Math.max(0, Math.min(1, (frame - start) / (durationSec * FPS))));
};
// 棒や線が描き終わる少し前から、値の文字をフェードで出す(文字の動きはフェード + 4px)
const textReveal = (progress: number) => Math.max(0, Math.min(1, (progress - 0.6) / 0.4));
const textStyle = (progress: number) => ({ opacity: textReveal(progress), transform: `translateY(${(1 - textReveal(progress)) * 4}px)` });
// 数字を伸びに合わせて数え上げるときは、伸び始めてすぐ文字を出す
const countStyle = (progress: number) => {
  const shown = Math.min(1, progress * 4);
  return { opacity: shown, transform: `translateY(${(1 - shown) * 4}px)` };
};
// 最後に出す文字と同じ桁数のまま、0から final まで数え上げる
export const countUp = (final: number, progress: number, format: (value: number) => string): string => {
  const text = format(final);
  if (progress >= 1) return text;
  const decimals = (text.replace(/[^0-9.]/g, "").split(".")[1] ?? "").length;
  return format(Number((final * progress).toFixed(decimals)));
};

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
export const columns = (text: string) => Array.from(text).reduce((sum, ch) => sum + (/[\x20-\x7e]/.test(ch) ? 0.6 : 1), 0);
// 1行に収まる文字の大きさ。max より大きくせず、幅 width に収まるまで小さくする(改行させない)
export const fitFont = (text: string, max: number, width: number): number =>
  Math.max(1, Math.min(max, Math.floor(width / Math.max(1, columns(text)))));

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

// 縦軸の目盛り。1・2・2.5・5 の倍数できりよく刻み、範囲もその刻みまで広げる。
// 折れ線で yMin を書いたときは、0ではなくそこから始める(板の注に書くこと)
export const chartAxis = (chart: KaisetsuChart) => {
  const domain = chartDomain(chart);
  const fixed = chart.kind === "line" && chart.yMin !== undefined;
  const lo0 = fixed ? chart.yMin! : domain.yMin;
  // yMin を書いたときは、その値がちょうど目盛りになる刻み(目盛りは4〜6本)を選び、軸をそこから始める
  const raw = Math.max((domain.yMax - lo0) / (fixed ? 6 : 4), 1e-9);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const candidates = [1, 2, 2.5, 5, 10, 20, 25, 50].map(k => k * mag).filter(v => v >= raw * (1 - 1e-9));
  const divides = (v: number) => Math.abs(lo0 / v - Math.round(lo0 / v)) < 1e-9;
  const step = (fixed ? candidates.find(divides) : undefined) ?? candidates[0];
  const lo = fixed && divides(step) ? lo0 : Math.floor(lo0 / step + 1e-9) * step;
  const hi = Math.max(lo + step, Math.ceil(domain.yMax / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Number(v.toPrecision(12)));
  return { lo, hi, step, ticks };
};
const decimalsOf = (values: number[]) => Math.min(2, Math.max(0, ...values.map(v => (String(v).split(".")[1] ?? "").length)));
const MORPH_SEC = 0.9; // 前のグラフから次のグラフへ形を変える長さ
const FS = 28; // 目盛り・線の端の文字

export const ChartBoard: React.FC<{ chart: KaisetsuChart; frame?: number; from?: KaisetsuChart }> = ({ chart, frame, from }) => {
  const lines = chartLines(chart);
  const multi = lines.length > 1;
  // 前の板も折れ線なら、同じ名前の線は消さずに形を変え、軸も伸び縮みさせる
  const morph = from && from.kind === "line" && chart.kind === "line" ? from : undefined;
  const before = morph ? chartLines(morph) : [];
  const m = morph ? revealProgress(frame, 0, MORPH_SEC, 0) : 1;
  const mix = (a: number, b: number) => a + (b - a) * m;
  const dNow = chartDomain(chart), dFrom = morph ? chartDomain(morph) : dNow;
  const aNow = chartAxis(chart), aFrom = morph ? chartAxis(morph) : aNow;
  const xMin = mix(dFrom.xMin, dNow.xMin), xMax = mix(dFrom.xMax, dNow.xMax);
  const lo = mix(aFrom.lo, aNow.lo), hi = mix(aFrom.hi, aNow.hi);
  const digits = decimalsOf(lines.flatMap(line => line.points.map(point => point.y)));
  const show = (value: number) => value.toFixed(digits);
  const tickDigits = decimalsOf(aNow.ticks);
  // 複数の線は凡例を使わず、線の右端に「名前 数字」を書く。その分だけ右を空ける
  const endWidth = multi ? Math.max(...lines.map(line => columns(`${line.name ?? ""} ${show(line.points[line.points.length - 1].y)}`))) * FS + 28 : 44;
  const left = 112, right = 1100 - Math.max(44, endWidth), top = 24, bottom = 310;
  const x = (value: number) => left + (value - xMin) / (xMax - xMin) * (right - left);
  const y = (value: number) => bottom - (value - lo) / (hi - lo) * (bottom - top);
  const baseY = y(Math.max(lo, Math.min(hi, 0)));
  const barWidth = Math.min(74, (right - left) * (dNow.minGap / (dNow.xMax - dNow.xMin)) * 0.7);
  const single = lines[0]?.points ?? [];
  const xTicks = chart.kind === "bar"
    ? single.filter((_, i) => i % Math.ceil(single.length / 7) === 0 || i === single.length - 1).map(point => point.x)
    : (() => {
      const xs = [...new Set(lines.flatMap(line => line.points.map(point => point.x)))].sort((a, b) => a - b);
      return xs.length <= 8 ? xs : Array.from({ length: 5 }, (_, i) => dNow.xMin + (dNow.xMax - dNow.xMin) * i / 4);
    })();
  const axisText = { fontFamily: fontFamily.jp, fill: t.boardInk, fontSize: FS * 0.86 };
  // 文字が線に重なっても読めるよう、板の色で縁どる
  const halo = { stroke: t.board, strokeWidth: 7, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };
  // 線ごとの描き方。前の板に同じ名前の線があれば形を変えるだけ、無ければ左から1本ずつ描く
  let fresh = morph ? 1 : 0;
  const drawn = lines.map((line, i) => {
    const old = morph ? before.find(b => (b.name ?? "") === (line.name ?? "")) : undefined;
    const reach = old ? 1 : revealProgress(frame, fresh++, LINE_DURATION_SEC, SERIES_STAGGER_SEC);
    const points = line.points.map(point => {
      const was = old?.points.find(p => p.x === point.x);
      return { x: point.x, y: was ? mix(was.y, point.y) : point.y };
    });
    const limit = xMin + (xMax - xMin) * reach;
    const last = points[points.length - 1];
    const lastY = line.points[line.points.length - 1].y;
    return { line, i, old, reach, points, limit, last,
      text: `${multi && line.name ? line.name + " " : ""}${old ? show(last.y) : countUp(lastY, reach, show)}` };
  });
  // 線の右端の文字。近い値どうしは上下にずらし、板の下にはみ出すなら全体を上へ戻す
  const gap = FS * 1.12;
  let ends = spreadLabels(drawn.filter(d => d.reach > 0).map(d => ({ i: d.i, x: x(d.last.x), y: y(d.last.y), text: d.text, reach: d.reach, old: d.old })), gap);
  const over = Math.max(0, ...ends.map(e => e.y - (bottom + 4)));
  if (over > 0) ends = ends.map(e => ({ ...e, y: Math.max(top + 8, e.y - over) }));
  const colorOf = (i: number) => seriesColor(chart.series?.[i]?.color ?? (chart.series ? i : chart.color ?? i));
  const marks = (chart.marks ?? []).map(mark => {
    const d = drawn[mark.series ?? 0];
    const point = d?.points.find(p => p.x === mark.x);
    if (!d || !point) return null;
    const shown = d.reach >= 1 && (!morph || m >= 1) ? 1 : smooth(Math.max(0, Math.min(1, (d.limit - mark.x) / ((xMax - xMin) * 0.15))));
    const px = x(point.x), py = y(point.y);
    // 線の右端の点につけるときは、右の「名前 数字」と重ならないよう左側に書く
    const atEnd = point.x === d.points[d.points.length - 1].x;
    return { i: d.i, px, py, shown: morph ? Math.min(shown, m) : shown, text: mark.text, anchor: atEnd ? "end" as const : "middle" as const,
      tx: atEnd ? px - 22 : Math.min(right - 8, Math.max(left + 8, px)), ty: py - 28 > top + FS ? py - 28 : py + 46 };
  }).filter(mark => mark !== null);
  return (
    <svg viewBox="0 0 1100 380" role="img" aria-label={chart.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{chart.heading}</title>
      {aNow.ticks.filter(value => value >= lo - 1e-9 && value <= hi + 1e-9).map(value => (
        <g key={value}>
          <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke={t.chart.grid} strokeWidth={1.5} />
          <text x={left - 12} y={y(value) + 8} textAnchor="end" {...axisText}>{value.toFixed(tickDigits)}</text>
        </g>
      ))}
      <line x1={left} x2={right} y1={baseY} y2={baseY} stroke={t.boardInk} strokeWidth={2} />
      <line x1={left} x2={left} y1={top} y2={bottom} stroke={t.boardInk} strokeWidth={2} />
      {chart.kind === "bar" ? single.map((point, i) => {
        const grow = revealProgress(frame, i, REVEAL_DURATION_SEC, Math.min(REVEAL_STAGGER_SEC, 1.6 / single.length));
        const end = baseY + (y(point.y) - baseY) * grow;
        return <rect key={i} x={x(point.x) - barWidth / 2} y={Math.min(end, baseY)} width={barWidth}
          height={Math.abs(end - baseY)} fill={colorOf(0)} rx={3} />;
      }) : drawn.map(d => (
        <g key={d.i}>
          <polyline points={clipLine(d.points, d.limit).map(point => `${x(point.x)},${y(point.y)}`).join(" ")}
            fill="none" stroke={colorOf(d.i)} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round"
            strokeDasharray={d.line.dashed ? "14 10" : undefined} />
          {multi && d.points.filter(point => point.x <= d.limit).map((point, j) => (
            <circle key={j} cx={x(point.x)} cy={y(point.y)} r={6} fill={colorOf(d.i)} />
          ))}
        </g>
      ))}
      {multi && ends.map(label => (
        <text key={`end-${label.i}`} x={label.x + 14} y={label.y + 9} {...axisText} fontSize={FS} fill={colorOf(label.i)} fontWeight={700}
          {...halo} style={label.old ? undefined : countStyle(label.reach)}>{label.text}</text>
      ))}
      {marks.map((mark, k) => (
        <g key={`mark-${k}`} opacity={mark.shown}>
          <circle cx={mark.px} cy={mark.py} r={10 + 6 * mark.shown} fill="none" stroke={colorOf(mark.i)} strokeWidth={4} />
          <text x={mark.tx} y={mark.ty} textAnchor={mark.anchor} {...axisText} fontSize={FS * 0.86} fontWeight={700}
            fill={colorOf(mark.i)} {...halo} style={{ transform: `translateY(${(1 - mark.shown) * 4}px)` }}>{mark.text}</text>
        </g>
      ))}
      {xTicks.map(value => (
        <g key={`x-${value}`}>
          <line x1={x(value)} x2={x(value)} y1={bottom} y2={bottom + 6} stroke={t.boardInk} strokeWidth={2} />
          <text x={x(value)} y={bottom + 32} textAnchor="middle" {...axisText}>{formatTick(value)}</text>
        </g>
      ))}
      <text x={(left + right) / 2} y={372} textAnchor="middle" fontWeight={700} {...axisText}>{chart.xLabel}</text>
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
      {pie.note && <text x={W / 2} y={H - 6} textAnchor="middle" fontSize={fitFont(pie.note, 20, W - 20)} fill={t.boardMute} fontFamily={fontFamily.jp}>{pie.note}</text>}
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

// 項目を上から並べる横棒グラフ。項目名を左に、値を棒の先に出す。強調した項目は太字と縁どり。
// 前の板も同じ形の横棒なら、同じ名前の項目の棒は前の値から次の値へ伸び縮みし、数字もそこから数える
export const BarsBoard: React.FC<{ bars: KaisetsuBars; frame?: number; from?: KaisetsuBars }> = ({ bars, frame, from }) => {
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
  const valueWidth = Math.max(...[...bars.items, ...(from?.items ?? [])].flatMap(item => item.values).map(value => columns(label(value)))) * fontSize * 0.9 + 16;
  const m = from ? revealProgress(frame, 0, 0.9, 0) : 1;
  const dNow = barsDomain(bars), dFrom = from ? barsDomain(from) : dNow;
  const domain = { min: dFrom.min + (dNow.min - dFrom.min) * m, max: dFrom.max + (dNow.max - dFrom.max) * m };
  const left = labelWidth + (Math.min(dNow.min, dFrom.min) < 0 ? valueWidth : 0), right = W - (Math.max(dNow.max, dFrom.max) > 0 ? valueWidth : 0);
  const x = (value: number) => left + (value - domain.min) / (domain.max - domain.min) * (right - left);
  const zeroX = x(0);
  const barHeight = Math.min(48, rowHeight * 0.74 / perItem);
  const valueFont = Math.floor(Math.min(fontSize, barHeight * 0.9 + 6));
  const color = (item: KaisetsuBars["items"][number], s: number) =>
    seriesColor(names.length ? bars.seriesColors?.[s] ?? s : item.color ?? 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={bars.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{bars.heading}</title>
      {names.map((name, s) => {
        const at = labelWidth + s * 300;
        return (
          <g key={`legend-${s}`}>
            <rect x={at} y={12} width={24} height={24} fill={seriesColor(bars.seriesColors?.[s] ?? s)} rx={3} />
            <text x={at + 34} y={32} fontSize={26} {...text}>{name}</text>
          </g>
        );
      })}
      <line x1={zeroX} x2={zeroX} y1={top} y2={bottom} stroke={t.boardInk} strokeWidth={2} />
      {bars.items.map((item, i) => {
        const rowTop = top + rowHeight * i;
        const groupTop = rowTop + (rowHeight - barHeight * perItem) / 2;
        const weight = item.highlight ? 700 : 400;
        const was = from?.items.find(f => f.label === item.label);
        // 上の項目から順に伸ばす。前の板から続くときは、少しずつずらして前の値から伸び縮みさせる
        const grow = from ? revealProgress(frame, i, 0.7, 0.12) : revealProgress(frame, i);
        return (
          <g key={i} fontWeight={weight}>
            <text x={labelWidth - 20} y={rowTop + rowHeight / 2 + fontSize * 0.36} textAnchor="end" fontSize={fontSize} {...text}>{item.label}</text>
            {item.values.map((value, s) => {
              const start = was?.values[s] ?? 0;
              const now = start + (value - start) * grow;
              const y0 = groupTop + barHeight * s;
              const end = x(now);
              const negative = now < 0;
              const shown = was ? label(Number(now.toFixed(decimals))) : countUp(value, grow, label);
              return (
                <g key={s}>
                  <rect x={Math.min(end, zeroX)} y={y0 + 2} width={Math.abs(end - zeroX)} height={barHeight - 4}
                    fill={color(item, s)} rx={3}
                    stroke={item.highlight ? t.boardInk : "none"} strokeWidth={3} />
                  <text x={negative ? end - 10 : end + 10} y={y0 + barHeight / 2 + valueFont * 0.36} textAnchor={negative ? "end" : "start"}
                    fontSize={valueFont} {...text} fill={color(item, s)} fontWeight={700}
                    style={{ fontVariantNumeric: "tabular-nums", ...(was ? {} : countStyle(grow)) }}>{grow >= 1 ? label(value) : shown}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {bars.note && <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={fitFont(bars.note, 20, W - 20)} fill={t.boardMute} fontFamily={fontFamily.jp}>{bars.note}</text>}
    </svg>
  );
};
