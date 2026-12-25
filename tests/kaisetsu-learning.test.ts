import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "./fixtures/kaisetsu-dummy.json";
import { loadKaisetsu, kaisetsuCitationReferences, citationScreenUrl, type KaisetsuChart } from "../src/kaisetsu/schema";
import { chartDomain } from "../src/kaisetsu/ChartBoard";
import { buildKaisetsuDescription } from "../scripts/kaisetsu";
import { buildKaisetsuLayout } from "../src/kaisetsu/metadata";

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
