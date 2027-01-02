import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "./fixtures/kaisetsu-dummy.json";
import { activeKaisetsuLine, buildKaisetsuLayout, kaisetsuCaptionContinues } from "../src/kaisetsu/metadata";
import { loadKaisetsu } from "../src/kaisetsu/schema";
import { kaisetsuNarrationLines } from "../src/kaisetsu/narration";

const sample = {
  ...raw,
  chapters: [
    { title: "1", beats: [
      { lines: [{ who: "zunda", text: "一重", speechText: "ひとえ" }] },
      { lines: [{ who: "metan", text: "二重" }] },
    ] },
    { title: "2", beats: [{ lines: [{ who: "zunda", text: "次" }] }] },
  ],
};
test("active speaker switches at beats, is absent during chapter/end gaps", () => {
  const k = loadKaisetsu(sample);
  const l = buildKaisetsuLayout(k, () => 1, 30);
  const beat2 = l.chapters[0].beats[1].from;
  const endBeat2 = beat2 + l.chapters[0].beats[1].durationInFrames;
  const nextChapter = l.chapters[1].from;
  for (const [frame, who] of [
    [0, "zunda"], [beat2 - 1, "zunda"], [beat2, "metan"],
    [endBeat2 - 1, "metan"], [endBeat2, undefined], [nextChapter - 1, undefined],
    [nextChapter, "zunda"], [l.durationInFrames - 1, undefined],
  ] as const) {
    assert.equal(activeKaisetsuLine(k, l, frame)?.who, who, String(frame));
  }
});
test("speechText changes synthesis only, preserving the subtitle and stable key", () => {
  const k = loadKaisetsu(sample);
  assert.equal(k.chapters[0].beats[0].lines[0].text, "一重");
  assert.deepEqual(kaisetsuNarrationLines(k).map(x => [x.key, x.text]), [
    ["c1_b1_1", "ひとえ"], ["c1_b2_1", "二重"], ["c2_b1_1", "次"],
  ]);
});
test("per-episode tempo optional; old values stable and zero is accepted", () => {
  const k = loadKaisetsu(sample);
  const old = buildKaisetsuLayout(k, () => 1, 30);
  const faster = buildKaisetsuLayout(loadKaisetsu({ ...sample, lineGapSec: .1, chapterGapSec: .4 }), () => 1, 30);
  assert.equal(old.durationInFrames, 3 * 38 + 24 + 30);
  assert.equal(faster.durationInFrames, 3 * 33 + 12 + 30);
  assert.equal(buildKaisetsuLayout(loadKaisetsu({ ...sample, lineGapSec: 0, chapterGapSec: 0 }), () => 1, 30).durationInFrames, 120);
  assert.throws(() => loadKaisetsu({ ...sample, lineGapSec: -1 }));
});
test("caption panel re-fades only when the speaker changes, across beats but not chapters", () => {
  const k = loadKaisetsu({
    ...raw,
    chapters: [
      { title: "1", beats: [
        { lines: [{ who: "zunda", text: "あ" }, { who: "zunda", text: "い" }, { who: "metan", text: "う" }] },
        { lines: [{ who: "metan", text: "え" }, { who: "zunda", text: "お" }] },
      ] },
      { title: "2", beats: [{ lines: [{ who: "zunda", text: "か" }] }] },
    ],
  });
  assert.deepEqual(
    [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 0], [0, 1, 1], [1, 0, 0]].map(([c, b, l]) => kaisetsuCaptionContinues(k, c, b, l)),
    [false, true, false, true, false, false],
  );
});
