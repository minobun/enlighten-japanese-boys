import { Composition } from "remotion";
import { KyoriNarabePromo, kyoriNarabePromoDefaults } from "./kyoriNarabe/KyoriNarabePromo";
import { layout } from "./kyoriNarabe/theme";

export const PromoRoot: React.FC = () => (
  <Composition
    id="KyoriNarabePromo"
    component={KyoriNarabePromo}
    fps={layout.fps}
    width={layout.width}
    height={layout.height}
    durationInFrames={layout.durationInFrames}
    defaultProps={kyoriNarabePromoDefaults}
  />
);
