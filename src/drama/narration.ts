import type { Drama } from "./schema";

// 劇の台詞のキー命名規則(docs/spec.md §15.3)。合成・尺算出・再生が同じキーを見る。
// 3選フォーマットの src/narration.ts と同じく、規則はこのファイル1箇所に集約する
export type DramaNarrationLine = {
  key: string; // `s{場面番号}_{行番号}`。public/audio/{id}/{key}.wav に対応する
  text: string;
  speaker: number;
  speedScale?: number;
};

export const dramaLineKey = (sceneIndex: number, lineIndex: number): string =>
  `s${sceneIndex + 1}_${lineIndex + 1}`;

export const dramaNarrationLines = (drama: Drama): DramaNarrationLine[] =>
  drama.scenes.flatMap((scene, s) =>
    scene.lines.map((line, l) => {
      const member = drama.cast[line.who];
      if (member?.speaker === undefined) {
        throw new Error(`"${line.who}" に speaker が無いのだ(dramaSchema で弾かれるはず)`);
      }
      return {
        key: dramaLineKey(s, l),
        text: line.text,
        speaker: member.speaker,
        speedScale: member.speedScale,
      };
    }),
  );
