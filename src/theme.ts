// デザイントークン。色・フォントサイズ・行数上限・セーフエリアはこのファイルに集約する(docs/spec.md §5.1, §5.2, §3)。
// このファイル以外に色コードを直書きすることを禁止する。

import { loadFont as loadNotoSansJP } from "@remotion/google-fonts/NotoSansJP";
import { loadFont as loadRobotoMono } from "@remotion/google-fonts/RobotoMono";

export const color = {
  ground: "#0E1524", // 背景(深い紺)
  paper: "#F2F0EA", // 主テキスト
  mute: "#8B95A7", // 補助テキスト
  prohibit: "#D5202A", // 禁止・NG
  instruct: "#2E7BE0", // 指示・OK
  hairline: "rgba(242,240,234,0.14)",
  // 背景の装飾用。文字のコントラストを保つため低不透明度に固定する(docs/spec.md 改善 / Issue #43)
  prohibitGlow: "rgba(213,32,42,0.22)",
  instructGlow: "rgba(46,123,224,0.22)",
  prohibitParticle: "rgba(213,32,42,0.45)",
  instructParticle: "rgba(46,123,224,0.45)",
};

export const fontSize = {
  hook: 92,
  headline: 76,
  sting: 64,
  fact: 56,
  action: 84,
  stamp: 52,
  thumbnailTitle: 116, // サムネイル専用: 「恋愛NG集 3選」(docs/spec.md §13 / Issue #15)
  thumbnailSubtitle: 68, // サムネイル専用: 「{category} PART{part}」
};

export const maxLines: Record<keyof typeof fontSize, number> = {
  hook: 3,
  headline: 2,
  sting: 2,
  fact: 2,
  action: 2,
  stamp: 1,
  thumbnailTitle: 1,
  thumbnailSubtitle: 1,
};

export const safeArea = {
  top: 120,
  bottom: 260,
  right: 140,
  left: 60,
};

// 立ち絵の基準サイズ・配置(docs/spec.md §13 / Issue #18, #42)。
// character.scale(episode単位)はこの基準高さへの倍率
export const character = {
  baseHeightPx: 400,
  // 右下配置(オーナー確認により左から右へ変更)。右は <SafeArea> の padding で既に
  // 確保済み。下は 260px セーフエリアの内側かつ <Caption> の字幕テキストと重ならない余白を確保する
  bottomOffsetPx: 190,
  // 中央配置(まとめ)用。中央は全幅の読み上げ字幕と重なるため、右下配置より高い位置に置く
  centerBottomOffsetPx: 280,
};

// 見出しの表示枠の高さ。上限行数(maxLines.headline)ぶんを常に確保しておくことで、
// 1行の見出しと2行の見出しが差し替わっても下のイラストが上下に動かない
export const headlineRowHeightPx = Math.ceil(fontSize.headline * 1.3 * maxLines.headline);

// itemイラストの表示サイズ・配置(docs/spec.md 改善 / Issue #43フォローアップ)。
// キーワードタグの下、右下のずんだもんと横に並ぶ位置に置く。立ち絵(右)と重ならない幅に
// 収めた上で、いらすとや等の1枚絵が主役として見える大きさにする
export const illustration = {
  maxHeightPx: 560,
  // 右下の立ち絵(character.baseHeightPx * scale)と横に並べるため、幅は使用可能幅の左半分強に留める
  maxWidthPx: 560,
};

// SE(効果音)のデフォルト音量(docs/spec.md §13 / Issue #17)。ナレーションを邪魔しない程度
export const seVolume = 0.3;

// docs/spec.md §5.2: @remotion/google-fonts から読み込む。
// weight は用途ごとに typography 側で使い分けるため、ここでは family 名だけを保持する。
const { fontFamily: notoSansJPFamily } = loadNotoSansJP("normal", {
  weights: ["700", "900"],
  subsets: ["japanese"],
  // 日本語は unicode-range 単位で大量のチャンクに分割されるため、想定内の警告を抑制する
  ignoreTooManyRequestsWarning: true,
});
const { fontFamily: robotoMonoFamily } = loadRobotoMono("normal", {
  weights: ["500"],
  subsets: ["latin"],
});

export const fontFamily = {
  jp: notoSansJPFamily,
  mono: robotoMonoFamily,
};

export const fontWeight = {
  black: 900,
  bold: 700,
  medium: 500,
} as const;

// 役割ごとの書体定義(docs/spec.md §5.2)。
// 「見出し / action」= Black、「本文 / fact」= Bold と明記されているのを踏まえ、
// 画面上で最も強く目立たせる役割(hook / headline / action)を Black、
// それ以外(sting / fact / stamp)を Bold として割り当てる。
export const typography: Record<
  keyof typeof fontSize,
  { fontSize: number; fontFamily: string; fontWeight: number }
> = {
  hook: { fontSize: fontSize.hook, fontFamily: fontFamily.jp, fontWeight: fontWeight.black },
  headline: {
    fontSize: fontSize.headline,
    fontFamily: fontFamily.jp,
    fontWeight: fontWeight.black,
  },
  sting: { fontSize: fontSize.sting, fontFamily: fontFamily.jp, fontWeight: fontWeight.bold },
  fact: { fontSize: fontSize.fact, fontFamily: fontFamily.jp, fontWeight: fontWeight.bold },
  action: { fontSize: fontSize.action, fontFamily: fontFamily.jp, fontWeight: fontWeight.black },
  stamp: { fontSize: fontSize.stamp, fontFamily: fontFamily.jp, fontWeight: fontWeight.bold },
  thumbnailTitle: {
    fontSize: fontSize.thumbnailTitle,
    fontFamily: fontFamily.jp,
    fontWeight: fontWeight.black,
  },
  thumbnailSubtitle: {
    fontSize: fontSize.thumbnailSubtitle,
    fontFamily: fontFamily.jp,
    fontWeight: fontWeight.black,
  },
};

// 番号・ラベル等、英数字表示に使う書体(docs/spec.md §5.2)
export const label = {
  fontFamily: fontFamily.mono,
  fontWeight: fontWeight.medium,
};

// 劇フォーマット(docs/spec.md §15)のトークン。色・サイズはここにだけ書く
export const drama = {
  card: "#18203A", // 舞台カードの地
  panel: "#1E273A", // 字幕パネルの地
  bubbleDim: "#343C4E", // 残しておく一言(灰色)の吹き出し
  thought: "#464E62", // 心の声(雲形)
  ink: "#141822", // 図形の人物の目
  cast: {
    green: "#78BE64",
    warm: "#D6AA78",
    pink: "#D68CAA",
    blue: "#78AADC",
  },
  fontSize: {
    big: 110, // 開幕の大きな文字
    bubble: 52, // 吹き出し・雲
    caption: 56, // 字幕
    speaker: 40, // 字幕の話者名
    small: 32, // 役名・ラベル・クレジット
  },
  figure: {
    headPx: 112,
    bodyWidthPx: 160,
    bodyHeightPx: 104,
    imageHeightPx: 320, // 立ち絵があるときの高さ
    idleOpacity: 0.55, // 誰かが話しているとき、話していない人物の濃さ
  },
  // 舞台カードの位置(画面座標。セーフエリアの内側)
  stage: { top: 450, bottom: 1210 },
};

// 解説フォーマット(docs/spec.md §16、横長の長尺動画)のトークン
export const kaisetsu = {
  width: 1920,
  height: 1080,
  board: "#F2F0EA", // 中央の黒板(明るい板)
  boardInk: "#141822", // 板の上の文字
  boardMute: "#5B6475",
  panel: "rgba(14,21,36,0.92)", // 字幕の地
  chip: "#1E273A", // 章の見出しの地
  real: "#E8A33D", // 「実話」の札
  cast: {
    green: "#78BE64",
    warm: "#D6AA78",
    pink: "#D68CAA",
    blue: "#78AADC",
  },
  fontSize: {
    title: 96, // 章の見出し(板の上)
    big: 104, // 大きな一言
    quote: 72, // 実話の一言
    point: 58, // 箇条書き
    compare: 60,
    caption: 54, // 字幕
    speaker: 34, // 字幕の話者名
    chip: 36, // 左上の章名
    small: 30,
  },
  // 板・字幕・キャラの位置(画面座標)
  layout: {
    margin: 48,
    boardTop: 120,
    boardHeight: 560,
    boardSide: 300, // 板の左右の余白(キャラの頭と重ならない幅)
    captionTop: 740,
    captionSide: 360,
    characterWidth: 320,
    characterImageHeight: 440, // 立ち絵を見せる枠の高さ(胸から上を、下端を画面下に合わせて見せる)
  },
  idleOpacity: 0.6, // 話していないキャラの濃さ
  // グラフ(折れ線の系列・円グラフの区切り)の色。並べた順に使う
  chart: {
    grid: "#C5CCD3",
    palette: ["#2C718E", "#D9822B", "#5A9E4B", "#8E5CA8", "#C4455A", "#4F6D8F", "#B59A2E", "#6FA6B8", "#9A8F84"],
    sliceGap: "#F2F0EA", // 区切りの間のすき間(板の色と同じ)
  },
};

// 解説フォーマットのサムネイル(docs/spec.md §16.9、YouTube の横長 1280x720)
export const kaisetsuThumbnail = {
  width: 1280,
  height: 720,
  accent: "#E0002A", // 大きな一言の1行目
  ink: "#141822", // 2行目と帯の地
  outline: "#FFFFFF", // 文字のふちどり
  bandText: "#FFE24A",
  cast: {
    green: { background: "#CDE9C2", outline: "#2F7A2A" },
    warm: { background: "#F3DFC6", outline: "#8A5A20" },
    pink: { background: "#F7C9DB", outline: "#A83A66" },
    blue: { background: "#C6DDF3", outline: "#24598F" },
  },
  split: "polygon(0 0, 27% 0, 53% 100%, 0 100%)", // 左の役の色で塗る範囲
  margin: 40,
  lineGap: 12,
  lineWidth: 860,
  replyWidth: 540,
  maxFontSize: { line: 200, reply: 84, band: 76 },
  stroke: { line: 30, reply: 16 },
  reply: { left: 320, top: 470, transform: "rotate(-5deg)" },
  band: { width: 900, height: 124 },
  // 立ち絵の枠。cast[].crop の範囲がこの高さに合う
  leftCharacter: { left: 0, top: 330, width: 210, height: 390 },
  rightCharacter: { right: -44, top: 120, width: 300, height: 486 },
};
