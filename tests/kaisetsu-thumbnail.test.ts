import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "./fixtures/kaisetsu-dummy.json";
import { loadKaisetsu } from "../src/kaisetsu/schema";
import { fitThumbnailText } from "../src/kaisetsu/thumbnail-text";

test("thumbnail は任意で、無い台本もそのまま読める", () => {
  const { thumbnail: _thumbnail, ...without } = raw;
  assert.equal(loadKaisetsu(without).thumbnail, undefined);
  assert.deepEqual(loadKaisetsu(raw).thumbnail, raw.thumbnail);
});

test("行数・文字数・知らない項目は検証で止める", () => {
  for (const thumbnail of [
    { lines: [] },
    { lines: ["一", "二", "三"] },
    { lines: ["あ".repeat(11)] },
    { lines: ["一"], reply: "あ".repeat(11) },
    { lines: ["一"], band: "あ".repeat(17) },
    { lines: ["一"], title: "x" },
  ]) {
    assert.throws(() => loadKaisetsu({ ...raw, thumbnail }), /仕様と合わない/);
  }
});

test("短い文は上限の大きさ、長い文は幅に収まる大きさにする", () => {
  assert.equal(fitThumbnailText("一言", 200, 860), 200);
  assert.equal(fitThumbnailText("あ".repeat(10), 200, 860), 86);
  assert.ok(fitThumbnailText("50%", 200, 300) > fitThumbnailText("五割だ", 200, 300));
});
