import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "./fixtures/kaisetsu-dummy.json";
import { loadKaisetsu, kaisetsuCitationReferences, citationScreenUrl, type KaisetsuBars, type KaisetsuChart, type KaisetsuPie, type KaisetsuTimeline } from "../src/kaisetsu/schema";
import { layoutTimeline, sameTimelineEvent, timelineLabel, timelineRange, timelineTicks } from "../src/kaisetsu/timeline";
import { barDecimals, barsDomain, chartAxis, chartDomain, fitFont, chartLines, clipLine, countUp, formatBarValue, pieShares, revealProgress } from "../src/kaisetsu/ChartBoard";
import { buildKaisetsuDescription } from "../scripts/kaisetsu";
import { buildKaisetsuLayout, canMorphBoards, sameBoardExceptHighlight } from "../src/kaisetsu/metadata";

const longUrl = "https://example.com/ir/financial-results/2026/full-report-long-document.pdf#page=5";
const citation = { title: "架空企業の決算資料（表示テスト）", date: "2026-12-25", page: "p. 5", url: longUrl };
const table = { type: "table", heading: "架空企業のPL", unit: "百万円", columns: ["科目", "前年", "今年"], rows: [["売上高", "100", "120"], ["営業利益", "20", "18"]], highlightRow: 1, citations: [citation] };
const chart = { type: "chart", heading: "ある分布", kind: "bar", xLabel: "失敗件数", yLabel: "確率", points: [{ x: 0, y: 0.2 }, { x: 1, y: 0.4 }, { x: 3, y: 0.1 }] };
const withBoards = (boards: unknown[]) => ({ ...raw, chapters: [{ title: "学習", beats: boards.map(board => ({ board, lines: [{ who: "zunda", text: "テスト" }] })) }] });

test("表と出典が読める。出典は重複せず、長いURLも概要欄には完全に残る", () => {
  const k = loadKaisetsu({ ...withBoards([table, { ...table, heading: "比較" }]), hashtags: ["#会計", "#決算"] });
  assert.equal(k.chapters[0].beats[0].board?.type, "table");
  assert.equal(kaisetsuCitationReferences(k).length, 1);
  const desc = buildKaisetsuDescription(k);
  assert.ok(desc.includes(longUrl));
  assert.ok(desc.includes("p. 5"));
  assert.ok(desc.includes("#決算"));
  assert.ok(!desc.includes("#恋愛"));
  assert.equal(citationScreenUrl(citation), "example.com（URLは概要欄）");
  assert.equal(citationScreenUrl({ ...citation, url: "https://example.com/a" }), "https://example.com/a");
  assert.ok(buildKaisetsuDescription(loadKaisetsu(raw)).includes("#恋愛"));
});
test("表の列数・行数・強調範囲、出典URLを検証する", () => {
  for (const bad of [
    { ...table, rows: [["売上高", "100"]] },
    { ...table, highlightRow: 2 },
    { ...table, columns: ["A", "B", "C", "D", "E"] },
    { ...table, rows: Array.from({ length: 6 }, () => table.rows[0]) },
    { ...table, citations: [{ ...citation, url: "file:///tmp/a.pdf" }] },
    { ...table, citations: [{ ...citation, url: "https://user:password@example.com" }] },
    { ...table, citations: [{ ...citation, url: "https://example.com\n/x" }] },
    { ...table, citations: [citation, citation, citation] },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});
test("棒と曲線は数値軸を保ち、ゼロや負値も表示可能", () => {
  const k = loadKaisetsu(withBoards([chart, { ...chart, kind: "line", points: [{ x: -2, y: -1 }, { x: 3, y: 4 }] }]));
  const bar = k.chapters[0].beats[0].board as KaisetsuChart;
  assert.deepEqual(chartDomain(bar), { xMin: -0.5, xMax: 4, yMin: 0, yMax: 0.4, minGap: 1 });
  assert.deepEqual(chartDomain(k.chapters[0].beats[1].board as KaisetsuChart), { xMin: -2, xMax: 3, yMin: -1, yMax: 4, minGap: 5 });
  assert.equal(chartDomain({ ...bar, points: [{x:0,y:0},{x:1,y:0}] }).yMax, 1);
  assert.deepEqual(buildKaisetsuLayout(k, () => 1, 30), buildKaisetsuLayout(loadKaisetsu(withBoards([table, table])), () => 1, 30));
});
test("無効なグラフを検証し、既存のボードはそのまま受け付ける", () => {
  for (const points of [
    [{ x: 1, y: 2 }, { x: 1, y: 1 }],
    [{ x: 2, y: 1 }, { x: 0, y: 2 }],
    [{ x: 0, y: Infinity }, { x: 1, y: 2 }],
    Array.from({ length: 31 }, (_, x) => ({ x, y: x })),
  ]) assert.throws(() => loadKaisetsu(withBoards([{ ...chart, points }])));
  assert.equal(kaisetsuCitationReferences(loadKaisetsu(raw)).length, 0);
});

const pie = { type: "pie", heading: "売上の内訳", groups: [
  { label: "A社", slices: [{ label: "住宅", value: 3, highlight: true }, { label: "化学", value: 1 }] },
  { label: "B社", slices: [{ label: "住宅", value: 1 }, { label: "その他", value: 1 }, { label: "国際", value: 2 }] },
] };
const multi = { ...chart, kind: "line", points: undefined, series: [
  { name: "A社", points: [{ x: 2021, y: 8.6 }, { x: 2025, y: 11 }] },
  { name: "B社", dashed: true, points: [{ x: 2022, y: 4.7 }, { x: 2023, y: 5.1 }, { x: 2025, y: 7.5 }] },
] };
test("円グラフは会社ごとに並べられ、割合は値から計算する", () => {
  const k = loadKaisetsu(withBoards([pie]));
  const board = k.chapters[0].beats[0].board as KaisetsuPie;
  assert.equal(board.groups.length, 2);
  assert.deepEqual(pieShares(board.groups[0].slices), [75, 25]);
  assert.deepEqual(pieShares(board.groups[1].slices), [25, 25, 50]);
  for (const bad of [
    { ...pie, groups: [] },
    { ...pie, groups: [pie.groups[0], pie.groups[0], pie.groups[0], pie.groups[0]] },
    { ...pie, groups: [{ label: "A社", slices: [{ label: "住宅", value: 1 }] }] },
    { ...pie, groups: [{ label: "A社", slices: [{ label: "住宅", value: 0 }, { label: "化学", value: 1 }] }] },
    { ...pie, illustration: { file: "a.png", alt: "a" } },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});
test("複数の折れ線は系列ごとに x を昇順にし、軸は全系列を含む", () => {
  const k = loadKaisetsu(withBoards([multi]));
  const board = k.chapters[0].beats[0].board as KaisetsuChart;
  assert.equal(chartLines(board).length, 2);
  assert.deepEqual(chartDomain(board), { xMin: 2021, xMax: 2025, yMin: 0, yMax: 11, minGap: 1 });
  assert.equal(chartLines(loadKaisetsu(withBoards([chart])).chapters[0].beats[0].board as KaisetsuChart).length, 1);
  for (const bad of [
    { ...multi, kind: "bar" },
    { ...multi, points: chart.points },
    { ...multi, series: undefined },
    { ...multi, series: [multi.series[0]] },
    { ...multi, series: [multi.series[0], { name: "C社", points: [{ x: 2025, y: 1 }, { x: 2021, y: 2 }] }] },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});

const bars = { type: "bars", heading: "営業利益率", valueSuffix: "％", decimals: 1, items: [
  { label: "A社", values: [11], highlight: true }, { label: "B社", values: [8.1] }, { label: "C社", values: [7.5] },
] };
test("横棒グラフは項目名で並べ、値は桁をそろえて出す", () => {
  const board = loadKaisetsu(withBoards([bars])).chapters[0].beats[0].board as KaisetsuBars;
  assert.equal(board.items.length, 3);
  assert.equal(formatBarValue(11, barDecimals(board), board.valueSuffix), "11.0％");
  assert.equal(formatBarValue(-18.1, 1, "％", true), "-18.1％");
  assert.equal(formatBarValue(8.9, 1, "％", true), "+8.9％");
  assert.equal(formatBarValue(725568, 0), "725,568");
  assert.deepEqual(barsDomain({ ...board, items: [{ label: "A", values: [-3] }, { label: "B", values: [5] }] }), { min: -3, max: 5 });
  const paired = { ...bars, series: ["2025年度", "2026年度計画"], items: [{ label: "A社", values: [748, 765] }, { label: "B社", values: [189, 216] }] };
  assert.equal(barDecimals(loadKaisetsu(withBoards([{ ...paired, decimals: undefined }])).chapters[0].beats[0].board as KaisetsuBars), 0);
  for (const bad of [
    { ...bars, items: [bars.items[0]] },
    { ...paired, items: [{ label: "A社", values: [748] }, { label: "B社", values: [189, 216] }] },
    { ...bars, items: [{ label: "A社", values: [1, 2] }, { label: "B社", values: [3, 4] }] },
    { ...bars, items: [{ label: "とても長い項目の名前がここに入る", values: [1] }, { label: "B社", values: [3] }] },
    { ...bars, illustration: { file: "a.png", alt: "a" } },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});

test("グラフは板が出てから順に描き、強調だけ替わった板は描き直さない", () => {
  assert.equal(revealProgress(undefined, 3), 1);
  assert.equal(revealProgress(0, 0), 0);
  assert.equal(revealProgress(10_000, 5), 1);
  assert.ok(revealProgress(30, 0) > revealProgress(30, 1));
  assert.deepEqual(clipLine([{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 4, y: 0 }], 3), [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 3, y: 1 }]);
  assert.deepEqual(clipLine([{ x: 0, y: 5 }, { x: 2, y: 2 }], 2), [{ x: 0, y: 5 }, { x: 2, y: 2 }]);
  const moved = { ...bars, items: bars.items.map((item, i) => ({ ...item, highlight: i === 1 })) };
  const [a, b, c, d] = loadKaisetsu(withBoards([bars, moved, { ...bars, heading: "別の板" }, { ...table, highlightRow: 0 }])).chapters[0].beats.map(beat => beat.board!);
  assert.ok(sameBoardExceptHighlight(a, b));
  assert.ok(!sameBoardExceptHighlight(a, c));
  assert.ok(sameBoardExceptHighlight(d, loadKaisetsu(withBoards([table])).chapters[0].beats[0].board!));
  assert.ok(!sameBoardExceptHighlight({ type: "big", text: "a", tone: "neutral" }, { type: "big", text: "a", tone: "neutral" }));
});

test("線は1本ずつ描き、数字は数え上げ、印は折れ線の点にだけ付けられる", () => {
  assert.ok(revealProgress(45, 0, 1.4, 1.0) > revealProgress(45, 1, 1.4, 1.0));
  assert.equal(countUp(11, 1, v => formatBarValue(v, 1, "％")), "11.0％");
  assert.equal(countUp(11, 0.5, v => formatBarValue(v, 1, "％")), "5.5％");
  assert.equal(countUp(725568, 0, v => formatBarValue(v, 0)), "0");
  const marked = { ...multi, note: "区分を組み替えた年から", marks: [{ series: 1, x: 2022, text: "組替えのあと" }] };
  assert.equal((loadKaisetsu(withBoards([marked])).chapters[0].beats[0].board as KaisetsuChart).marks?.length, 1);
  for (const bad of [
    { ...marked, marks: [{ series: 1, x: 2021, text: "その年はない" }] },
    { ...marked, marks: [{ series: 5, x: 2022, text: "線がない" }] },
    { ...chart, marks: [{ x: 1, text: "棒には付けない" }] },
    { ...marked, marks: [{ series: 0, x: 2021, text: "とても長い説明の文字が入りすぎている" }] },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});

test("縦軸はきりのいい目盛りにし、折れ線だけ yMin から始められる", () => {
  const rates = { ...multi, series: [
    { name: "A社", color: 0, points: [{ x: 2021, y: 8.6 }, { x: 2025, y: 11 }] },
    { name: "B社", color: 1, points: [{ x: 2021, y: 8.9 }, { x: 2025, y: 8.1 }] },
  ] };
  assert.deepEqual(chartAxis(loadKaisetsu(withBoards([rates])).chapters[0].beats[0].board as KaisetsuChart).ticks, [0, 5, 10, 15]);
  const from4 = loadKaisetsu(withBoards([{ ...rates, yMin: 4 }])).chapters[0].beats[0].board as KaisetsuChart;
  assert.deepEqual(chartAxis(from4).ticks, [4, 6, 8, 10, 12]);
  for (const bad of [
    { ...rates, yMin: 9 },
    { ...chart, yMin: 0.1 },
    { ...rates, series: [{ ...rates.series[0], color: 9 }, rates.series[1]] },
    { ...bars, seriesColors: [0, 1] },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});
test("折れ線どうし・棒の本数が同じ横棒どうしは、前の板から形を変えてつなげる", () => {
  const [line1, line2, bar1, bar2, paired, tbl] = loadKaisetsu(withBoards([
    multi, { ...multi, heading: "別の年" }, bars, { ...bars, heading: "別の率" },
    { ...bars, series: ["前年", "今年"], items: [{ label: "A社", values: [1, 2] }, { label: "B社", values: [3, 4] }] }, table,
  ])).chapters[0].beats.map(beat => beat.board!);
  assert.ok(canMorphBoards(line1, line2));
  assert.ok(canMorphBoards(bar1, bar2));
  assert.ok(!canMorphBoards(bar1, paired));
  assert.ok(!canMorphBoards(line1, bar1));
  assert.ok(!canMorphBoards(tbl, tbl));
  assert.ok(!canMorphBoards(loadKaisetsu(withBoards([chart])).chapters[0].beats[0].board!, line1));
});

test("見出しや注は改行させず、1行に収まる大きさにする", () => {
  assert.equal(fitFont("短い見出し", 42, 1232), 42);
  assert.equal(fitFont("あ".repeat(36), 42, 1232), 34);
  assert.equal(fitFont("ABCDEFGHIJ", 30, 120), 20);
});

const timeline = { type: "timeline", heading: "3社の出発点", lanes: [{ label: "A社", color: 0 }, { label: "B社", color: 1 }], events: [
  { lane: 0, year: 1922, text: "糸の会社を創業" }, { lane: 1, year: 1955, text: "創業", highlight: true }, { lane: 0, year: 1931, text: "今の会社を設立" },
] };
test("年表は年の順に出し、近い年の文字は段をずらし、積めないほど混んだら止める", () => {
  const board = loadKaisetsu(withBoards([timeline])).chapters[0].beats[0].board as KaisetsuTimeline;
  assert.deepEqual(timelineRange(board.events), { from: 1910, to: 1960 });
  assert.deepEqual(timelineTicks({ from: 1910, to: 2030 }), [1920, 1940, 1960, 1980, 2000, 2020]);
  const placed = layoutTimeline(board.events);
  assert.deepEqual(placed.map(p => p.order), [0, 2, 1]);
  assert.equal(placed[0].row, 0);
  assert.equal(placed[2].row, 1); // 9年差で文字が重なるので1段上へ
  assert.equal(timelineLabel(board.events[1]), "1955 創業");
  for (const bad of [
    { ...timeline, events: [{ lane: 2, year: 1950, text: "行がない" }] },
    { ...timeline, events: [...timeline.events, timeline.events[0]] },
    { ...timeline, lanes: [{ label: "とても長い会社の名前" }] },
    { ...timeline, events: [1950, 1951, 1952, 1953].map(year => ({ lane: 0, year, text: "近い年のできごと" })) },
    { ...timeline, illustration: { file: "a.png", alt: "a" } },
  ]) assert.throws(() => loadKaisetsu(withBoards([bad])));
});

test("同じ行の年表を続けると形を変えてつなぎ、強調だけ替わった年表は出し直さない", () => {
  const more = { ...timeline, heading: "そのあと", events: [...timeline.events, { lane: 1, year: 1959, text: "勉強部屋" }] };
  const [a, b, c] = loadKaisetsu(withBoards([timeline, more, { ...timeline, lanes: [{ label: "C社" }, { label: "B社" }] }])).chapters[0].beats.map(beat => beat.board!);
  assert.ok(canMorphBoards(a, b));
  assert.ok(!canMorphBoards(a, c));
  const moved = { ...timeline, events: timeline.events.map(e => ({ ...e, highlight: e.lane === 0 })) };
  assert.ok(sameBoardExceptHighlight(a, loadKaisetsu(withBoards([moved])).chapters[0].beats[0].board!));
  assert.ok(sameTimelineEvent(timeline.events[0], timeline.events[0], l => ["A社", "B社"][l], l => ["A社", "B社"][l]));
  assert.ok(!sameTimelineEvent(timeline.events[0], timeline.events[0], l => ["A社", "B社"][l], l => ["C社", "B社"][l]));
});

test("minBoardHoldSec を書いた回は、板が出そろってからその秒数は次の板へ移らない", () => {
  const bars = (heading: string, values: number[]) => ({ type: "bars", heading, items: values.map((value, i) => ({ label: `社${i}`, value })) });
  const script = {
    ...raw,
    chapters: [{ title: "学習", beats: [
      { board: bars("会社全体", [11, 8, 7.5]), lines: [{ who: "zunda", text: "短い" }] },
      { board: bars("区分", [9.9, 12.3, 10.6]), lines: [{ who: "metan", text: "a" }, { who: "zunda", text: "b" }, { who: "metan", text: "c" }] },
      { board: table, lines: [{ who: "metan", text: "x" }] },
      { board: { ...table, highlightRow: 0 }, lines: [{ who: "metan", text: "y" }] },
    ] }],
  };
  const frames = (hold?: number) => buildKaisetsuLayout(loadKaisetsu({ ...script, minBoardHoldSec: hold }), () => 1, 30).chapters[0].beats;
  // 無指定なら、これまでどおり台詞の長さだけ
  assert.deepEqual(frames().map(b => b.durationInFrames), [38, 114, 38, 38]);
  const held = frames(3);
  // 横棒3本が伸びきる1.4秒＋3秒＝132フレーム。足りない分は、その板の最後の台詞のあとに無音で待つ
  assert.equal(held[0].durationInFrames, 132);
  assert.equal(held[0].lines[0].from, 0);
  // 形を変えてつなぐ板は、変わり終わってから3秒(1.14秒＋3秒)
  assert.equal(held[1].durationInFrames, 125);
  // 強調だけ替わる区切りは同じ板として数え、最後の区切りで待つ(表2行 0.7秒＋3秒)
  assert.equal(held[2].durationInFrames, 38);
  assert.equal(held[2].durationInFrames + held[3].durationInFrames, 111);
  assert.throws(() => loadKaisetsu({ ...script, minBoardHoldSec: -1 }));
});
