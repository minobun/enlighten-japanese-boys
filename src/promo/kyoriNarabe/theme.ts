// 距離ならべ紹介動画のデザイントークン。
// 色はゲーム本体(minobun.github.io/kyori-narabe)の CSS 変数をそのまま写している。
// Shorts 本編の src/theme.ts とは別系統なので、ここに集約して他では直書きしない。

import { promoFonts } from "../fonts";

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

export const font = promoFonts;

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
