import { Composition, Still } from "remotion";
import { z } from "zod";
import ep01Raw from "../content/ep01-appearance-part1.json";
import dramaDummyRaw from "../tests/fixtures/drama-dummy.json";
import kaisetsuDummyRaw from "../tests/fixtures/kaisetsu-dummy.json";
import { Kaisetsu } from "./kaisetsu/Kaisetsu";
import { KaisetsuThumbnail } from "./kaisetsu/KaisetsuThumbnail";
import { calculateKaisetsuMetadata } from "./kaisetsu/metadata";
import { kaisetsuSchema, loadKaisetsu } from "./kaisetsu/schema";
import { kaisetsu as kaisetsuTheme, kaisetsuThumbnail as kaisetsuThumbnailTheme } from "./theme";
import { Drama } from "./drama/Drama";
import { calculateDramaMetadata } from "./drama/metadata";
import { dramaSchema, loadDrama } from "./drama/schema";
import { Episode } from "./Episode";
import { loadEpisode } from "./loadEpisode";
import { calculateMetadata, FPS } from "./metadata";
import { episodeSchema } from "./schema";
import { Thumbnail } from "./Thumbnail";

// Studio 上でセーフエリアの境界線表示を切り替えるための開発用フラグ(docs/spec.md §3)。
// コンテンツ本体ではないため content/*.json のスキーマ(episodeSchema)には含めない。
const compositionSchema = episodeSchema.extend({
  debugSafeArea: z.boolean(),
});

type CompositionProps = z.infer<typeof compositionSchema>;

const ep01 = loadEpisode(ep01Raw);

// 劇フォーマット(docs/spec.md §15)。実話の台本はコミットしないので、Studio の既定はテスト用ダミー
const dramaCompositionSchema = dramaSchema.and(z.object({ debugSafeArea: z.boolean() }));
const dramaDummy = loadDrama(dramaDummyRaw);

// 解説フォーマット(docs/spec.md §16、横長の長尺)。Studio の既定はテスト用ダミー
const kaisetsuCompositionSchema = kaisetsuSchema.and(z.object({ debugSafeArea: z.boolean() }));
const kaisetsuDummy = loadKaisetsu(kaisetsuDummyRaw);

const defaultProps: CompositionProps = {
  ...ep01,
  debugSafeArea: false,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Episode"
        component={Episode}
        // 尺(durationInFrames)は書かない。calculateMetadata が音声実長から算出する(docs/spec.md §8)
        fps={FPS}
        width={1080}
        height={1920}
        schema={compositionSchema}
        defaultProps={defaultProps}
        calculateMetadata={calculateMetadata}
      />
      {/* 劇フォーマット(docs/spec.md §15)。尺は音声実長から calculateDramaMetadata が決める */}
      <Composition
        id="Drama"
        component={Drama}
        fps={FPS}
        width={1080}
        height={1920}
        schema={dramaCompositionSchema}
        defaultProps={{ ...dramaDummy, debugSafeArea: false }}
        calculateMetadata={calculateDramaMetadata}
      />
      <Composition
        id="Kaisetsu"
        component={Kaisetsu}
        fps={FPS}
        width={kaisetsuTheme.width}
        height={kaisetsuTheme.height}
        schema={kaisetsuCompositionSchema}
        defaultProps={{ ...kaisetsuDummy, debugSafeArea: false }}
        calculateMetadata={calculateKaisetsuMetadata}
      />
      {/* 解説フォーマットのサムネイル(docs/spec.md §16.9) */}
      <Still
        id="KaisetsuThumbnail"
        component={KaisetsuThumbnail}
        width={kaisetsuThumbnailTheme.width}
        height={kaisetsuThumbnailTheme.height}
        schema={kaisetsuSchema}
        defaultProps={kaisetsuDummy}
      />
      {/* docs/spec.md §13 / Issue #15: サムネイルを <Still> として動画と同時生成する */}
      <Still
        id="Thumbnail"
        component={Thumbnail}
        width={1080}
        height={1920}
        schema={episodeSchema}
        defaultProps={ep01}
      />
    </>
  );
};
