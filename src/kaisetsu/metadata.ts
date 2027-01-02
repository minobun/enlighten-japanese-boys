import { getAudioDurationInSeconds } from "@remotion/media-utils";
import type { CalculateMetadataFunction } from "remotion";
import { getStaticFiles, staticFile } from "remotion";
import { FPS } from "../metadata";
import { kaisetsuLineKey } from "./narration";
import type { Kaisetsu, KaisetsuBoard } from "./schema";

// 解説の尺は wav の実長から決める(docs/spec.md §16)。フレーム数は書かない
export const KAISETSU_LINE_GAP_SEC = 0.25; // 掛け合いのテンポを保つ行間
export const KAISETSU_CHAPTER_GAP_SEC = 0.8; // 章の切り替え
const END_PADDING_SEC = 1.0;
const FALLBACK_LINE_SEC = 2.0;

export type KaisetsuLineLayout = { key: string; from: number; durationInFrames: number };
export type KaisetsuBeatLayout = { from: number; durationInFrames: number; lines: KaisetsuLineLayout[] };
export type KaisetsuChapterLayout = { from: number; durationInFrames: number; beats: KaisetsuBeatLayout[] };
export type KaisetsuLayout = { durationInFrames: number; chapters: KaisetsuChapterLayout[] };

// 表・グラフで、強調(表の highlightRow、棒や円の highlight)だけがちがう板なら true。
// そのときは板をフェードし直さず、グラフも描き直さずに強調だけを替える
const CONTINUING_TYPES = new Set(["table", "chart", "pie", "bars", "timeline"]);
export const sameBoardExceptHighlight = (a: KaisetsuBoard, b: KaisetsuBoard): boolean => {
  if (a.type !== b.type || !CONTINUING_TYPES.has(a.type)) return false;
  const strip = (board: KaisetsuBoard) => JSON.stringify(board, (key, value) => key === "highlight" || key === "highlightRow" ? undefined : value);
  return strip(a) === strip(b);
};

// 前の板から形を変えてつなげられる組み合わせ(折れ線どうし、棒の本数が同じ横棒どうし、行の名前が同じ年表どうし)。
// このときは板をフェードし直さず、同じ名前の線や項目を前の値から次の値へ動かす
export const canMorphBoards = (a: KaisetsuBoard, b: KaisetsuBoard): boolean =>
  (a.type === "chart" && b.type === "chart" && a.kind === "line" && b.kind === "line") ||
  (a.type === "bars" && b.type === "bars" && (a.series?.length ?? 1) === (b.series?.length ?? 1)) ||
  (a.type === "timeline" && b.type === "timeline" && a.lanes.map(l => l.label).join("\n") === b.lanes.map(l => l.label).join("\n"));

// 同じ話者の台詞が続くとき(前の区切りの最後の行も含む)は true。
// 字幕の枠を台詞ごとにフェードし直すと、同じ人が話し続けているのに枠が跳ねて見えるため、
// 話者が変わるときだけフェードさせる判定に使う。章の最初の行は必ず false。
export const kaisetsuCaptionContinues = (k: Kaisetsu, c: number, b: number, l: number): boolean => {
  const beats = k.chapters[c].beats;
  const line = beats[b].lines[l];
  const prevBeat = b > 0 ? beats[b - 1].lines : [];
  const prev = l > 0 ? beats[b].lines[l - 1] : prevBeat[prevBeat.length - 1];
  return prev !== undefined && prev.who === line.who;
};

// from は、行は区切りの先頭から、区切りは章の先頭から、章は動画の先頭からの相対フレーム
export const buildKaisetsuLayout = (k: Kaisetsu, secondsOf: (key: string) => number, fps: number): KaisetsuLayout => {
  let chapterFrom = 0;
  const chapters = k.chapters.map((chapter, c) => {
    let beatFrom = 0;
    const beats = chapter.beats.map((beat, b) => {
      let lineFrom = 0;
      const lines = beat.lines.map((_, l) => {
        const key = kaisetsuLineKey(c, b, l);
        const durationInFrames = Math.ceil((secondsOf(key) + (k.lineGapSec ?? KAISETSU_LINE_GAP_SEC)) * fps);
        const layout = { key, from: lineFrom, durationInFrames };
        lineFrom += durationInFrames;
        return layout;
      });
      const layout = { from: beatFrom, durationInFrames: lineFrom, lines };
      beatFrom += lineFrom;
      return layout;
    });
    const last = c === k.chapters.length - 1;
    const durationInFrames = beatFrom + Math.ceil((last ? END_PADDING_SEC : (k.chapterGapSec ?? KAISETSU_CHAPTER_GAP_SEC)) * fps);
    const layout = { from: chapterFrom, durationInFrames, beats };
    chapterFrom += durationInFrames;
    return layout;
  });
  return { durationInFrames: Math.max(chapterFrom, 1), chapters };
};

// 全体フレームから現在の台詞を解決。章・beatのSequenceに立ち絵を置かない。
export const activeKaisetsuLine = (k: Kaisetsu, layout: KaisetsuLayout, frame: number) => {
  for (const [c, chapter] of layout.chapters.entries()) {
    const chapterFrame = frame - chapter.from;
    if (chapterFrame < 0 || chapterFrame >= chapter.durationInFrames) continue;
    for (const [b, beat] of chapter.beats.entries()) {
      const beatFrame = chapterFrame - beat.from;
      if (beatFrame < 0 || beatFrame >= beat.durationInFrames) continue;
      const l = beat.lines.findIndex(line =>
        beatFrame >= line.from && beatFrame < line.from + line.durationInFrames);
      return l < 0 ? undefined : k.chapters[c].beats[b].lines[l];
    }
    return undefined;
  }
  return undefined;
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

// 台詞を分割せずに板の文字と絵を同時に切り替える。時刻は元の beat の先頭基準。
export const boardAtFrame = (board: KaisetsuBoard, layout: KaisetsuBeatLayout, frame: number, fps: number): KaisetsuBoard => {
  if ((board.type !== "points" && board.type !== "big") || !board.steps) return board;
  let active = board;
  for (const step of board.steps) {
    const line = layout.lines[step.line - 1];
    const offset = Math.round(step.offsetSec * fps);
    if (frame < line.from + offset) break;
    if (offset >= line.durationInFrames) continue;
    if (board.type === "big" && "text" in step) {
      // 文字だけの切り替えでは、直前の絵と進行中の強調を維持する。
      active = { ...board, text: step.text, illustration: step.illustration ?? active.illustration };
    } else if (board.type === "points" && "items" in step) {
      active = { ...board, heading: step.heading, items: step.items, illustration: step.illustration };
    }
  }
  return active;
};
