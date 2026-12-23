// 紹介動画で共通に使うフォント(Dela Gothic One / Zen Kaku Gothic New)。
// public/promo-fonts/ に TTF が置いてあればそれを使い(ネットに出られない環境向け)、無ければ Google Fonts から読み込む。
import { loadFont as loadDelaGothicOne } from "@remotion/google-fonts/DelaGothicOne";
import { loadFont as loadZenKakuGothicNew } from "@remotion/google-fonts/ZenKakuGothicNew";
import { continueRender, delayRender, getStaticFiles, staticFile } from "remotion";

const LOCAL_DIR = "promo-fonts";
const localFonts: { family: string; file: string; weight: string }[] = [
  { family: "PromoDelaGothicOne", file: "DelaGothicOne-Regular.ttf", weight: "400" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Medium.ttf", weight: "500" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Bold.ttf", weight: "700" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Black.ttf", weight: "900" },
];

const load = (): { display: string; body: string } => {
  const hasLocal = localFonts.every((f) => getStaticFiles().some((s) => s.name === `${LOCAL_DIR}/${f.file}`));
  if (hasLocal) {
    const handle = delayRender("紹介動画のフォント読み込み");
    Promise.all(
      localFonts.map((f) => {
        const face = new FontFace(f.family, `url(${staticFile(`${LOCAL_DIR}/${f.file}`)})`, { weight: f.weight });
        document.fonts.add(face);
        return face.load();
      }),
    ).then(() => continueRender(handle));
    return { display: "PromoDelaGothicOne", body: "PromoZenKakuGothicNew" };
  }
  const { fontFamily: display } = loadDelaGothicOne("normal", {
    subsets: ["japanese", "latin"],
    ignoreTooManyRequestsWarning: true,
  });
  const { fontFamily: body } = loadZenKakuGothicNew("normal", {
    weights: ["500", "700", "900"],
    subsets: ["japanese", "latin"],
    ignoreTooManyRequestsWarning: true,
  });
  return { display, body };
};

export const promoFonts = load();
