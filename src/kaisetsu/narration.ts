import type { Kaisetsu } from "./schema";

// 解説の台詞のキー命名規則(docs/spec.md §16)。合成・尺算出・再生が同じキーを見る
export type KaisetsuNarrationLine = {
  key: string; // `c{章}_b{区切り}_{行}`。public/audio/{id}/{key}.wav に対応する
  text: string;
  speaker: number;
  speedScale?: number;
  prePhonemeLength?: number;
};

export const kaisetsuLineKey = (c: number, b: number, l: number): string => `c${c + 1}_b${b + 1}_${l + 1}`;

export const kaisetsuNarrationLines = (k: Kaisetsu): KaisetsuNarrationLine[] =>
  k.chapters.flatMap((chapter, c) =>
    chapter.beats.flatMap((beat, b) =>
      beat.lines.map((line, l) => {
        const member = k.cast[line.who];
        return { key: kaisetsuLineKey(c, b, l), text: line.speechText ?? line.text, speaker: member.speaker, speedScale: member.speedScale, prePhonemeLength: member.prePhonemeLength };
      }),
    ),
  );
