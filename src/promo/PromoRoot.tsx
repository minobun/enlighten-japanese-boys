import { Composition } from "remotion";
import { KyoriNarabePromo, kyoriNarabePromoDefaults } from "./kyoriNarabe/KyoriNarabePromo";
import { layout } from "./kyoriNarabe/theme";
import { NoseHairPromo, noseHairPromoDefaults } from "./noseHair/NoseHairPromo";
import { layout as noseLayout } from "./noseHair/theme";

export const PromoRoot: React.FC = () => (
  <>
    <Composition
      id="KyoriNarabePromo"
      component={KyoriNarabePromo}
      fps={layout.fps}
      width={layout.width}
      height={layout.height}
      durationInFrames={layout.durationInFrames}
      defaultProps={kyoriNarabePromoDefaults}
    />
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
