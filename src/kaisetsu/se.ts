import type { SeCues } from "../se";
import type { Kaisetsu } from "./schema";
import type { KaisetsuLayout } from "./metadata";

// SE は音声長をもとに決まる章・区切り・台詞開始フレームへ追従する。
// 指定された箇所のみ鳴らし、同一フレームの同じ音は重複再生しない。
export const buildKaisetsuSeCues = (k: Kaisetsu, layout: KaisetsuLayout): SeCues => {
  const frames = {
    stamp: new Set<number>(),
    switch: new Set<number>(),
    page: new Set<number>(),
  };
  k.chapters.forEach((chapter, c) => {
    const ch = layout.chapters[c];
    chapter.beats.forEach((beat, b) => {
      const bl = ch.beats[b];
      const from = ch.from + bl.from;
      if (beat.se) frames[beat.se].add(from);
      beat.lines.forEach((line, l) => {
        if (line.se) frames[line.se].add(from + bl.lines[l].from);
      });
    });
  });
  return {
    stamp: [...frames.stamp].sort((a, b) => a - b),
    signSwitch: [...frames.switch].sort((a, b) => a - b),
    page: [...frames.page].sort((a, b) => a - b),
  };
};
