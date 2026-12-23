// 鼻毛検問官紹介動画のデザイントークン。
// 色はゲーム本体(minobun.github.io/nose-hair-inspector)の CSS 変数と顔のパーツの色を写している。
import { promoFonts } from "../fonts";

export const color = {
  primary: "#4a90e2",
  pass: "#27ae60",
  passText: "#2ecc71",
  reject: "#e74c3c",
  bg: "#1a1a2e",
  bgCard: "#16213e",
  bgCard2: "#0f3460",
  text: "#eaeaea",
  muted: "#aaaaaa",
  accent: "#e2b44a",
  white: "#ffffff",
  ink: "#0b0b18",
  border: "rgba(255,255,255,0.1)",
  borderSoft: "rgba(255,255,255,0.08)",
  timerTrack: "rgba(255,255,255,0.1)",
  okTint: "rgba(39,174,96,0.18)",
  ngTint: "rgba(231,76,60,0.18)",
  okPill: "rgba(39,174,96,0.3)",
  ngPill: "rgba(231,76,60,0.3)",
  ngBorder: "rgba(231,76,60,0.5)",
  accentGlow: "rgba(226,180,74,0.55)",
  shadow: "rgba(0,0,0,0.45)",
  spot: "rgba(15,52,96,0.9)",
  // 顔のパーツ
  faceLine: "#00000022",
  noseLine: "#00000033",
  nostril: "#00000015",
  brow: "#2c1810",
  eyeLine: "#33333344",
  mouth: "#555555",
  eyeWhite: "#ffffff",
};

export const font = promoFonts;

export const layout = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 450, // 15秒
  gameWidth: 480,
  gameHeight: 715,
  gameScale: 2,
  gameTop: 370,
  captionTop: 120,
  captionHeight: 230,
};
