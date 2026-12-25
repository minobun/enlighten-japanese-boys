import { test } from "node:test";
import assert from "node:assert/strict";
import raw from "./fixtures/kaisetsu-dummy.json";
import { loadKaisetsu, kaisetsuCredits, kaisetsuIllustrations } from "../src/kaisetsu/schema";
import { buildKaisetsuDescription } from "../scripts/kaisetsu";
import { buildKaisetsuLayout } from "../src/kaisetsu/metadata";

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
