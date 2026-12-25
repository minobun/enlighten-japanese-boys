import { getAudioDurationInSeconds } from "@remotion/media-utils";
import type { CalculateMetadataFunction } from "remotion";
import { getStaticFiles, staticFile } from "remotion";
import { FPS } from "../metadata";
import { kaisetsuLineKey } from "./narration";
import type { Kaisetsu } from "./schema";

// 解説の尺は wav の実長から決める(docs/spec.md §16)。フレーム数は書かない
export const KAISETSU_LINE_GAP_SEC = 0.25; // 掛け合いのテンポを保つ行間
export const KAISETSU_CHAPTER_GAP_SEC = 0.8; // 章の切り替え
const END_PADDING_SEC = 1.0;
const FALLBACK_LINE_SEC = 2.0;

export type KaisetsuLineLayout = { key: string; from: number; durationInFrames: number };
export type KaisetsuBeatLayout = { from: number; durationInFrames: number; lines: KaisetsuLineLayout[] };
export type KaisetsuChapterLayout = { from: number; durationInFrames: number; beats: KaisetsuBeatLayout[] };
export type KaisetsuLayout = { durationInFrames: number; chapters: KaisetsuChapterLayout[] };

// from は、行は区切りの先頭から、区切りは章の先頭から、章は動画の先頭からの相対フレーム
export const buildKaisetsuLayout = (k: Kaisetsu, secondsOf: (key: string) => number, fps: number): KaisetsuLayout => {
  let chapterFrom = 0;
  const chapters = k.chapters.map((chapter, c) => {
    let beatFrom = 0;
    const beats = chapter.beats.map((beat, b) => {
      let lineFrom = 0;
      const lines = beat.lines.map((_, l) => {
        const key = kaisetsuLineKey(c, b, l);
        const durationInFrames = Math.ceil((secondsOf(key) + KAISETSU_LINE_GAP_SEC) * fps);
        const layout = { key, from: lineFrom, durationInFrames };
        lineFrom += durationInFrames;
        return layout;
      });
      const layout = { from: beatFrom, durationInFrames: lineFrom, lines };
      beatFrom += lineFrom;
      return layout;
    });
    const last = c === k.chapters.length - 1;
    const durationInFrames = beatFrom + Math.ceil((last ? END_PADDING_SEC : KAISETSU_CHAPTER_GAP_SEC) * fps);
    const layout = { from: chapterFrom, durationInFrames, beats };
    chapterFrom += durationInFrames;
    return layout;
  });
  return { durationInFrames: Math.max(chapterFrom, 1), chapters };
};

export type KaisetsuProps = Kaisetsu & { debugSafeArea: boolean; layout?: KaisetsuLayout };

export const calculateKaisetsuMetadata: CalculateMetadataFunction<KaisetsuProps> = async ({ props }) => {
  const names = new Set(getStaticFiles().map((f) => f.name));
  const seconds = new Map<string, number>();
  for (const [c, chapter] of props.chapters.entries()) {
    for (const [b, beat] of chapter.beats.entries()) {
      for (const l of beat.lines.keys()) {
        const key = kaisetsuLineKey(c, b, l);
        const path = `audio/${props.id}/${key}.wav`;
        seconds.set(key, names.has(path) ? await getAudioDurationInSeconds(staticFile(path)) : FALLBACK_LINE_SEC);
      }
    }
  }
  const layout = buildKaisetsuLayout(props, (key) => seconds.get(key) ?? FALLBACK_LINE_SEC, FPS);
  return { durationInFrames: layout.durationInFrames, props: { ...props, layout } };
};
