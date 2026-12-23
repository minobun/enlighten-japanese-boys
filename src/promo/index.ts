// 距離ならべ紹介動画だけを登録するエントリポイント。
// Shorts 本編(src/index.ts)は読み込まないので、本編のフォントや音声が無くても書き出せる。
// 書き出し: pnpm exec remotion render src/promo/index.ts KyoriNarabePromo out/kyori-narabe-promo.mp4
import { registerRoot } from "remotion";
import { PromoRoot } from "./PromoRoot";

registerRoot(PromoRoot);
