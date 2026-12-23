// 距離ならべ紹介動画のデザイントークン。
// 色はゲーム本体(minobun.github.io/kyori-narabe)の CSS 変数をそのまま写している。
// Shorts 本編の src/theme.ts とは別系統なので、ここに集約して他では直書きしない。

import { loadFont as loadDelaGothicOne } from "@remotion/google-fonts/DelaGothicOne";
import { loadFont as loadZenKakuGothicNew } from "@remotion/google-fonts/ZenKakuGothicNew";
import { continueRender, delayRender, getStaticFiles, staticFile } from "remotion";

export const color = {
  sea: "#1d5b86",
  sea2: "#164a6e",
  ink: "#12293a",
  paper: "#fffaf0",
  paper2: "#f3e9d2",
  gold: "#ffcc33",
  red: "#e5483a",
  green: "#2f9e5b",
  okText: "#6fe39b",
  ngText: "#ff8a7c",
  sub: "#d6e8f3",
  where: "#4a5b66",
  cardSub: "#5a6a74",
  disabled: "#6b7a84",
  disabledText: "#d9e0e4",
  black: "#000000",
  white: "#ffffff",
  grid: "rgba(255,255,255,.07)",
  glow: "rgba(255,255,255,.10)",
  pipEmpty: "rgba(255,255,255,.25)",
  slotLine: "rgba(255,255,255,.5)",
  slotText: "rgba(255,255,255,.8)",
  slotSel: "rgba(255,204,51,.18)",
  missBg: "rgba(229,72,58,.15)",
  tick: "rgba(18,41,58,.25)",
  dashed: "rgba(18,41,58,.35)",
  tapRing: "rgba(255,255,255,.9)",
};

// 大陸ごとの帯の色(ゲームと同じ)
export const continentColor = {
  as: "#e5483a",
  eu: "#3567d6",
  af: "#e99a2c",
  na: "#2f9e5b",
  sa: "#8f55cc",
  oc: "#17a9a4",
} as const;

// フォント: public/promo-fonts/ に TTF が置いてあればそれを使い(ネットに出られない環境向け)、
// 無ければ Google Fonts から読み込む。どちらもゲームと同じ Dela Gothic One / Zen Kaku Gothic New
const LOCAL_DIR = "promo-fonts";
const localFonts: { family: string; file: string; weight: string }[] = [
  { family: "PromoDelaGothicOne", file: "DelaGothicOne-Regular.ttf", weight: "400" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Medium.ttf", weight: "500" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Bold.ttf", weight: "700" },
  { family: "PromoZenKakuGothicNew", file: "ZenKakuGothicNew-Black.ttf", weight: "900" },
];

const hasLocal = localFonts.every((f) => getStaticFiles().some((s) => s.name === `${LOCAL_DIR}/${f.file}`));

const loadFonts = (): { display: string; body: string } => {
  if (hasLocal) {
    const handle = delayRender("距離ならべ紹介動画のフォント読み込み");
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

export const font = loadFonts();

// 画面構成。ゲーム画面(幅540pxの論理座標)を拡大して縦動画の中央に置く
export const layout = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 450, // 15秒。音声に合わせる本編と違い、紹介動画は尺固定
  gameWidth: 540,
  gameHeight: 835,
  gameScale: 1.7,
  gameTop: 360,
  captionTop: 120,
  captionHeight: 220,
};
