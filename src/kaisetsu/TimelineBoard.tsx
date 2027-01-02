import type { KaisetsuTimeline } from "./schema";
import { fontFamily, kaisetsu as t } from "../theme";
import { revealProgress } from "./ChartBoard";
import { layoutTimeline, sameTimelineEvent, TIMELINE, timelineLabel, timelineLaneY, timelineRange, timelineTicks, timelineX } from "./timeline";

// 年表の板(docs/spec.md §16.7)。行(会社など)を上から並べ、できごとを年の位置に点と「年 文字」で出す。
// 板が出たら、年の順に1つずつ点と文字を出し、行の線を左から伸ばす。frame を渡さないときは出し終わった形。
// 前の板も同じ行の年表なら、前からあるできごとはそのまま残し、横軸の範囲を伸び縮みさせてから、新しいできごとだけを順に出す
const EVENT_SEC = 0.5; // 1つのできごとが出きるまで
const EVENT_STAGGER_SEC = 0.5; // 次のできごとが出始めるまで
const MORPH_SEC = 0.9;
const smooth = (x: number) => x * x * (3 - 2 * x);

export const TimelineBoard: React.FC<{ timeline: KaisetsuTimeline; frame?: number; from?: KaisetsuTimeline }> = ({ timeline, frame, from }) => {
  const { width: W, height: H, left, right, fontSize, rowGap, axisHeight } = TIMELINE;
  const laneLabel = (lane: number) => timeline.lanes[lane]?.label ?? "";
  const prevLabel = (lane: number) => from?.lanes[lane]?.label ?? "";
  const rNow = timelineRange(timeline.events);
  const rFrom = from ? timelineRange(from.events) : rNow;
  const m = from ? revealProgress(frame, 0, MORPH_SEC, 0) : 1;
  const range = { from: rFrom.from + (rNow.from - rFrom.from) * m, to: rFrom.to + (rNow.to - rFrom.to) * m };
  // 文字の段は、描き終わった形(今の板の範囲)で決める。動いている間は点の位置だけを今の範囲で描く
  const placed = layoutTimeline(timeline.events, rNow);
  const placedFrom = from ? layoutTimeline(from.events, rFrom) : [];
  // 前の板にもあったできごとの、前の板での置き場所(段と文字の位置)。範囲が動く間に、そこから今の置き場所へ動かす
  const oldOf = (i: number) => placedFrom.find(old => sameTimelineEvent(timeline.events[i], old, laneLabel, prevLabel));
  const isOld = (i: number) => oldOf(i) !== undefined;
  // 新しいできごとだけ、年の順に番号を振って順に出す(前の板から続くときは、範囲が動き終わってから)
  const fresh = placed.filter(p => !isOld(p.index)).sort((a, b) => a.order - b.order);
  const start = from ? 1 : 0;
  const progressOf = (i: number) => {
    if (isOld(i)) return 1;
    return revealProgress(frame, start + fresh.findIndex(p => p.index === i), EVENT_SEC, EVENT_STAGGER_SEC);
  };
  const laneColor = (lane: number) => t.chart.palette[(timeline.lanes[lane]?.color ?? lane) % t.chart.palette.length];
  const text = { fontFamily: fontFamily.jp, fill: t.boardInk };
  const halo = { stroke: t.board, strokeWidth: 7, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };
  const axisY = H - axisHeight + 6;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={timeline.heading} style={{ width: "100%", flex: "1 1 0", minHeight: 0 }}>
      <title>{timeline.heading}</title>
      {timelineTicks(rNow).filter(year => year >= range.from && year <= range.to).map(year => (
        <g key={`tick-${year}`}>
          <line x1={timelineX(year, range)} x2={timelineX(year, range)} y1={TIMELINE.top} y2={axisY} stroke={t.chart.grid} strokeWidth={1.5} />
          <text x={timelineX(year, range)} y={axisY + 32} textAnchor="middle" fontSize={fontSize * 0.92} {...text}>{year}</text>
        </g>
      ))}
      <line x1={left} x2={right} y1={axisY} y2={axisY} stroke={t.boardInk} strokeWidth={2} />
      {timeline.lanes.map((lane, l) => {
        const y = timelineLaneY(l, timeline.lanes.length);
        const mine = placed.filter(p => p.lane === l).sort((a, b) => a.year - b.year);
        // 行の線は、最初のできごとから、出ているできごとの年まで左から伸ばす
        let reach = mine[0]?.year ?? range.from;
        let prev = reach;
        for (const p of mine) {
          const k = progressOf(p.index);
          if (k > 0) reach = Math.max(reach, prev + (p.year - prev) * Math.min(1, k * 1.5));
          prev = p.year;
        }
        const first = mine[0]?.year;
        return (
          <g key={`lane-${l}`}>
            <line x1={left} x2={right} y1={y} y2={y} stroke={t.chart.grid} strokeWidth={4} strokeLinecap="round" />
            {first !== undefined && progressOf(mine[0].index) > 0 && (
              <line x1={timelineX(first, range)} x2={timelineX(reach, range)} y1={y} y2={y} stroke={laneColor(l)} strokeWidth={6} strokeLinecap="round" />
            )}
            <text x={left - 24} y={y + 9} textAnchor="end" fontSize={24} fontWeight={700} {...text} fill={laneColor(l)}>{lane.label}</text>
          </g>
        );
      })}
      {placed.map(p => {
        const k = progressOf(p.index);
        if (k <= 0) return null;
        const y = timelineLaneY(p.lane, timeline.lanes.length);
        const x = timelineX(p.year, range);
        // 文字の位置も、点と同じだけ横に動かす(描き終わった形では placed の位置になる)。
        // 前の板からあるできごとは、段と文字の位置を前の置き場所から今の置き場所へ動かす
        const old = oldOf(p.index);
        const row = old ? Math.max(0, old.row) + (Math.max(0, p.row) - Math.max(0, old.row)) * m : Math.max(0, p.row);
        const labelX = old ? timelineX(old.year, range) + (old.labelX - old.x) + ((p.labelX - p.x) - (old.labelX - old.x)) * m : p.labelX + (x - p.x);
        const baseline = y - 20 - row * rowGap;
        const shown = Math.max(0, Math.min(1, (k - 0.3) / 0.7));
        const c = laneColor(p.lane);
        const [year, ...rest] = timelineLabel(p).split(" ");
        return (
          <g key={`event-${p.index}`}>
            {row > 0.01 && <line x1={x} x2={x} y1={y - 8} y2={baseline + 6} stroke={c} strokeWidth={2} opacity={shown} />}
            <circle cx={x} cy={y} r={(p.highlight ? 11 : 8) * smooth(Math.min(1, k * 1.4))} fill={c} />
            {p.highlight && <circle cx={x} cy={y} r={17} fill="none" stroke={c} strokeWidth={4} opacity={shown} />}
            <text x={labelX} y={baseline} textAnchor="middle" fontSize={fontSize} fontWeight={p.highlight ? 700 : 400} {...text} {...halo}
              style={{ opacity: shown, transform: `translateY(${(1 - shown) * 4}px)` }}>
              <tspan fill={c} fontWeight={700}>{year}</tspan> {rest.join(" ")}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
