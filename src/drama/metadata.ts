// 劇フォーマットの尺の自動算出(docs/spec.md §15.3 / §8)。フレーム数はハードコードしない。
// 各台詞の wav 実長 + 行間パディングを積み、場面の切り替えにシーン間パディングを足す。

import { getAudioDurationInSeconds } from "@remotion/media-utils";
import type { CalculateMetadataFunction } from "remotion";
import { staticFile } from "remotion";
import type { LineLayout } from "../metadata";
import { FALLBACK_LINE_SEC, FPS, LINE_PADDING_SEC, SCENE_PADDING_SEC } from "../metadata";
import { dramaLineKey } from "./narration";
import type { Drama } from "./schema";

// YouTube Shorts の上限。これを超えると Shorts として扱われないので警告する
// 劇の制作目安(1話1エピソードを短く見せるための長さ)。YouTube Shorts の上限ではない
const DRAMA_TARGET_MAX_SEC = 60;

export type DramaSceneLayout = {
  from: number; // 動画先頭からの絶対フレーム
  durationInFrames: number;
  lines: LineLayout[]; // from は場面の先頭起点
};

export type DramaLayout = {
  scenes: DramaSceneLayout[];
  durationInFrames: number;
};

const toFrames = (seconds: number, fps: number): number => Math.max(1, Math.ceil(seconds * fps));

export const buildDramaLayout = (
  drama: Drama,
  durationSec: (key: string) => number,
  fps: number,
): DramaLayout => {
  let cursor = 0;
  const scenes = drama.scenes.map((scene, s) => {
    let lineCursor = 0;
    const lines = scene.lines.map((_, l) => {
      const key = dramaLineKey(s, l);
      const durationInFrames = toFrames(durationSec(key) + LINE_PADDING_SEC, fps);
      const line = { key, from: lineCursor, durationInFrames };
      lineCursor += durationInFrames;
      return line;
    });
    const isLast = s === drama.scenes.length - 1;
    const durationInFrames = lineCursor + (isLast ? toFrames(0.5, fps) : toFrames(SCENE_PADDING_SEC, fps));
    const layout = { from: cursor, durationInFrames, lines };
    cursor += durationInFrames;
    return layout;
  });
  return { scenes, durationInFrames: cursor };
};

export const fallbackDramaLayout = (drama: Drama, fps: number): DramaLayout =>
  buildDramaLayout(drama, () => FALLBACK_LINE_SEC, fps);

const measure = async (drama: Drama): Promise<Map<string, number>> => {
  const entries = await Promise.all(
    drama.scenes.flatMap((scene, s) =>
      scene.lines.map(async (_, l) => {
        const key = dramaLineKey(s, l);
        try {
          const sec = await getAudioDurationInSeconds(staticFile(`audio/${drama.id}/${key}.wav`));
          return [key, sec] as const;
        } catch {
          return [key, FALLBACK_LINE_SEC] as const;
        }
      }),
    ),
  );
  return new Map(entries);
};

type Props = Drama & { debugSafeArea: boolean; layout?: DramaLayout };

export const calculateDramaMetadata: CalculateMetadataFunction<Props> = async ({ props }) => {
  const durations = await measure(props);
  const layout = buildDramaLayout(props, (key) => durations.get(key) ?? FALLBACK_LINE_SEC, FPS);
  const seconds = layout.durationInFrames / FPS;
  if (seconds > DRAMA_TARGET_MAX_SEC) {
    console.warn(`劇の総尺が ${seconds.toFixed(1)}秒なのだ。劇の制作目安 ${DRAMA_TARGET_MAX_SEC}秒を超えているのだ(台詞を削れないか見るのだ)`);
  }
  return { durationInFrames: layout.durationInFrames, props: { ...props, layout } };
};
