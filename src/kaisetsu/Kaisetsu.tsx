import type { CSSProperties } from "react";
import { AbsoluteFill, getStaticFiles, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Bgm } from "../components/Bgm";
import { Se } from "../components/Se";
import { FadeIn } from "../components/FadeIn";
import { Narration } from "../components/Narration";
import { FPS } from "../metadata";
import { color, fontFamily, fontWeight, kaisetsu as t } from "../theme";
import type { KaisetsuBeatLayout, KaisetsuLayout, KaisetsuProps } from "./metadata";
import { buildKaisetsuLayout } from "./metadata";
import { buildKaisetsuSeCues } from "./se";
import { buildCharacterImageLayers } from "./character-layers";
import type { Kaisetsu as KaisetsuContent, KaisetsuBoard, KaisetsuCastMember } from "./schema";

// 解説フォーマットの描画(docs/spec.md §16)。画面の型は1つだけ:
// 上に板(題・実話の一言・大きな一言・箇条書き・NGとOK)、下の左右にボケ役と解説役、その間に字幕。
// 動きは <FadeIn>(フェード + 4px 上スライド)だけ。話していない側は不透明度を下げるだけ

const W = t.width;
const L = t.layout;
const jp: CSSProperties = { fontFamily: fontFamily.jp, fontWeight: fontWeight.bold };
const staticExists = (path: string) => getStaticFiles().some((f) => f.name === path);

const activeIndex = (frame: number, beat: KaisetsuBeatLayout): number => {
  let index = -1;
  beat.lines.forEach((line, i) => {
    if (frame >= line.from && frame < line.from + line.durationInFrames) {
      index = i;
    }
  });
  return index;
};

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
const BoardText: React.FC<{ board: TextBoard; compact?: boolean }> = ({ board, compact = false }) => {
  const box: CSSProperties = compact
    ? { ...boardBox, position: "relative", top: 0, left: 0, right: 0, width: "100%", height: "100%", borderRadius: 0, padding: "18px 12px" }
    : boardBox;
  const size = (px: number) => compact ? Math.round(px * 0.62) : px;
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
    return (
      <div style={box}>
        <div style={{ ...jp, fontWeight: fontWeight.black, fontSize: size(t.fontSize.big), lineHeight: 1.25, color: tone }}>{board.text}</div>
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
const Board: React.FC<{ board: KaisetsuBoard }> = ({ board }) => {
  const illustration = board.illustration;
  const imagePath = illustration ? `illustrations/${illustration.file}` : undefined;
  if (!illustration || !imagePath || !staticExists(imagePath)) {
    if (board.type === "illustration") {
      return <BoardText board={{ type: "big", text: board.caption ?? board.illustration.alt, tone: "neutral" }} />;
    }
    return <BoardText board={board} />;
  }
  if (board.type === "illustration") {
    return (
      <div style={{ ...boardBox, gap: 16, padding: "24px 40px" }}>
        <Img src={staticFile(imagePath)} alt={illustration.alt}
          style={{ width: "100%", flex: "1 1 0", minHeight: 0, objectFit: "contain" }} />
        {board.caption && <div style={{ ...jp, fontSize: t.fontSize.point, flexShrink: 0 }}>{board.caption}</div>}
      </div>
    );
  }
  return (
    <div style={{ ...boardBox, flexDirection: illustration.side === "left" ? "row-reverse" : "row", gap: 24, padding: "24px 40px" }}>
      <div style={{ flex: "1 1 0", minWidth: 0, height: "100%" }}>
        <BoardText board={board} compact />
      </div>
      <div style={{ width: "40%", height: "100%", flexShrink: 0 }}>
        <Img src={staticFile(imagePath)} alt={illustration.alt}
          style={{ width: "100%", height: "100%", objectFit: "contain" }} />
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

const Character: React.FC<{ member: KaisetsuCastMember; dim: boolean; speaking: boolean; emotion?: string }> = ({
  member,
  dim,
  speaking,
  emotion,
}) => {
  const frame = useCurrentFrame();
  const mouthOpen = speaking && Math.floor(frame / MOUTH_FLAP_FRAMES) % 2 === 0;
  const closedPath = member.imageDir ? characterImage(member.imageDir, emotion, false) : undefined;
  const openPath = member.imageDir ? characterImage(member.imageDir, emotion, true) : undefined;
  const bodyPath = member.imageDir ? characterBody(member.imageDir, emotion) : undefined;
  const layers = buildCharacterImageLayers(bodyPath, closedPath, openPath, mouthOpen);
  const crop = member.crop && member.crop.bottom > member.crop.top ? member.crop : DEFAULT_CROP;
  const fill = t.cast[member.color];
  const sideStyle: CSSProperties = member.side === "left" ? { left: L.margin } : { right: L.margin };
  return (
    <div
      style={{
        position: "absolute",
        bottom: 0,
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
      {layers.length > 0 ? (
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
      )}
    </div>
  );
};

const Caption: React.FC<{ content: KaisetsuContent; beat: KaisetsuContent["chapters"][number]["beats"][number]; layout: KaisetsuBeatLayout }> = ({
  content,
  beat,
  layout,
}) => {
  return (
    <>
      {beat.lines.map((line, i) => {
        const lineLayout = layout.lines[i];
        const member = content.cast[line.who];
        return (
          <Sequence key={lineLayout.key} from={lineLayout.from} durationInFrames={lineLayout.durationInFrames} layout="none">
            <FadeIn
              style={{
                position: "absolute",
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
              <div style={{ ...jp, fontSize: t.fontSize.caption, color: color.paper, lineHeight: 1.4, lineBreak: "strict" }}>{line.text}</div>
            </FadeIn>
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
  layout: KaisetsuBeatLayout;
}> = ({ content, chapterIndex, beatIndex, layout }) => {
  const frame = useCurrentFrame();
  const chapter = content.chapters[chapterIndex];
  const beat = chapter.beats[beatIndex];
  // 板は直前までで最後に board を持つ区切りのものを出す。章の最初で board が無ければ章名を出す
  let board: KaisetsuBoard = { type: "title", text: chapter.title };
  let boardFrom = 0;
  for (let b = 0; b <= beatIndex; b++) {
    const candidate = chapter.beats[b].board;
    if (candidate) {
      board = candidate;
      boardFrom = b;
    }
  }
  const speaking = activeIndex(frame, layout);
  const speakerKey = speaking >= 0 ? beat.lines[speaking].who : undefined;
  const boardChanged = boardFrom === beatIndex;

  return (
    <>
      {boardChanged ? (
        <FadeIn style={{ position: "absolute", inset: 0 }}>
          <Board board={board} />
        </FadeIn>
      ) : (
        <Board board={board} />
      )}
      {Object.entries(content.cast).map(([key, member]) => (
        <Character
          key={key}
          member={member}
          dim={speakerKey !== undefined && speakerKey !== key}
          speaking={speakerKey === key}
          emotion={speakerKey === key && speaking >= 0 ? beat.lines[speaking].emotion : undefined}
        />
      ))}
      <Caption content={content} beat={beat} layout={layout} />
      <Narration id={content.id} lines={layout.lines} />
    </>
  );
};

export const Kaisetsu: React.FC<KaisetsuProps> = (props) => {
  const { debugSafeArea: _debug, layout: given, ...content } = props;
  const layout: KaisetsuLayout = given ?? buildKaisetsuLayout(content, () => 2, FPS);
  const cues = buildKaisetsuSeCues(content, layout);
  return (
    <AbsoluteFill style={{ backgroundColor: color.ground, width: W }}>
      {content.bgm && <Bgm bgm={content.bgm} durationInFrames={layout.durationInFrames} fps={FPS} />}
      <Se cues={cues} volume={content.seVolume ?? 0.18} />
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
                  <BeatView content={content} chapterIndex={c} beatIndex={b} layout={beatLayout} />
                </Sequence>
              );
            })}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
