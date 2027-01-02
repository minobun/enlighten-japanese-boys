// 年表の板(type "timeline")の配置計算。描画(TimelineBoard.tsx)と検証(schema.ts)の両方で使うので、
// remotion や zod に頼らない計算だけを置く。座標は板の SVG(1100x420)の中。
export type TimelineEventInput = { lane: number; year: number; text: string; highlight?: boolean };

export const TIMELINE = {
  width: 1100,
  height: 420,
  left: 200, // 行の名前(会社名など)を書く幅
  right: 1070,
  axisHeight: 48, // 下の年の目盛り
  top: 6,
  fontSize: 24, // できごとの文字
  rowGap: 30, // 文字を上へずらすときの1段の高さ
  maxRows: 3, // 1本の行で文字を積める段数。足りなければ検証で止める
  labelGap: 12, // 横に並ぶ文字どうしの最小のすき間
};

// 全角を1、半角を0.6とした文字幅
export const timelineColumns = (text: string): number =>
  Array.from(text).reduce((sum, ch) => sum + (/[\x20-\x7e]/.test(ch) ? 0.6 : 1), 0);

// できごとに出す文字。年を頭に付ける(例: "1972 ヘーベルハウス")
export const timelineLabel = (event: { year: number; text: string }): string => `${event.year} ${event.text}`;

// 横軸の範囲。いちばん古い年と新しい年の少し外側を、10年単位に広げる
export const timelineRange = (events: { year: number }[]): { from: number; to: number } => {
  const years = events.map(e => e.year);
  const from = Math.floor((Math.min(...years) - 3) / 10) * 10;
  const to = Math.max(from + 10, Math.ceil((Math.max(...years) + 3) / 10) * 10);
  return { from, to };
};

// 目盛りは10・20・25・50年のうち、8本以下に収まる最小の刻み
export const timelineTicks = (range: { from: number; to: number }): number[] => {
  const span = range.to - range.from;
  const step = [10, 20, 25, 50, 100].find(s => span / s <= 8) ?? 100;
  const ticks: number[] = [];
  for (let y = Math.ceil(range.from / step) * step; y <= range.to; y += step) ticks.push(y);
  return ticks;
};

export const timelineX = (year: number, range: { from: number; to: number }): number =>
  TIMELINE.left + (year - range.from) / (range.to - range.from) * (TIMELINE.right - TIMELINE.left);

// 行ごとの線の高さ(y)。行は上から lanes の順
export const timelineLaneY = (lane: number, laneCount: number): number => {
  const bandTop = TIMELINE.top, bandBottom = TIMELINE.height - TIMELINE.axisHeight;
  const band = (bandBottom - bandTop) / laneCount;
  return bandTop + band * (lane + 1) - 24;
};

export type TimelinePlacedEvent = TimelineEventInput & {
  index: number; // events の中の番号
  order: number; // 出す順(年の順、同じ年は lanes の上から)
  x: number; // 点の位置
  labelX: number; // 文字の真ん中(板からはみ出さないよう寄せたもの)
  labelWidth: number;
  row: number; // 文字の段(0 が線のすぐ上)。積めなかったときは -1
};

// 文字が横に重ならないよう、1本の行の中で年の順に、空いているいちばん低い段へ置く
export const layoutTimeline = (events: TimelineEventInput[], range = timelineRange(events)): TimelinePlacedEvent[] => {
  const { fontSize, labelGap, maxRows, left, right } = TIMELINE;
  const ordered = events.map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.year - b.event.year || a.event.lane - b.event.lane || a.index - b.index);
  const orderOf = new Map(ordered.map((o, order) => [o.index, order]));
  const rowEnds = new Map<number, number[]>();
  const placed = new Map<number, TimelinePlacedEvent>();
  for (const { event, index } of ordered) {
    const x = timelineX(event.year, range);
    const labelWidth = timelineColumns(timelineLabel(event)) * fontSize + 8;
    const labelX = Math.min(right - labelWidth / 2, Math.max(left + labelWidth / 2, x));
    const ends = rowEnds.get(event.lane) ?? Array.from({ length: maxRows }, () => -Infinity);
    const start = labelX - labelWidth / 2;
    const row = ends.findIndex(end => end + labelGap <= start);
    if (row >= 0) ends[row] = labelX + labelWidth / 2;
    rowEnds.set(event.lane, ends);
    placed.set(index, { ...event, index, order: orderOf.get(index)!, x, labelX, labelWidth, row });
  }
  return events.map((_, index) => placed.get(index)!);
};

// 前の板と同じできごと(同じ行の名前・年・文字)か。続けて見せるとき、前からあるものは描き直さない
export const sameTimelineEvent = (a: TimelineEventInput, b: TimelineEventInput, laneLabel: (lane: number) => string, prevLaneLabel: (lane: number) => string): boolean =>
  a.year === b.year && a.text === b.text && laneLabel(a.lane) === prevLaneLabel(b.lane);
