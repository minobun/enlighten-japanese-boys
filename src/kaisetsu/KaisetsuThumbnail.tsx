import type { CSSProperties } from "react";
import { AbsoluteFill } from "remotion";
import { color, fontFamily, fontWeight, kaisetsuThumbnail as t } from "../theme";
import { CharacterArt } from "./Kaisetsu";
import type { Kaisetsu } from "./schema";
import { fitThumbnailText } from "./thumbnail-text";

// 解説フォーマットのサムネイル(docs/spec.md §16.9)。文言は台本の thumbnail だけを使い、型は1つ。
// 右の役が大きく写って lines を言い、左の役が reply で返す。右下は再生時間が重なるので文字を置かない。

const OutlinedText: React.FC<{ size: number; fill: string; outline: string; stroke: number; style?: CSSProperties; children: string }> = ({
  size, fill, outline, stroke, style, children,
}) => (
  <div
    style={{
      fontFamily: fontFamily.jp,
      fontWeight: fontWeight.black,
      fontSize: size,
      lineHeight: 1,
      whiteSpace: "nowrap",
      color: fill,
      WebkitTextStroke: `${stroke}px ${outline}`,
      paintOrder: "stroke fill",
      strokeLinejoin: "round",
      ...style,
    }}
  >
    {children}
  </div>
);

export const KaisetsuThumbnail: React.FC<Kaisetsu> = ({ cast, thumbnail }) => {
  const members = Object.values(cast);
  const left = members.find((m) => m.side === "left");
  const right = members.find((m) => m.side === "right");
  if (!thumbnail || !left || !right) {
    return <AbsoluteFill style={{ backgroundColor: color.ground }} />;
  }
  const { lines, reply, band } = thumbnail;
  return (
    <AbsoluteFill style={{ backgroundColor: t.cast[right.color].background, overflow: "hidden" }}>
      <AbsoluteFill style={{ backgroundColor: t.cast[left.color].background, clipPath: t.split }} />
      <div style={{ position: "absolute", ...t.leftCharacter }}>
        <CharacterArt member={left} mouthOpen />
      </div>
      <div style={{ position: "absolute", ...t.rightCharacter }}>
        <CharacterArt member={right} mouthOpen />
      </div>
      <div style={{ position: "absolute", top: t.margin, left: t.margin, display: "flex", flexDirection: "column", gap: t.lineGap }}>
        {lines.map((line, i) => (
          <OutlinedText key={i} size={fitThumbnailText(line, t.maxFontSize.line, t.lineWidth)} fill={i === 0 ? t.accent : t.ink} outline={t.outline} stroke={t.stroke.line}>
            {line}
          </OutlinedText>
        ))}
      </div>
      {reply && (
        <OutlinedText
          size={fitThumbnailText(reply, t.maxFontSize.reply, t.replyWidth)}
          fill={t.outline}
          outline={t.cast[left.color].outline}
          stroke={t.stroke.reply}
          style={{ position: "absolute", ...t.reply }}
        >
          {reply}
        </OutlinedText>
      )}
      {band && (
        <div style={{ position: "absolute", left: 0, bottom: 0, width: t.band.width, height: t.band.height, backgroundColor: t.ink, display: "flex", alignItems: "center", paddingLeft: t.margin, boxSizing: "border-box" }}>
          <OutlinedText size={fitThumbnailText(band, t.maxFontSize.band, t.band.width - 2 * t.margin)} fill={t.bandText} outline={t.ink} stroke={0}>
            {band}
          </OutlinedText>
        </div>
      )}
    </AbsoluteFill>
  );
};
