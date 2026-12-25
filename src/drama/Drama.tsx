import type { CSSProperties } from "react";
import { AbsoluteFill, getStaticFiles, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { FadeIn } from "../components/FadeIn";
import { Narration } from "../components/Narration";
import { SafeArea } from "../components/SafeArea";
import { FPS } from "../metadata";
import { color, drama as tokens, fontFamily, fontWeight, safeArea, typography } from "../theme";
import type { DramaLayout, DramaSceneLayout } from "./metadata";
import { fallbackDramaLayout } from "./metadata";
import type { CastMember, Drama as DramaContent, DramaScene } from "./schema";
import { bubbleTails, dramaCredits } from "./schema";

// 劇フォーマットの描画(docs/spec.md §15)。場面の型は open / stage / outro の3つだけで、
// 話ごとのレイアウトは書かない(新しい話は content/*.json を書くだけで作れるようにする)。
// 動きは <FadeIn>(フェード + 4px 上スライド)だけ。話していない人物を薄くするのは不透明度の変化のみ

type DramaProps = DramaContent & { debugSafeArea: boolean; layout?: DramaLayout };

const W = 1080;
const innerLeft = safeArea.left + 10;
const innerRight = W - safeArea.right - 10;
const jp: CSSProperties = { fontFamily: fontFamily.jp, fontWeight: fontWeight.bold };

const staticExists = (path: string): boolean => getStaticFiles().some((f) => f.name === path);

// 舞台に立つ人数ごとの立ち位置(人物の頭の中心)。右端の人物を少し下げて手前に見せる
const SLOTS: Record<number, { x: number; y: number }[]> = {
  1: [{ x: (innerLeft + innerRight) / 2, y: 880 }],
  2: [
    { x: 270, y: 830 },
    { x: 750, y: 900 },
  ],
  3: [
    { x: 210, y: 830 },
    { x: 470, y: 830 },
    { x: 780, y: 920 },
  ],
};

// 今どの台詞の区間か(場面先頭からの相対フレーム)
const activeLineIndex = (frame: number, scene: DramaSceneLayout): number => {
  let index = 0;
  scene.lines.forEach((line, i) => {
    if (frame >= line.from) {
      index = i;
    }
  });
  return index;
};

const Band: React.FC<{ text: string; mode: "prohibit" | "instruct"; top: number; animate: boolean }> = ({
  text,
  mode,
  top,
  animate,
}) => {
  const band = (
    <div
      style={{
        position: "absolute",
        top,
        left: innerLeft,
        right: W - innerRight,
        padding: "28px 24px",
        borderRadius: 28,
        backgroundColor: mode === "prohibit" ? color.prohibit : color.instruct,
        color: color.paper,
        textAlign: "center",
        ...typography.headline,
        lineHeight: 1.25,
      }}
    >
      {text}
    </div>
  );
  return animate ? <FadeIn>{band}</FadeIn> : band;
};

const Figure: React.FC<{ member: CastMember; x: number; y: number; opacity: number }> = ({
  member,
  x,
  y,
  opacity,
}) => {
  const fill = tokens.cast[member.color];
  const f = tokens.figure;
  const imagePath = member.image ? `character/${member.image}` : undefined;
  const hasImage = imagePath !== undefined && staticExists(imagePath);
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: "translateX(-50%)", opacity }}>
      {hasImage ? (
        <Img
          src={staticFile(imagePath)}
          style={{ height: f.imageHeightPx, display: "block", margin: "0 auto", transform: `translateY(-${f.headPx / 2}px)` }}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", transform: `translateY(-${f.headPx / 2}px)` }}>
          <div style={{ width: f.headPx, height: f.headPx, borderRadius: "50%", backgroundColor: fill, position: "relative" }}>
            {[-1, 1].map((side) => (
              <div
                key={side}
                style={{
                  position: "absolute",
                  top: f.headPx * 0.38,
                  left: f.headPx / 2 + side * 20 - 7,
                  width: 14,
                  height: 14,
                  borderRadius: "50%",
                  backgroundColor: tokens.ink,
                }}
              />
            ))}
          </div>
          <div style={{ width: f.bodyWidthPx, height: f.bodyHeightPx, borderRadius: 40, backgroundColor: fill, marginTop: 10 }} />
        </div>
      )}
      <div style={{ ...jp, fontSize: tokens.fontSize.small, color: color.mute, textAlign: "center", whiteSpace: "nowrap", marginTop: hasImage ? 0 : -40 }}>
        {member.name}
      </div>
    </div>
  );
};

const Bubble: React.FC<{
  text: string;
  top: number;
  height: number;
  tailX: number | null; // null なら尾を付けない(その場の誰かの発言ではない)
  tail: "down" | "up";
  background: string;
  textColor: string;
  struck?: boolean;
  caption?: string; // 尾が無いときに出す「〇〇の言葉」
}> = ({ text, top, height, tailX, tail, background, textColor, struck, caption }) => (
  <div style={{ position: "absolute", top, left: innerLeft + 30, right: W - innerRight + 30, height }}>
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: 34,
        backgroundColor: background,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        ...jp,
        fontSize: tokens.fontSize.bubble,
        color: textColor,
        textDecoration: struck ? "line-through" : undefined,
        textDecorationThickness: struck ? 6 : undefined,
        flexDirection: "column",
      }}
    >
      {caption && <div style={{ fontSize: tokens.fontSize.small, textDecoration: "none" }}>{caption}</div>}
      <div>{text}</div>
    </div>
    {tailX !== null && (
    <div
      style={{
        position: "absolute",
        left: tailX - (innerLeft + 30) - 24,
        [tail === "down" ? "top" : "bottom"]: height - 2,
        width: 0,
        height: 0,
        borderLeft: "24px solid transparent",
        borderRight: "24px solid transparent",
        [tail === "down" ? "borderTop" : "borderBottom"]: `40px solid ${background}`,
      }}
    />
    )}
  </div>
);

const Thought: React.FC<{ text: string; x: number; y: number }> = ({ text, x, y }) => {
  const width = 360;
  const left = Math.min(Math.max(x - width + 90, innerLeft + 20), innerRight - width - 20);
  const top = y - 300;
  return (
    <div style={{ position: "absolute", left, top, width }}>
      <div
        style={{
          borderRadius: 60,
          backgroundColor: tokens.thought,
          padding: "16px 20px 22px",
          textAlign: "center",
          boxShadow: `0 -14px 0 -4px ${tokens.thought}, 0 14px 0 -4px ${tokens.thought}`,
        }}
      >
        <div style={{ ...jp, fontSize: tokens.fontSize.small, color: color.mute }}>心の声</div>
        <div style={{ ...jp, fontSize: tokens.fontSize.bubble, color: color.paper }}>{text}</div>
      </div>
      {[16, 11, 7].map((r, i) => (
        <div
          key={r}
          style={{
            position: "absolute",
            left: x - left - r + i * 6,
            top: 150 + i * 30,
            width: r * 2,
            height: r * 2,
            borderRadius: "50%",
            backgroundColor: tokens.thought,
          }}
        />
      ))}
    </div>
  );
};

const Caption: React.FC<{ drama: DramaContent; scene: DramaScene; layout: DramaSceneLayout }> = ({
  drama,
  scene,
  layout,
}) => {
  const frame = useCurrentFrame();
  const index = activeLineIndex(frame, layout);
  const line = scene.lines[index];
  const lineLayout = layout.lines[index];
  if (!line || !lineLayout || frame >= lineLayout.from + lineLayout.durationInFrames) {
    return null;
  }
  const member = drama.cast[line.who];
  const speaker = (member?.name ?? line.who).split("（")[0];
  return (
    <Sequence key={lineLayout.key} from={lineLayout.from} layout="none">
      <FadeIn
        style={{
          position: "absolute",
          left: innerLeft,
          right: W - innerRight,
          bottom: safeArea.bottom + 20,
          padding: "18px 30px 26px",
          borderRadius: 24,
          backgroundColor: tokens.panel,
        }}
      >
        <div style={{ ...jp, fontSize: tokens.fontSize.speaker, color: member ? tokens.cast[member.color] : color.mute }}>
          {line.kind === "inner" ? `${speaker}（心の声）` : speaker}
        </div>
        <div style={{ ...jp, fontSize: tokens.fontSize.caption, color: color.paper, textAlign: "center", lineHeight: 1.35, lineBreak: "strict" }}>
          {line.text}
        </div>
      </FadeIn>
    </Sequence>
  );
};

const SceneView: React.FC<{
  drama: DramaContent;
  scene: DramaScene;
  layout: DramaSceneLayout;
  headlineChanged: boolean;
}> = ({ drama, scene, layout, headlineChanged }) => {
  const frame = useCurrentFrame();
  const index = activeLineIndex(frame, layout);
  const current = scene.lines[index];
  const currentLayout = layout.lines[index];
  const speaking =
    current && currentLayout && frame < currentLayout.from + currentLayout.durationInFrames ? current : undefined;
  const headlineText = drama.headline[scene.headline];

  if (scene.type === "open") {
    const who = drama.cast[scene.lines[0].who];
    return (
      <>
        <Band text={headlineText} mode={scene.headline} top={170} animate={headlineChanged} />
        {scene.label && (
          <FadeIn delay={8} style={{ position: "absolute", top: 380, left: 0, width: W, textAlign: "center", ...typography.headline, color: who ? tokens.cast[who.color] : color.mute }}>
            {scene.label}
          </FadeIn>
        )}
        <FadeIn style={{ position: "absolute", top: 540, left: innerLeft, right: W - innerRight, textAlign: "center" }}>
          {scene.bigText.map((row) => (
            <div key={row} style={{ fontFamily: fontFamily.jp, fontWeight: fontWeight.black, fontSize: tokens.fontSize.big, color: color.paper, lineHeight: 1.36 }}>
              {row}
            </div>
          ))}
        </FadeIn>
      </>
    );
  }

  if (scene.type === "outro") {
    return (
      <>
        <Band text={headlineText} mode={scene.headline} top={620} animate={headlineChanged} />
        <FadeIn style={{ position: "absolute", top: 860, left: 0, width: W, textAlign: "center" }}>
          {dramaCredits(drama).map((credit) => (
            <div key={credit} style={{ fontFamily: fontFamily.mono, fontSize: tokens.fontSize.small, color: color.mute }}>
              {credit}
            </div>
          ))}
        </FadeIn>
      </>
    );
  }

  const slots = SLOTS[scene.cast.length] ?? SLOTS[1];
  const slotOf = (who: string) => slots[scene.cast.indexOf(who)];
  const tails = bubbleTails(scene);
  const tailX = (i: number | null) => (i === null || i < 0 ? null : slots[i].x);
  // 心の声の雲は、その台詞が始まってから場面の終わりまで残す
  const thought = scene.lines
    .slice(0, index + 1)
    .reverse()
    .find((l) => l.kind === "inner" && l.thought);

  return (
    <>
      <Band text={headlineText} mode={scene.headline} top={170} animate={headlineChanged} />
      <div style={{ position: "absolute", top: tokens.stage.top, bottom: 1920 - tokens.stage.bottom, left: innerLeft, right: W - innerRight, borderRadius: 36, backgroundColor: tokens.card }} />
      {scene.quote && (
        <FadeIn>
          <Bubble
            text={scene.quote.text}
            top={tokens.stage.top + 50}
            height={tails.quote === null ? 140 : 120}
            tailX={tailX(tails.quote)}
            tail="down"
            caption={tails.quote === null ? `${(drama.cast[scene.quote.who]?.name ?? scene.quote.who).split("（")[0]}の言葉` : undefined}
            background={scene.quote.state === "active" ? color.prohibit : tokens.bubbleDim}
            textColor={scene.quote.state === "active" ? color.paper : color.mute}
            struck={scene.quote.state === "struck"}
          />
        </FadeIn>
      )}
      {scene.answer ? (
        <FadeIn delay={6}>
          <Bubble text={scene.answer.text} top={tokens.stage.top + 210} height={100} tailX={tailX(tails.answer)} tail="down" background={color.instruct} textColor={color.paper} />
        </FadeIn>
      ) : (
        scene.label && (
          <FadeIn style={{ position: "absolute", top: tokens.stage.top + 200, left: innerLeft + 30, ...jp, fontSize: tokens.fontSize.small, color: color.mute }}>
            {scene.label}
          </FadeIn>
        )
      )}
      {scene.cast.map((key, i) => {
        const member = drama.cast[key];
        if (!member) {
          return null;
        }
        const dim = speaking && speaking.kind !== "mono" && speaking.who !== key;
        return (
          <FadeIn key={key}>
            <Figure member={member} x={slots[i].x} y={slots[i].y} opacity={dim ? tokens.figure.idleOpacity : 1} />
          </FadeIn>
        );
      })}
      {thought && scene.cast.includes(thought.who) && (
        <Sequence from={layout.lines[scene.lines.indexOf(thought)].from} layout="none">
          <FadeIn>
            <Thought text={thought.thought ?? ""} x={slotOf(thought.who).x} y={slotOf(thought.who).y} />
          </FadeIn>
        </Sequence>
      )}
    </>
  );
};

export const Drama: React.FC<DramaProps> = (props) => {
  const { debugSafeArea, layout: given, ...content } = props;
  const layout = given ?? fallbackDramaLayout(content, FPS);

  return (
    <AbsoluteFill style={{ backgroundColor: color.ground }}>
      {content.scenes.map((scene, s) => {
        const sceneLayout = layout.scenes[s];
        if (!sceneLayout) {
          return null;
        }
        const headlineChanged = s === 0 || content.scenes[s - 1].headline !== scene.headline;
        return (
          <Sequence key={s} from={sceneLayout.from} durationInFrames={sceneLayout.durationInFrames}>
            <SafeArea debug={debugSafeArea}>
              <SceneView drama={content} scene={scene} layout={sceneLayout} headlineChanged={headlineChanged} />
              <Caption drama={content} scene={scene} layout={sceneLayout} />
            </SafeArea>
            <Narration id={content.id} lines={sceneLayout.lines} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
