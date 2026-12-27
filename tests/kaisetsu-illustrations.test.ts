import { cueProgress, focusRing, highlightShape } from "../src/kaisetsu/MovingIllustration";
import { test } from "node:test";
import assert from "node:assert/strict";
import raw from "./fixtures/kaisetsu-dummy.json";
import { loadKaisetsu, kaisetsuCredits, kaisetsuIllustrations } from "../src/kaisetsu/schema";
import { buildKaisetsuDescription } from "../scripts/kaisetsu";
import { boardAtFrame, buildKaisetsuLayout } from "../src/kaisetsu/metadata";

const illustration = { file: "care/floss.png", alt: "歯間のケア", credit: "画像：テスト作者 https://example.com/", side: "left" };
const withBoards = (boards: unknown[]) => ({
  ...raw,
  chapters: [{ title: "TEST", beats: boards.map(board => ({ board, lines: [{ who: "zunda", text: "TEST" }] })) }],
});

test("画像なしの旧台本には影響せず、文字と画像を各種boardに組み合わせられる", () => {
  assert.deepEqual(kaisetsuIllustrations(loadKaisetsu(raw)), []);
  const boards = [
    { type: "title", text: "テスト" },
    { type: "quote", text: "テスト", speaker: "テスト", source: "s1" },
    { type: "big", text: "テスト", tone: "neutral" },
    { type: "points", items: ["テスト"] },
    { type: "compare", ng: "テスト", ok: "テスト" },
  ];
  const noImage = loadKaisetsu(withBoards(boards));
  const withImage = loadKaisetsu(withBoards(boards.map(board => ({ ...board, illustration }))));
  assert.equal(kaisetsuIllustrations(withImage).length, 5);
  assert.deepEqual(buildKaisetsuLayout(noImage, () => 1, 30), buildKaisetsuLayout(withImage, () => 1, 30));
});

test("画像のみの板を受け付け、クレジットは概要欄に一度だけ出す", () => {
  const k = loadKaisetsu(withBoards([
    { type: "illustration", illustration, caption: "説明" },
    { type: "big", text: "説明", tone: "neutral", illustration },
  ]));
  assert.equal(kaisetsuIllustrations(k).length, 2);
  assert.equal(kaisetsuCredits(k).filter(c => c === illustration.credit).length, 1);
  assert.ok(buildKaisetsuDescription(k).includes(illustration.credit));
});

test("画像の相対パス・形式・alt・sideを検証する", () => {
  for (const file of ["../outside.png", "care/../../x.svg", "/tmp/picture.png", "https://example.com/a.png", "x\\outside.png", "x%2fsecret.png", "folder//x.png", "x.html", "x.svg?remote=1"]) {
    assert.throws(() => loadKaisetsu(withBoards([{ type: "illustration", illustration: { ...illustration, file } }])), file);
  }
  assert.throws(() => loadKaisetsu(withBoards([{ type: "illustration" }])));
  assert.throws(() => loadKaisetsu(withBoards([{ type: "illustration", illustration: { file: "x.png", alt: "" } }])));
  assert.throws(() => loadKaisetsu(withBoards([{ type: "illustration", illustration: { ...illustration, side: "center" } }])));
});

const withMotion = (motion: unknown) => withBoards([
  { type: "illustration", illustration: { ...illustration, motion } },
]);
const dimensions = { width: 640, height: 480 };
const target = { line: 1, x: 0.25, y: 0.6 };
const after = { file: "care/after.svg", alt: "手入れ後", credit: "比較画像の作者" };

test("ズーム・赤丸・比較は単独でも使え、比較先も素材とクレジットに含む", () => {
  for (const effect of [{ zoom: { ...target, scale: 2 } }, { circle: { ...target, radius: 0.15 } }]) {
    const k = loadKaisetsu(withMotion({ ...dimensions, ...effect }));
    assert.equal(kaisetsuIllustrations(k).length, 1);
  }
  const k = loadKaisetsu(withMotion({ ...dimensions, compare: { line: 1, after } }));
  assert.deepEqual(kaisetsuIllustrations(k).map(image => image.file), [illustration.file, after.file]);
  assert.ok(kaisetsuCredits(k).includes(after.credit));
});

test("演出の台詞番号・座標・時刻・比較先のパスを検証する", () => {
  for (const effect of [
    { zoom: { ...target, scale: 2, line: 2 } },
    { zoom: { ...target, scale: 0 } },
    { circle: { ...target, radius: 0.1, x: 1.01 } },
    { circle: { ...target, radius: -1 } },
    { compare: { line: 1, after, durationSec: 0 } },
    { compare: { line: 1, after, offsetSec: -1 } },
    { compare: { line: 1, after: { ...after, file: "../outside.png" } } },
  ]) assert.throws(() => loadKaisetsu(withMotion({ ...dimensions, ...effect })));
});

test("台詞の開始フレームを起点に演出を進め、指定がなければ動かない", () => {
  const lines = [0, 90].map(from => ({ from, key: String(from), durationInFrames: 90 }));
  const cue = { line: 2, offsetSec: 0.5, durationSec: 1 };
  const at = (frame: number) => cueProgress({ lines, frame }, cue, 30);
  assert.deepEqual([at(0), at(105), at(120), at(135), at(180)], [0, 0, 0.5, 1, 1]);
  assert.equal(cueProgress({ lines, frame: 100 }, undefined, 30), 0);
});

test("points の途中で画像と説明を台詞に同期して切り替え、比較先と同様にクレジットも拾う", () => {
  const step = { line: 2, offsetSec: 0.5, heading: "仕上げ", items: ["確認"], illustration: after };
  const board = { type: "points", items: ["準備"], illustration, steps: [step] };
  const script = withBoards([board]);
  script.chapters[0].beats[0].lines.push({ who: "zunda", text: "次" });
  const k = loadKaisetsu(script);
  const layout = buildKaisetsuLayout(k, () => 1, 30).chapters[0].beats[0];
  const initial = k.chapters[0].beats[0].board!;
  const start = layout.lines[1].from + 15;
  assert.equal(boardAtFrame(initial, layout, start - 1, 30), initial);
  assert.deepEqual(boardAtFrame(initial, layout, start, 30), { ...initial, heading: step.heading, items: step.items, illustration: after });
  assert.ok(kaisetsuCredits(k).includes(after.credit));
  assert.throws(() => loadKaisetsu(withBoards([board])));
  board.steps.push(step);
  assert.throws(() => loadKaisetsu(script));
});

test("赤丸は途中で円弧を描き、終了時には破線のない円になる", () => {
  assert.equal(focusRing(20, 40, 10, 0.5).type, "path");
  const closed = focusRing(20, 40, 10, 1);
  assert.equal(closed.type, "circle");
  assert.equal(closed.props.strokeDasharray, undefined);
});

test("big の台詞中に文字と4分割画像の表示位置を切り替える", () => {
  const step = { line: 1, offsetSec: 0.5, text: "笑顔", illustration: { ...after, quadrant: "top left" } };
  const board = { type: "big", tone: "neutral", text: "確認", illustration, steps: [step] };
  const k = loadKaisetsu(withBoards([board]));
  const layout = buildKaisetsuLayout(k, () => 2, 30).chapters[0].beats[0];
  const initial = k.chapters[0].beats[0].board!;
  assert.equal(boardAtFrame(initial, layout, 14, 30), initial);
  assert.deepEqual(boardAtFrame(initial, layout, 15, 30), { ...initial, text: step.text, illustration: step.illustration });
  assert.ok(kaisetsuCredits(k).includes(after.credit));
  step.illustration.quadrant = "center";
  assert.throws(() => loadKaisetsu(withBoards([board])));
});

test("帯・楕円・ぼかしは元画像の縦横比と台詞の指定を使う", () => {
  const mark = { ...target, rx: 0.2, ry: 0.05, offsetSec: 0.5, durationSec: 1 };
  for (const shape of ["band", "ellipse", "glow"] as const) {
    const highlight = { ...mark, shape };
    loadKaisetsu(withMotion({ ...dimensions, highlight }));
    const end = highlightShape(highlight, 640, 480, 1);
    assert.equal(end.type, shape === "band" ? "rect" : "ellipse");
    if (shape === "band") {
      assert.equal(highlightShape(highlight, 640, 480, 0.5).props.width, 128);
      assert.equal(end.props.height, 48);
    } else {
      assert.equal(end.props.rx, 128);
      assert.equal(end.props.ry, 24);
    }
    for (const bad of [{ line: 2 }, { rx: 0 }, { shape: "invalid" }]) {
      assert.throws(() => loadKaisetsu(withMotion({ ...dimensions, highlight: { ...highlight, ...bad } })));
    }
  }
});

test("2枚から4枚へ増やす場合も追加の素材とクレジットを検証する", () => {
  const sheet = (order: unknown[], expandSec?: number) => withBoards([{
    type: "illustration", illustration: { ...illustration, gallery: { order, expandSec } },
  }]);
  const pair = ["top left", "bottom right"];
  loadKaisetsu(sheet(pair));
  const three = [...pair, "bottom left"];
  const extra = { ...after, quadrant: "top left" };
  const k = loadKaisetsu(sheet([...three, extra], 0.4));
  assert.ok(kaisetsuCredits(k).includes(after.credit));
  assert.throws(() => loadKaisetsu(sheet(three, 0.4)));
  assert.throws(() => loadKaisetsu(sheet([...three, { ...extra, file: "../x.svg" }], 0.4)));
});

test("big の答えは2行目の先頭で表示し、文字だけの切り替えでは画像・演出・出典を維持する", () => {
  const image = { ...illustration, motion: { ...dimensions, zoom: { ...target, scale: 2 } } };
  for (const initialImage of [undefined, image]) {
    const script = withBoards([{
      type: "big", tone: "neutral", text: "問い", illustration: initialImage,
      citations: [{ title: "参考資料", url: "https://example.com/" }],
      steps: [{ line: 2, offsetSec: 0, text: "答え" }],
    }]);
    script.chapters[0].beats[0].lines.push({ who: "metan", text: "次" });
    const k = loadKaisetsu(script);
    const layout = buildKaisetsuLayout(k, () => 1.5, 30).chapters[0].beats[0];
    const initial = k.chapters[0].beats[0].board!;
    const start = layout.lines[1].from;
    assert.equal(boardAtFrame(initial, layout, start - 1, 30), initial);
    assert.deepEqual(boardAtFrame(initial, layout, start, 30), { ...initial, text: "答え" });
    assert.equal(kaisetsuIllustrations(k).length, initialImage ? 1 : 0);
  }
});
