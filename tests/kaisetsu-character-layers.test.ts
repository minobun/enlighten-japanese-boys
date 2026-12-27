import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCharacterImageLayers } from "../src/kaisetsu/character-layers";

test("閉口・開口で同じパスと順序を保ち、透明度だけ変わる", () => {
  const closed = buildCharacterImageLayers("body.png", "close.png", "open.png", false);
  const open = buildCharacterImageLayers("body.png", "close.png", "open.png", true);
  assert.deepEqual(closed.map((x) => x.path), open.map((x) => x.path));
  assert.deepEqual(closed.map((x) => x.visible), [true, true, false]);
  assert.deepEqual(open.map((x) => x.visible), [true, false, true]);
});

test("一枚絵・片方の素材なし・同一素材でも非表示フレームを作らない", () => {
  for (const state of [true, false]) {
    assert.deepEqual(buildCharacterImageLayers(undefined, undefined, "open.png", state), [{ path: "open.png", visible: true }]);
    assert.deepEqual(buildCharacterImageLayers(undefined, "close.png", undefined, state), [{ path: "close.png", visible: true }]);
    assert.deepEqual(buildCharacterImageLayers(undefined, "face.png", "face.png", state), [{ path: "face.png", visible: true }]);
  }
});

test("素材なしの場合のみ図形にフォールバックする", () => {
  assert.deepEqual(buildCharacterImageLayers(undefined, undefined, undefined, false), []);
  assert.deepEqual(buildCharacterImageLayers("body.png", undefined, undefined, true), [{ path: "body.png", visible: true }]);
});
