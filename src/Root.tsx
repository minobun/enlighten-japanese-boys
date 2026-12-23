import { Composition, Still } from "remotion";
import { z } from "zod";
import ep01Raw from "../content/ep01-appearance-part1.json";
import { Episode } from "./Episode";
import { loadEpisode } from "./loadEpisode";
import { calculateMetadata, FPS } from "./metadata";
import { episodeSchema } from "./schema";
import { Thumbnail } from "./Thumbnail";
import { KyoriNarabePromo, kyoriNarabePromoDefaults } from "./promo/kyoriNarabe/KyoriNarabePromo";
import { layout as promoLayout } from "./promo/kyoriNarabe/theme";
import { NoseHairPromo, noseHairPromoDefaults } from "./promo/noseHair/NoseHairPromo";
import { layout as noseLayout } from "./promo/noseHair/theme";

// Studio 上でセーフエリアの境界線表示を切り替えるための開発用フラグ(docs/spec.md §3)。
// コンテンツ本体ではないため content/*.json のスキーマ(episodeSchema)には含めない。
const compositionSchema = episodeSchema.extend({
  debugSafeArea: z.boolean(),
});

type CompositionProps = z.infer<typeof compositionSchema>;

const ep01 = loadEpisode(ep01Raw);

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
      {/* docs/spec.md §13 / Issue #15: サムネイルを <Still> として動画と同時生成する */}
      <Still
        id="Thumbnail"
        component={Thumbnail}
        width={1080}
        height={1920}
        schema={episodeSchema}
        defaultProps={ep01}
      />
      {/* 距離ならべ(地理ゲーム)の紹介動画。Shorts 本編とは別物で、音声がないため尺は固定 */}
      <Composition
        id="KyoriNarabePromo"
        component={KyoriNarabePromo}
        fps={promoLayout.fps}
        width={promoLayout.width}
        height={promoLayout.height}
        durationInFrames={promoLayout.durationInFrames}
        defaultProps={kyoriNarabePromoDefaults}
      />
      {/* 鼻毛検問官の紹介動画。同じく尺は固定 */}
      <Composition
        id="NoseHairPromo"
        component={NoseHairPromo}
        fps={noseLayout.fps}
        width={noseLayout.width}
        height={noseLayout.height}
        durationInFrames={noseLayout.durationInFrames}
        defaultProps={noseHairPromoDefaults}
      />
    </>
  );
};
