import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "./fixtures/kaisetsu-dummy.json";
import { buildKaisetsuLayout } from "../src/kaisetsu/metadata";
import { buildKaisetsuSeCues } from "../src/kaisetsu/se";
import { loadKaisetsu } from "../src/kaisetsu/schema";
import { buildKaisetsuDescription } from "../scripts/kaisetsu";

test("既存台本は無指定なら音声のみ、概要欄も従来どおり", () => {
  const k = loadKaisetsu(raw);
  const layout = buildKaisetsuLayout(k, () => 1, 30);
  assert.equal(k.bgm, undefined);
  assert.deepEqual(buildKaisetsuSeCues(k, layout), { stamp: [], signSwitch: [], page: [] });
  assert.match(buildKaisetsuDescription(k), /VOICEVOX:ずんだもん/);
});

test("beat と line の SE は音声長・章開始に追従し、同じ位置の同じ音を重複させない", () => {
  const k = loadKaisetsu({
    ...raw,
    bgm: { file: "main.mp3" },
    seVolume: 0.18,
    chapters: [
      { title: "intro", beats: [
        { se: "stamp", lines: [{ who: "zunda", text: "test", se: "stamp" }, { who: "metan", text: "test", se: "switch" }] },
        { se: "page", lines: [{ who: "zunda", text: "test" }] },
      ] },
      { title: "next", beats: [{ se: "stamp", lines: [{ who: "metan", text: "test" }] }] },
    ],
  });
  assert.equal(k.bgm?.volume, 0.08);
  for (const length of [1, 2.5]) {
    const layout = buildKaisetsuLayout(k, () => length, 30);
    assert.deepEqual(buildKaisetsuSeCues(k, layout), {
      stamp: [0, layout.chapters[1].from],
      signSwitch: [layout.chapters[0].beats[0].lines[1].from],
      page: [layout.chapters[0].beats[1].from],
    });
  }
});

test("音源ファイル名・音量・SE名を検証し、概要欄へ任意情報を残す", () => {
  for (const bgm of [{ file: "../bad.mp3" }, { file: "https://bad.example/main.mp3" }, { file: "main.mp3", volume: 1.1 }]) {
    assert.throws(() => loadKaisetsu({ ...raw, bgm }));
  }
  assert.throws(() => loadKaisetsu({ ...raw, seVolume: -1 }));
  assert.throws(() => loadKaisetsu({ ...raw, chapters: [{ title: "bad", beats: [{ se: "unknown", lines: [{ who: "zunda", text: "x" }] }] }] }));
  const k = loadKaisetsu({ ...raw, descriptionNotes: ["製品案内（テスト）", "https://example.com/"], credits: ["音源クレジット（テスト）"] });
  const desc = buildKaisetsuDescription(k, [0]);
  for (const s of ["0:00", "製品案内（テスト）", "https://example.com/", "音源クレジット（テスト）", "VOICEVOX:四国めたん"]) {
    assert.ok(desc.includes(s), s);
  }
});
