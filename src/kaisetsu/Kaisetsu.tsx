import type { CSSProperties, PropsWithChildren } from "react";
import { AbsoluteFill, getStaticFiles, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Bgm } from "../components/Bgm";
import { Se } from "../components/Se";
import { FadeIn } from "../components/FadeIn";
import { Narration } from "../components/Narration";
import { FPS } from "../metadata";
import { color, fontFamily, fontWeight, kaisetsu as t } from "../theme";
import type { KaisetsuBeatLayout, KaisetsuLayout, KaisetsuProps } from "./metadata";
import { activeKaisetsuLine, boardAtFrame, buildKaisetsuLayout, kaisetsuCaptionContinues, canMorphBoards, sameBoardExceptHighlight } from "./metadata";
import { buildKaisetsuSeCues } from "./se";
import { buildCharacterImageLayers } from "./character-layers";
import type { Kaisetsu as KaisetsuContent, KaisetsuBoard, KaisetsuCastMember } from "./schema";
import { citationLabel, citationScreenUrl } from "./schema";
import { MovingIllustration, type BoardClock } from "./MovingIllustration";
import { BarsBoard, ChartBoard, columns, fitFont, PieBoard, revealProgress } from "./ChartBoard";
import { TimelineBoard } from "./TimelineBoard";

// 解説フォーマットの描画(docs/spec.md §16)。画面の型は1つだけ:
// 上に板(題・実話の一言・大きな一言・箇条書き・NGとOK)、下の左右にボケ役と解説役、その間に字幕。
// 立ち絵の位置は固定。板の演出は台本から指定する。

const W = t.width;
const L = t.layout;
const jp: CSSProperties = { fontFamily: fontFamily.jp, fontWeight: fontWeight.bold };
const staticExists = (path: string) => getStaticFiles().some((f) => f.name === path);

const boardBox: CSSProperties = {
    position: "absolute",
    top: L.boardTop,
    left: L.boardSide,
    right: L.boardSide,
    height: L.boardHeight,
    borderRadius: 28,
    backgroundColor: t.board,
    color: t.boardInk,
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    padding: "40px 64px",
    textAlign: "center",
    boxSizing: "border-box",
};

type TextBoard = Exclude<KaisetsuBoard, { type: "illustration" }>;
// frame は板が出てからのフレーム。表の行とグラフはこれで順に出す(渡さなければ出し終わった形)
// from は前の板。折れ線どうし・横棒どうし・年表どうしなら、そこから形を変えてつなげる(見出しだけフェードで替える)
const BoardText: React.FC<{ board: TextBoard; compact?: boolean; inner?: boolean; frame?: number; from?: KaisetsuBoard }> = ({ board, compact = false, inner = false, frame, from }) => {
  // 表・グラフの見出しは、どの板でも左そろえの1行で、同じ高さに置く(板が替わっても位置が動かない)。
  // 長いときは改行せずに文字を小さくする。前の板からつなげるときは、文字が替わったときだけフェードで替える
  const headMax = inner ? 34 : 42;
  const headRow = (text: string, unit?: string, width = inner ? 1220 : 1232) => {
    const unitWidth = unit ? columns(unit) * 22 + 16 : 0;
    const size = fitFont(text, headMax, width - unitWidth);
    const changed = from && "heading" in from && from.heading !== text;
    return (
      <div style={{ ...jp, width: "100%", height: Math.round(headMax * 1.2), flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, whiteSpace: "nowrap" }}>
        <div style={{ fontSize: size, textAlign: "left", lineHeight: 1.2 }}>{changed ? <FadeIn>{text}</FadeIn> : text}</div>
        {unit && <div style={{ color: t.boardMute, fontSize: 22, flexShrink: 0 }}>{unit}</div>}
      </div>
    );
  };
  const box: CSSProperties = compact
    ? { ...boardBox, position: "relative", top: 0, left: 0, right: 0, width: "100%", height: "100%", borderRadius: 0, padding: "18px 12px" }
    : inner
      ? { ...boardBox, position: "relative", top: 0, left: 0, right: 0, width: "100%", height: "100%", borderRadius: 0, padding: "12px 24px" }
      : boardBox;
  const size = (px: number) => compact ? Math.round(px * 0.62) : inner ? Math.round(px * 0.78) : px;
  if (board.type === "chart") {
    return (
      <div style={{ ...box, padding: inner ? "8px 18px" : "22px 44px", gap: 8 }}>
        {headRow(board.heading)}
        <ChartBoard chart={board} frame={frame} from={from?.type === "chart" ? from : undefined} />
        {board.note && <div style={{ ...jp, fontSize: fitFont(board.note, 22, 1200), color: t.boardMute, flexShrink: 0, whiteSpace: "nowrap", width: "100%", textAlign: "left" }}>{board.note}</div>}
      </div>
    );
  }
  if (board.type === "pie") {
    return (
      <div style={{ ...box, padding: inner ? "8px 18px" : "22px 44px", gap: 8 }}>
        {headRow(board.heading)}
        <PieBoard pie={board} frame={frame} />
      </div>
    );
  }
  if (board.type === "bars") {
    return (
      <div style={{ ...box, padding: inner ? "8px 18px" : "22px 44px", gap: 8 }}>
        {headRow(board.heading, board.unit)}
        <BarsBoard bars={board} frame={frame} from={from?.type === "bars" ? from : undefined} />
      </div>
    );
  }
  if (board.type === "timeline") {
    return (
      <div style={{ ...box, padding: inner ? "8px 18px" : "22px 44px", gap: 8 }}>
        {headRow(board.heading)}
        <TimelineBoard timeline={board} frame={frame} from={from?.type === "timeline" ? from : undefined} />
        {board.note && <div style={{ ...jp, fontSize: fitFont(board.note, 22, 1200), color: t.boardMute, flexShrink: 0, whiteSpace: "nowrap", width: "100%", textAlign: "left" }}>{board.note}</div>}
      </div>
    );
  }
  if (board.type === "table") {
    const maxLength = Math.max(...board.columns.map(s => s.length), ...board.rows.flat().map(s => s.length));
    const cellFont = board.columns.length === 4 || maxLength > 16 || board.rows.length >= 4 ? 30 : 39;
    // セルは改行しない。いちばん長い中身が各列に収まるまで、文字を小さくする
    const widest = board.columns.map((column, c) => Math.max(columns(column), ...board.rows.map(row => columns(row[c] ?? ""))));
    const fitted = Math.floor((inner ? 1180 : 1190) - widest.length * 28) / widest.reduce((a, b) => a + b, 0);
    const font = Math.floor(Math.min(inner ? Math.min(cellFont, board.rows.length >= 4 ? 26 : 34) : cellFont, fitted));
    return (
      <div style={{ ...box, padding: inner ? "8px 22px" : "24px 58px", gap: inner ? 10 : 16 }}>
        {headRow(board.heading, board.unit, inner ? 1212 : 1204)}
        <table style={{ ...jp, width: "100%", tableLayout: "auto", whiteSpace: "nowrap", borderCollapse: "collapse", fontSize: font, lineHeight: 1.15, textAlign: "left" }}>
          <thead>
            <tr>{board.columns.map((column, i) => (
              <th key={i} scope="col" style={{ backgroundColor: t.chip, color: color.paper, padding: "10px 14px", textAlign: i === 0 ? "left" : "right" }}>{column}</th>
            ))}</tr>
          </thead>
          <tbody>
            {board.rows.map((row, r) => (
              <tr key={r} style={{ backgroundColor: board.highlightRow === r ? "#D6EBD0" : r % 2 === 0 ? "#FFFFFF" : "#E2E5E8",
                opacity: revealProgress(frame, r, 0.2, 0.3), transform: `translateY(${(1 - revealProgress(frame, r, 0.2, 0.3)) * 4}px)` }}>
                {row.map((cell, c) => (
                  <td key={c} style={{ padding: "8px 14px", borderBottom: "1px solid #C9CED3", textAlign: c === 0 ? "left" : "right", fontVariantNumeric: "tabular-nums" }}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (board.type === "title") {
    return (
      <div style={box}>
        <div style={{ ...jp, fontWeight: fontWeight.black, fontSize: size(t.fontSize.title), lineHeight: 1.25 }}>{board.text}</div>
        {board.sub && <div style={{ ...jp, fontSize: size(t.fontSize.point), color: t.boardMute, marginTop: 24 }}>{board.sub}</div>}
      </div>
    );
  }
  if (board.type === "quote") {
    return (
      <div style={box}>
        <div style={{ ...jp, fontSize: size(t.fontSize.small), color: color.paper, backgroundColor: t.real, borderRadius: 999, padding: "6px 22px", marginBottom: 28 }}>
          実話
        </div>
        <div style={{ ...jp, fontWeight: fontWeight.black, fontSize: size(t.fontSize.quote), lineHeight: 1.35 }}>「{board.text}」</div>
        <div style={{ ...jp, fontSize: size(t.fontSize.small), color: t.boardMute, marginTop: 24 }}>{board.speaker}</div>
      </div>
    );
  }
  if (board.type === "big") {
    const tone = board.tone === "prohibit" ? color.prohibit : board.tone === "instruct" ? color.instruct : t.boardInk;
    // 1行に収まるなら改行させない(半分の大きさまで縮める)。それでも長い文や、台本の改行がある文だけ折り返す
    const base = size(t.fontSize.big), width = compact ? 680 : 1180;
    const oneLine = !board.text.includes("\n") && columns(board.text) * base * 0.5 <= width;
    const bigFont = oneLine ? fitFont(board.text, base, width) : base;
    return (
      <div style={box}>
        <div style={{ ...jp, fontWeight: fontWeight.black, fontSize: bigFont, lineHeight: 1.25, color: tone, whiteSpace: oneLine ? "nowrap" : "pre-line" }}>{board.text}</div>
      </div>
    );
  }
  if (board.type === "points") {
    return (
      <div style={{ ...box, alignItems: "flex-start", textAlign: "left" }}>
        {board.heading && <div style={{ ...jp, fontSize: size(t.fontSize.point), color: t.boardMute, marginBottom: 20 }}>{board.heading}</div>}
        {board.items.map((item, i) => (
          <FadeIn key={item} delay={i * 6}>
            <div style={{ ...jp, fontSize: size(t.fontSize.point), lineHeight: 1.5 }}>
              {i + 1}. {item}
            </div>
          </FadeIn>
        ))}
      </div>
    );
  }
  return (
    <div style={{ ...box, flexDirection: "row", gap: compact ? 16 : 40 }}>
      {[
        { mark: "NG", text: board.ng, tone: color.prohibit },
        { mark: "OK", text: board.ok, tone: color.instruct },
      ].map((side) => (
        <div key={side.mark} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          <div style={{ ...jp, fontWeight: fontWeight.black, fontSize: size(t.fontSize.title), color: side.tone }}>{side.mark}</div>
          <div style={{ ...jp, fontSize: size(t.fontSize.compare), lineHeight: 1.35 }}>{side.text}</div>
        </div>
      ))}
    </div>
  );
};

// 絵は板の中に収める。画像なし・指定なしの場合の元の文字レイアウトはそのまま維持。
const BoardVisual: React.FC<{ board: KaisetsuBoard; clock: BoardClock; inner?: boolean; animate?: boolean; from?: KaisetsuBoard }> = ({ board, clock, inner = false, animate = false, from }) => {
  const box: CSSProperties = inner
    ? { ...boardBox, position: "relative", top: 0, left: 0, right: 0, width: "100%", height: "100%", borderRadius: 0 }
    : boardBox;
  const illustration = board.illustration;
  const frame = useCurrentFrame();
  const imageArrival = animate ? Math.min(1, Math.max(0, frame / 12)) : 1;
  const imageMotion: CSSProperties = { transform: `translateY(${(1 - imageArrival) * 12}px) scale(${0.96 + imageArrival * 0.04})` };
  const imagePath = illustration ? `illustrations/${illustration.file}` : undefined;
  if (!illustration || !imagePath || !staticExists(imagePath)) {
    if (board.type === "illustration") {
      return <BoardText board={{ type: "big", text: board.caption ?? board.illustration.alt, tone: "neutral" }} inner={inner} />;
    }
    return <BoardText board={board} inner={inner} frame={clock.frame} from={from} />;
  }
  const motion = illustration.motion;
  const quadrant = illustration.quadrant;
  const gallery = illustration.gallery;
  const moving = gallery ? (
    <div role="img" aria-label={illustration.alt} style={{ width: "100%", height: "100%", minHeight: 0, position: "relative" }}>
      {gallery.order.map((entry, i) => {
        const position = typeof entry === "string" ? entry : entry.quadrant;
        const path = typeof entry === "string" ? imagePath : `illustrations/${entry.file}`;
        if (!staticExists(path)) return null;
        // 最初の2枚を中央から上段へ送り、下段に3枚目と4枚目を順に出す。
        const elapsed = gallery.expandSec === undefined ? -1 : clock.frame / FPS - gallery.expandSec;
        const progress = (start: number) => interpolate(elapsed, [start, start + 0.38], [0, 1],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const opacity = i < 2 ? 1 : progress(0.32 + (i - 2) * 0.52);
        const top = i < 2 ? 25 * (1 - progress(0)) : 50 + 4 * (1 - opacity);
        return (
          <div key={i} style={{ position: "absolute", top: `${top}%`, left: i % 2 ? "50%" : 0,
            width: "50%", height: "50%", overflow: "hidden", opacity }}>
            <Img src={staticFile(path)} alt="" style={{ width: "100%", height: "100%", objectFit: "contain",
              objectPosition: position, transformOrigin: position, transform: "scale(2)", display: "block" }} />
          </div>
        );
      })}
    </div>
  ) : quadrant ? (
    <div style={{ width: "100%", height: "100%", minHeight: 0, overflow: "hidden", ...imageMotion }}>
      <Img src={staticFile(imagePath)} alt={illustration.alt} style={{
        width: "100%", height: "100%", objectFit: "contain", objectPosition: quadrant,
        transformOrigin: quadrant, transform: "scale(2)", display: "block",
      }} />
    </div>
  ) : motion && (
    <MovingIllustration motion={motion} clock={clock} src={staticFile(imagePath)} alt={illustration.alt} />
  );
  if (board.type === "illustration") {
    return (
      <div style={{ ...box, gap: 16, padding: "24px 40px" }}>
        {moving ?? <Img src={staticFile(imagePath)} alt={illustration.alt}
          style={{ width: "100%", flex: "1 1 0", minHeight: 0, objectFit: "contain", ...imageMotion }} />}
        {board.caption && <div style={{ ...jp, fontSize: t.fontSize.point, flexShrink: 0 }}>{board.caption}</div>}
      </div>
    );
  }
  return (
    <div style={{ ...box, flexDirection: illustration.side === "left" ? "row-reverse" : "row", gap: 24, padding: "24px 40px" }}>
      <div style={{ flex: "1 1 0", minWidth: 0, height: "100%" }}>
        <BoardText board={board} compact />
      </div>
      <div style={{ width: motion?.compare ? "50%" : "40%", height: "100%", flexShrink: 0 }}>
        {moving ?? <Img src={staticFile(imagePath)} alt={illustration.alt}
          style={{ width: "100%", height: "100%", objectFit: "contain", ...imageMotion }} />}
      </div>
    </div>
  );
};

// 出典は表示している板と同期し、次の板に変わるまで残る。出典なしの動画は元の描画をそのまま使う。
const Board: React.FC<{ board: KaisetsuBoard; clock: BoardClock; animate?: boolean; from?: KaisetsuBoard }> = ({ board, clock, animate, from }) => {
  if (!board.citations?.length) return <BoardVisual clock={clock} board={board} animate={animate} from={from} />;
  return (
    <div style={{ ...boardBox, padding: "14px 32px 36px", gap: 8, alignItems: "stretch" }}>
      <div style={{ flex: "1 1 0", minHeight: 0, width: "100%", display: "flex" }}>
        <BoardVisual clock={clock} board={board} inner animate={animate} from={from} />
      </div>
      <div style={{ ...jp, flexShrink: 0, margin: "0 52px", borderTop: "2px solid #C2C6CC", padding: "8px 4px 0", fontSize: 22, lineHeight: 1.24, color: t.boardMute, overflowWrap: "anywhere", textAlign: "left" }}>
        {board.citations.map((citation, i) => (
          <div key={i}>出典：{citationLabel(citation)} ｜ {citationScreenUrl(citation)}</div>
        ))}
      </div>
    </div>
  );
};

// 口パク: 話している間は5フレームごとに口を開け閉めする(フレーム決定的。画像の差し替えだけで、位置は動かさない)
const MOUTH_FLAP_FRAMES = 5;

// 立ち絵は2通りの置き方を受け付ける(public/character/README.md)
//   1枚絵: {dir}/mouth_close.png と {dir}/mouth_open.png(表情差分は {表情}_close.png / {表情}_open.png)
//   重ね絵: {dir}/body.png の上に、同じキャンバスサイズの口だけの {dir}/mouth_close.png / mouth_open.png を重ねる
const characterImage = (dir: string, emotion: string | undefined, open: boolean): string | undefined => {
  const state = open ? "open" : "close";
  const candidates = [
    ...(emotion ? [`character/${dir}/${emotion}_${state}.png`, `character/${dir}/${emotion}_open.png`] : []),
    `character/${dir}/mouth_${state}.png`,
    ...(open ? [] : [`character/${dir}/mouth_closed.png`]),
    `character/${dir}/mouth_close.png`,
    `character/${dir}/mouth_closed.png`,
  ];
  return candidates.find(staticExists);
};
const characterBody = (dir: string, emotion: string | undefined): string | undefined =>
  [...(emotion ? [`character/${dir}/${emotion}_body.png`] : []), `character/${dir}/body.png`, `character/${dir}/normal_body.png`].find(staticExists);

const DEFAULT_CROP = { top: 0, bottom: 0.45 };

// 立ち絵そのもの(無ければ図形)。置き場所と大きさは親の枠が決める。本編とサムネイルで共用する
export const CharacterArt: React.FC<{ member: KaisetsuCastMember; mouthOpen: boolean; emotion?: string }> = ({ member, mouthOpen, emotion }) => {
  const closedPath = member.imageDir ? characterImage(member.imageDir, emotion, false) : undefined;
  const openPath = member.imageDir ? characterImage(member.imageDir, emotion, true) : undefined;
  const bodyPath = member.imageDir ? characterBody(member.imageDir, emotion) : undefined;
  const layers = buildCharacterImageLayers(bodyPath, closedPath, openPath, mouthOpen);
  const crop = member.crop && member.crop.bottom > member.crop.top ? member.crop : DEFAULT_CROP;
  const fill = t.cast[member.color];
  return layers.length > 0 ? (
    // 胸から上: crop.top〜crop.bottom の範囲が枠の高さぴったりになるよう拡大する
    // 下へのはみ出しは画面の外に出るだけ。横にはみ出した分は字幕の板の下に隠れる
    <div style={{ position: "absolute", inset: 0 }}>
      {layers.map(({ path, visible }) => (
        <Img
          key={path}
          src={staticFile(path)}
          style={{
            position: "absolute",
            left: "50%",
            top: `${(-crop.top / (crop.bottom - crop.top)) * 100}%`,
            height: `${(1 / (crop.bottom - crop.top)) * 100}%`,
            width: "auto",
            maxWidth: "none",
            opacity: visible ? 1 : 0,
            transform: `translateX(-50%)${member.flip ? " scaleX(-1)" : ""}`,
          }}
        />
      ))}
    </div>
  ) : (
    <>
      <div style={{ width: 150, height: 150, borderRadius: "50%", backgroundColor: fill, position: "relative" }}>
        {[-1, 1].map((s) => (
          <div key={s} style={{ position: "absolute", top: 58, left: 75 + s * 26 - 9, width: 18, height: 18, borderRadius: "50%", backgroundColor: t.boardInk }} />
        ))}
      </div>
      <div style={{ width: 230, height: 190, borderRadius: "60px 60px 0 0", backgroundColor: fill, marginTop: 12 }} />
    </>
  );
};

const Character: React.FC<{ member: KaisetsuCastMember; dim: boolean; speaking: boolean; emotion?: string }> = ({
  member,
  dim,
  speaking,
  emotion,
}) => {
  const frame = useCurrentFrame();
  const mouthOpen = speaking && Math.floor(frame / MOUTH_FLAP_FRAMES) % 2 === 0;
  const sideStyle: CSSProperties = member.side === "left" ? { left: L.margin } : { right: L.margin };
  return (
    <div
      style={{
        position: "absolute",
        bottom: 0,
        zIndex: 1,
        width: L.characterWidth,
        height: L.characterImageHeight,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        alignItems: "center",
        opacity: dim ? t.idleOpacity : 1,
        ...sideStyle,
      }}
    >
      <CharacterArt member={member} mouthOpen={mouthOpen} emotion={emotion} />
    </div>
  );
};

// 話者が変わるときだけ字幕の枠をフェード(§5.4)させる。同じ話者が続くときは枠を出したまま文字だけ替える
const CaptionPanel: React.FC<PropsWithChildren<{ continues: boolean; style: CSSProperties }>> = ({ continues, style, children }) =>
  continues ? <div style={style}>{children}</div> : <FadeIn style={style}>{children}</FadeIn>;

const Caption: React.FC<{ content: KaisetsuContent; chapterIndex: number; beatIndex: number; layout: KaisetsuBeatLayout }> = ({
  content,
  chapterIndex,
  beatIndex,
  layout,
}) => {
  const beat = content.chapters[chapterIndex].beats[beatIndex];
  return (
    <>
      {beat.lines.map((line, i) => {
        const lineLayout = layout.lines[i];
        const member = content.cast[line.who];
        // 3行に収まるよう、長い字幕だけ左右の余白と行頭禁則を考慮して縮小する。
        const columns = Math.ceil(Array.from(line.text).length / 3) + 1;
        const captionSize = content.fitLongCaptions
          ? Math.min(t.fontSize.caption, Math.floor((W - 2 * L.captionSide - 72) / columns))
          : t.fontSize.caption;
        return (
          <Sequence key={lineLayout.key} from={lineLayout.from} durationInFrames={lineLayout.durationInFrames} layout="none">
            <CaptionPanel
              continues={kaisetsuCaptionContinues(content, chapterIndex, beatIndex, i)}
              style={{
                position: "absolute",
                zIndex: 2,
                top: L.captionTop,
                left: L.captionSide,
                right: L.captionSide,
                padding: "20px 36px 28px",
                borderRadius: 24,
                backgroundColor: t.panel,
                borderTop: `6px solid ${member ? t.cast[member.color] : color.mute}`,
              }}
            >
              <div style={{ ...jp, fontSize: t.fontSize.speaker, color: member ? t.cast[member.color] : color.mute }}>{member?.name ?? line.who}</div>
              <div style={{ ...jp, fontSize: captionSize, color: color.paper, lineHeight: 1.4, lineBreak: "strict" }}>{line.text}</div>
            </CaptionPanel>
          </Sequence>
        );
      })}
    </>
  );
};

const BeatView: React.FC<{
  content: KaisetsuContent;
  chapterIndex: number;
  beatIndex: number;
  beats: KaisetsuBeatLayout[];
}> = ({ content, chapterIndex, beatIndex, beats }) => {
  const layout = beats[beatIndex];
  const chapter = content.chapters[chapterIndex];
  // 板は直前までで最後に board を持つ区切りのものを出す。章の最初で board が無ければ章名を出す
  let board: KaisetsuBoard = { type: "title", text: chapter.title };
  let boardFrom = 0;
  let previous: KaisetsuBoard | undefined;
  for (let b = 0; b <= beatIndex; b++) {
    const candidate = chapter.beats[b].board;
    if (candidate) {
      // 強調する行や項目だけが替わった板は、出し直さずに続けて描く
      if (b === 0 || !sameBoardExceptHighlight(board, candidate)) {
        previous = b === 0 ? undefined : board;
        boardFrom = b;
      }
      board = candidate;
    }
  }
  const boardChanged = boardFrom === beatIndex;
  // 前の区切りから引き継いだ板では、演出を先頭から再生し直さない。
  const origin = beats[boardFrom];
  const clock = { lines: origin.lines, frame: useCurrentFrame() + layout.from - origin.from };
  board = boardAtFrame(board, origin, clock.frame, FPS);
  // 前の板が折れ線や横棒で、この板もそうなら、消さずに形を変えてつなげる
  const morphFrom = boardChanged && previous && canMorphBoards(previous, board) ? previous : undefined;

  return (
    <>
      {morphFrom ? (
        <Board clock={clock} board={board} from={morphFrom} />
      ) : boardChanged && !board.illustration?.gallery ? (
        <FadeIn style={{ position: "absolute", inset: 0 }}>
          <Board clock={clock} board={board} animate />
        </FadeIn>
      ) : (
        <Board clock={clock} board={board} />
      )}
      <Caption content={content} chapterIndex={chapterIndex} beatIndex={beatIndex} layout={layout} />
      <Narration id={content.id} lines={layout.lines} />
    </>
  );
};

export const Kaisetsu: React.FC<KaisetsuProps> = (props) => {
  const { debugSafeArea: _debug, layout: given, ...content } = props;
  const layout: KaisetsuLayout = given ?? buildKaisetsuLayout(content, () => 2, FPS);
  const cues = buildKaisetsuSeCues(content, layout);
  const activeLine = activeKaisetsuLine(content, layout, useCurrentFrame());
  return (
    <AbsoluteFill style={{ backgroundColor: color.ground, width: W }}>
      {content.bgm && <Bgm bgm={content.bgm} durationInFrames={layout.durationInFrames} fps={FPS} />}
      <Se cues={cues} volume={content.seVolume ?? 0.18} />
      {/* Beat/章で再マウントさせず、動画全体で2人を常に同一レイヤーに保持する。 */}
      {Object.entries(content.cast).map(([key, member]) => (
        <Character
          key={key}
          member={member}
          dim={activeLine !== undefined && activeLine.who !== key}
          speaking={activeLine?.who === key}
          emotion={activeLine?.who === key ? activeLine.emotion : undefined}
        />
      ))}
      {content.chapters.map((chapter, c) => {
        const chapterLayout = layout.chapters[c];
        if (!chapterLayout) {
          return null;
        }
        return (
          <Sequence key={c} from={chapterLayout.from} durationInFrames={chapterLayout.durationInFrames}>
            <FadeIn style={{ position: "absolute", top: 36, left: L.margin, ...jp, fontSize: t.fontSize.chip, color: color.paper, backgroundColor: t.chip, borderRadius: 14, padding: "8px 22px" }}>
              {chapter.title}
            </FadeIn>
            {chapter.beats.map((_, b) => {
              const beatLayout = chapterLayout.beats[b];
              const last = b === chapter.beats.length - 1;
              return (
                <Sequence
                  key={b}
                  from={beatLayout.from}
                  durationInFrames={last ? chapterLayout.durationInFrames - beatLayout.from : beatLayout.durationInFrames}
                >
                  <BeatView content={content} chapterIndex={c} beatIndex={b} beats={chapterLayout.beats} />
                </Sequence>
              );
            })}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
