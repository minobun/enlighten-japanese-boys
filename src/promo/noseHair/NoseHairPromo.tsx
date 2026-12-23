import type { ReactNode } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  getStaticFiles,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FadeIn } from "../../components/FadeIn";
import { Voice, type VoiceLine } from "../Voice";
import { Face, faces, type FaceSpec } from "./Face";
import { color, font, layout } from "./theme";

// 鼻毛検問官(https://minobun.github.io/nose-hair-inspector/)の15秒紹介動画。
// ゲーム画面を React で描き直し、2人の検問(通過・拒否)と「あなた自身も検問します」のオチを見せて URL で締める。

export type NoseHairPromoProps = {
  // public/bgm/ に置いた音源のファイル名。置かれていなければ無音のまま書き出す
  bgmFile: string;
  bgmVolume: number;
  url: string;
};

export const noseHairPromoDefaults: NoseHairPromoProps = {
  bgmFile: "nose-hair-inspector.mp3",
  bgmVolume: 0.5,
  url: "minobun.github.io/nose-hair-inspector",
};

// ---- タイムライン(全450フレーム = 15秒) ----
const INTRO = { from: 0, dur: 60 };
const P1 = { from: 60, dur: 90 };
const P2 = { from: 150, dur: 90 };
const TWIST = { from: 240, dur: 84 };
const END = { from: 324, dur: 126 };

// ---- ゲーム画面の論理座標(幅480) ----
const G = {
  pad: 20,
  hudTop: 20,
  hudH: 54,
  timerTop: 86,
  cardTop: 128,
  faceW: 230,
  buttonsTop: 586,
  buttonsH: 84,
  passX: 126,
  rejectX: 354,
};
const buttonY = G.buttonsTop + G.buttonsH / 2;

const TIME_LIMIT = 3;

// ================= 共通パーツ =================

const Background: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(90% 55% at 50% 45%, ${color.spot}, transparent 70%), ${color.bg}`,
    }}
  />
);

// instant: 最初のフレームから見せる(タイムラインのサムネイルになるため)
const Caption: React.FC<{ text: string; tone?: "accent" | "white"; instant?: boolean }> = ({ text, tone = "white", instant = false }) => (
  <AbsoluteFill
    style={{
      top: layout.captionTop,
      height: layout.captionHeight,
      bottom: "auto",
      alignItems: "center",
      justifyContent: "center",
      padding: "0 60px",
    }}
  >
    <FadeIn
      delay={instant ? -6 : 0}
      style={{
        fontFamily: font.display,
        fontSize: 76,
        lineHeight: 1.3,
        color: tone === "accent" ? color.accent : color.white,
        textAlign: "center",
        textShadow: `5px 5px 0 ${color.ink}`,
        whiteSpace: "pre-line",
      }}
    >
      {text}
    </FadeIn>
  </AbsoluteFill>
);

const SceneFade: React.FC<{ children: ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

const usePop = (start: number, damping = 10) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping, stiffness: 170 } });
};

// 絵文字フォントに頼らないよう、ゲームの ✅ / ❌ はSVGで描く
const Mark: React.FC<{ kind: "ok" | "ng"; size: number }> = ({ kind, size }) => (
  <svg width={size} height={size} viewBox="0 0 40 40">
    <rect x={2} y={2} width={36} height={36} rx={8} fill={kind === "ok" ? color.pass : color.reject} />
    {kind === "ok" ? (
      <path d="M11 21 L18 28 L30 13" fill="none" stroke={color.white} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <path d="M13 13 L27 27 M27 13 L13 27" fill="none" stroke={color.white} strokeWidth={5} strokeLinecap="round" />
    )}
  </svg>
);

const GameFrame: React.FC<{ children: ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      top: layout.gameTop,
      left: (layout.width - layout.gameWidth * layout.gameScale) / 2,
      width: layout.gameWidth,
      height: layout.gameHeight,
      transform: `scale(${layout.gameScale})`,
      transformOrigin: "top left",
      color: color.text,
      fontFamily: font.body,
    }}
  >
    {children}
  </div>
);

const Hud: React.FC<{ score: number; no: number; time: number }> = ({ score, no, time }) => {
  const cell = (label: string, value: string, warn = false) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <span style={{ fontSize: 10.5, color: color.muted, letterSpacing: 1 }}>{label}</span>
      <span style={{ fontSize: 21, fontWeight: 700, lineHeight: 1, color: warn ? color.reject : color.text }}>{value}</span>
    </div>
  );
  return (
    <div
      style={{
        position: "absolute",
        top: G.hudTop,
        left: G.pad,
        right: G.pad,
        height: G.hudH,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        background: color.bgCard,
        borderRadius: 12,
        padding: "0 16px",
        border: `1px solid ${color.borderSoft}`,
      }}
    >
      {cell("スコア", String(score))}
      {cell("残り", `${no}/10`)}
      {cell("時間", time.toFixed(1), time <= 1)}
    </div>
  );
};

const TimerBar: React.FC<{ ratio: number }> = ({ ratio }) => (
  <div
    style={{
      position: "absolute",
      top: G.timerTop,
      left: G.pad,
      right: G.pad,
      height: 8,
      background: color.timerTrack,
      borderRadius: 4,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        height: "100%",
        width: `${ratio * 100}%`,
        background: `linear-gradient(90deg, ${color.reject}, ${color.accent}, ${color.passText})`,
        borderRadius: 4,
      }}
    />
  </div>
);

const FaceCard: React.FC<{ s: FaceSpec; enterAt?: number }> = ({ s, enterAt = 0 }) => {
  const p = usePop(enterAt, 14);
  return (
    <div
      style={{
        position: "absolute",
        top: G.cardTop,
        left: (layout.gameWidth - (G.faceW + 40)) / 2,
        padding: 20,
        background: color.bgCard,
        borderRadius: 16,
        border: `2px solid ${color.border}`,
        boxShadow: `0 4px 20px ${color.shadow}`,
        opacity: Math.min(1, p * 1.5),
        transform: `scale(${0.85 + 0.15 * p}) translateY(${(1 - p) * 20}px)`,
      }}
    >
      <Face s={s} width={G.faceW} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: -32, textAlign: "center", fontSize: 13.5, color: color.muted, letterSpacing: 1 }}>
        この人の鼻毛は？
      </div>
    </div>
  );
};

const Buttons: React.FC<{ pressed: "pass" | "reject" | null; pressAt: number }> = ({ pressed, pressAt }) => {
  const frame = useCurrentFrame();
  const down = (k: "pass" | "reject") => pressed === k && frame >= pressAt && frame < pressAt + 5;
  const btn = (k: "pass" | "reject") => (
    <div
      style={{
        flex: 1,
        height: G.buttonsH,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        borderRadius: 16,
        background: k === "pass" ? color.pass : color.reject,
        color: color.white,
        fontWeight: 700,
        letterSpacing: 1,
        transform: down(k) ? "scale(0.95)" : undefined,
      }}
    >
      <Mark kind={k === "pass" ? "ok" : "ng"} size={30} />
      <span style={{ fontSize: 14 }}>{k === "pass" ? "通過" : "拒否"}</span>
    </div>
  );
  return (
    <div style={{ position: "absolute", top: G.buttonsTop, left: G.pad, right: G.pad, display: "flex", gap: 16 }}>
      {btn("pass")}
      {btn("reject")}
    </div>
  );
};

// ゲームのフィードバック画面(色付きの全面 + アイコン + 一言 + 点数)
const Feedback: React.FC<{ at: number; kind: "ok" | "ng"; mark: "ok" | "ng"; message: string; points: string }> = ({
  at,
  kind,
  mark,
  message,
  points,
}) => {
  const frame = useCurrentFrame();
  const p = usePop(at, 9);
  if (frame < at) return null;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: kind === "ok" ? color.okTint : color.ngTint,
        backdropFilter: "blur(3px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        borderRadius: 18,
      }}
    >
      <div style={{ transform: `scale(${0.5 + 0.5 * p})`, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <Mark kind={mark} size={84} />
        <div style={{ fontSize: 28, fontWeight: 900, color: color.white, textShadow: `0 2px 8px ${color.shadow}` }}>{message}</div>
        <div
          style={{
            fontSize: 20,
            fontWeight: 700,
            padding: "6px 20px",
            borderRadius: 20,
            background: kind === "ok" ? color.okPill : color.ngPill,
            color: kind === "ok" ? color.passText : color.reject,
          }}
        >
          {points}
        </div>
      </div>
    </div>
  );
};

const Pointer: React.FC<{ from: [number, number]; to: [number, number]; start: number; tapAt: number }> = ({
  from,
  to,
  start,
  tapAt,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, tapAt], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const x = from[0] + (to[0] - from[0]) * t;
  const y = from[1] + (to[1] - from[1]) * t;
  const opacity =
    interpolate(frame, [start, start + 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    interpolate(frame, [tapAt + 6, tapAt + 10], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const since = frame - tapAt;
  const press = since >= 0 && since < 5 ? 0.82 : 1;
  const ring = interpolate(since, [0, 10], [0.6, 2], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ringOpacity = since < 0 ? 0 : interpolate(since, [0, 10], [0.9, 0], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity }}>
      <div
        style={{
          position: "absolute",
          width: 40,
          height: 40,
          left: -20,
          top: -20,
          borderRadius: "50%",
          border: `4px solid ${color.white}`,
          transform: `scale(${ring})`,
          opacity: ringOpacity,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 30,
          height: 30,
          left: -15,
          top: -15,
          borderRadius: "50%",
          background: color.white,
          border: `3px solid ${color.ink}`,
          boxShadow: `0 4px 0 ${color.ink}`,
          transform: `scale(${press})`,
        }}
      />
    </div>
  );
};

// 鼻のあたりを拡大して見せる虫めがね(演出用。ゲーム本体にはない)
const Magnifier: React.FC<{ s: FaceSpec; at: number }> = ({ s, at }) => {
  const p = usePop(at, 11);
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const size = 150;
  // カード内の鼻の位置(Face の viewBox 160 → 幅230 に拡大)
  const k = G.faceW / 160;
  const noseX = (layout.gameWidth - (G.faceW + 40)) / 2 + 20 + 80 * k;
  const noseY = G.cardTop + 20 + 111 * k;
  const mx = 392;
  const my = 252;
  return (
    <>
      <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: p }} width={1} height={1}>
        <line x1={noseX} y1={noseY} x2={mx} y2={my} stroke={color.accent} strokeWidth={3} strokeDasharray="6 5" />
        <circle cx={noseX} cy={noseY} r={18} fill="none" stroke={color.accent} strokeWidth={3} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: mx - size / 2,
          top: my - size / 2,
          width: size,
          height: size,
          borderRadius: "50%",
          overflow: "hidden",
          border: `6px solid ${color.accent}`,
          boxShadow: `0 0 24px ${color.accentGlow}, 0 6px 0 ${color.ink}`,
          background: s.skin,
          transform: `scale(${p})`,
        }}
      >
        <Face s={s} width={size} zoomNose />
      </div>
    </>
  );
};

// ================= シーン =================

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // 1フレーム目から顔とタイトルが見えている状態で始め、少し遅れて鼻を丸で示す
  const settle = 1 + 0.04 * Math.max(0, 1 - frame / 10);
  const ring = spring({ frame: frame - 22, fps, config: { damping: 9 } });
  const pulse = 1 + 0.06 * Math.sin(((frame - 22) / fps) * Math.PI * 4);
  const faceW = 520;
  const k = faceW / 160;
  return (
    <AbsoluteFill style={{ alignItems: "center", color: color.text, fontFamily: font.body }}>
      <div
        style={{
          marginTop: 440,
          fontFamily: font.display,
          fontSize: 150,
          color: color.accent,
          textShadow: `0 4px 30px ${color.accentGlow}, 8px 8px 0 ${color.ink}`,
          transform: `scale(${settle})`,
        }}
      >
        鼻毛検問官
      </div>
      <div style={{ marginTop: 50, position: "relative" }}>
        <div style={{ padding: 36, background: color.bgCard, borderRadius: 40, border: `4px solid ${color.border}`, boxShadow: `0 10px 40px ${color.shadow}` }}>
          <Face s={faces.title} width={faceW} />
        </div>
        {frame >= 22 ? (
          <div
            style={{
              position: "absolute",
              left: 36 + 80 * k - 75,
              top: 36 + 108 * k - 75,
              width: 150,
              height: 150,
              borderRadius: "50%",
              border: `8px solid ${color.reject}`,
              transform: `scale(${(0.4 + 0.6 * ring) * pulse})`,
              opacity: Math.min(1, ring * 1.5),
            }}
          />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

const Checkpoint: React.FC<{
  s: FaceSpec;
  no: number;
  scoreBefore: number;
  answer: "pass" | "reject";
  tapAt: number;
  magnifyAt?: number;
  feedback: { message: string; mark: "ok" | "ng" };
}> = ({ s, no, scoreBefore, answer, tapAt, magnifyAt, feedback }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsed = Math.min(frame, tapAt) / fps;
  const time = Math.max(0, TIME_LIMIT - elapsed);
  const fbAt = tapAt + 3;
  const score = frame >= fbAt + 18 ? scoreBefore + 10 : scoreBefore;
  return (
    <GameFrame>
      <Hud score={score} no={no} time={time} />
      <TimerBar ratio={time / TIME_LIMIT} />
      <FaceCard s={s} />
      {magnifyAt !== undefined ? <Magnifier s={s} at={magnifyAt} /> : null}
      <Buttons pressed={answer} pressAt={tapAt} />
      <Pointer
        from={[answer === "pass" ? 60 : 420, 470]}
        to={[answer === "pass" ? G.passX : G.rejectX, buttonY]}
        start={tapAt - 18}
        tapAt={tapAt}
      />
      <Feedback at={fbAt} kind="ok" mark={feedback.mark} message={feedback.message} points="+10点" />
    </GameFrame>
  );
};

const Twist: React.FC = () => {
  const frame = useCurrentFrame();
  const line = (at: number) => ({
    opacity: interpolate(frame, [at, at + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    transform: `translateY(${interpolate(frame, [at, at + 8], [20, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px)`,
  });
  const face = usePop(30, 12);
  const res = usePop(52, 9);
  const shake = frame >= 52 && frame < 64 ? Math.sin(frame * 2.2) * 6 : 0;
  return (
    <GameFrame>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, paddingTop: 90, textAlign: "center" }}>
        <div style={{ fontSize: 22, ...line(2) }}>最後に…</div>
        <div
          style={{
            fontSize: 31,
            fontWeight: 900,
            color: color.accent,
            textShadow: `0 0 20px ${color.accentGlow}`,
            lineHeight: 1.35,
            ...line(14),
          }}
        >
          あなた自身も
          <br />
          検問します！
        </div>
        <div style={{ height: 300, display: "grid", placeItems: "center", opacity: face, transform: `scale(${0.7 + 0.3 * face}) translateX(${shake}px)` }}>
          <Face s={faces.player} width={250} />
        </div>
        {frame >= 52 ? (
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              padding: "12px 24px",
              borderRadius: 16,
              background: color.ngPill,
              color: color.reject,
              border: `2px solid ${color.ngBorder}`,
              transform: `scale(${0.5 + 0.5 * res})`,
            }}
          >
            鼻毛あり！あなたも要ケア！
          </div>
        ) : null}
      </div>
    </GameFrame>
  );
};

const EndCard: React.FC<{ url: string }> = ({ url }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = usePop(0, 11);
  const u = usePop(14, 12);
  const bounce = 1 + 0.03 * Math.sin((frame / fps) * Math.PI * 2);
  // 「整えて、かっこよくいこうぜ！」の声に合わせて、場面の頭で鼻毛が引っ込み、笑顔になる
  const grow = interpolate(frame, [4, 14], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const shine = spring({ frame: frame - 14, fps, config: { damping: 8 } });
  const endFace: FaceSpec = { ...faces.player, mouth: frame >= 14 ? "smile" : "frown" };
  return (
    <AbsoluteFill style={{ alignItems: "center", color: color.text, fontFamily: font.body }}>
      <div style={{ marginTop: 470, position: "relative", transform: `scale(${0.7 + 0.3 * t})`, opacity: Math.min(1, t * 2) }}>
        <div style={{ padding: 22, background: color.bgCard, borderRadius: 28, border: `4px solid ${color.border}` }}>
          <Face s={endFace} width={280} grow={grow} />
        </div>
        {frame >= 14 ? (
          <div
            style={{
              position: "absolute",
              right: -30,
              top: -30,
              fontFamily: font.display,
              fontSize: 40,
              color: color.ink,
              background: color.accent,
              borderRadius: 999,
              padding: "6px 20px",
              transform: `scale(${shine}) rotate(8deg)`,
            }}
          >
            清潔！
          </div>
        ) : null}
      </div>
      <div
        style={{
          marginTop: 40,
          fontFamily: font.display,
          fontSize: 140,
          color: color.accent,
          textShadow: `0 4px 30px ${color.accentGlow}, 8px 8px 0 ${color.ink}`,
          transform: `scale(${0.7 + 0.3 * t})`,
        }}
      >
        鼻毛検問官
      </div>
      <div style={{ display: "flex", gap: 22, marginTop: 30 }}>
        {["1人3秒で見抜け", "全10人を検問"].map((s) => (
          <FadeIn key={s} delay={8}>
            <div style={{ fontWeight: 900, fontSize: 40, background: color.bgCard2, color: color.text, borderRadius: 14, padding: "10px 26px" }}>{s}</div>
          </FadeIn>
        ))}
      </div>
      <div
        style={{
          marginTop: 70,
          background: color.text,
          color: color.bg,
          borderRadius: 24,
          border: `6px solid ${color.accent}`,
          boxShadow: `0 12px 0 ${color.ink}`,
          padding: "30px 40px",
          textAlign: "center",
          transform: `scale(${(0.8 + 0.2 * u) * bounce}) rotate(-1.5deg)`,
          opacity: Math.min(1, u * 2),
        }}
      >
        <div style={{ fontWeight: 900, fontSize: 34, color: color.bgCard2 }}>あそんでみてね</div>
        <div style={{ fontWeight: 900, fontSize: 44, marginTop: 6 }}>{url}</div>
      </div>
      <div style={{ position: "absolute", bottom: 60, right: 60, fontSize: 30, fontWeight: 700, color: color.muted }}>VOICEVOX:青山龍星</div>
    </AbsoluteFill>
  );
};

// ================= 本体 =================

const PromoBgm: React.FC<{ file: string; volume: number }> = ({ file, volume }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const path = `bgm/${file}`;
  if (!getStaticFiles().some((f) => f.name === path)) return null;
  const v = interpolate(frame, [0, 8, durationInFrames - fps, durationInFrames], [0, volume, volume, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return <Audio src={staticFile(path)} volume={v} />;
};

const captions: { from: number; dur: number; text: string; tone?: "accent" | "white" }[] = [
  { from: 0, dur: 60, text: "この人、\n通してOK？" },
  { from: 60, dur: 90, text: "1人3秒。\n出てなければ通過" },
  { from: 150, dur: 90, text: "待て。\n鼻毛が出てる！" },
  { from: 240, dur: 84, text: "最後は、\nあなたの番" },
  { from: 324, dur: 62, text: "整えて、\nかっこよくいこうぜ！", tone: "accent" },
  { from: 386, dur: 64, text: "今すぐ\nチェックだ！", tone: "accent" },
];

// 青山龍星のナレーション。場面ごとに1本ずつ(台詞と話速は scripts/promo-voice.sh)
const voiceLines: VoiceLine[] = [
  { at: 2, file: "nose-1.wav", text: "この人、通してOKか？" },
  { at: 90, file: "nose-2.wav", text: "よし、清潔。通過だ！" },
  { at: 166, file: "nose-3.wav", text: "待て。鼻毛が出てるぞ！" },
  { at: 244, file: "nose-4.wav", text: "お前の鼻毛は、出てないか？" },
  { at: 326, file: "nose-6.wav", text: "整えて、かっこよくいこうぜ！" },
  { at: 387, file: "nose-7.wav", text: "鼻毛検問官、今すぐチェックだ。" },
];

export const NoseHairPromo: React.FC<NoseHairPromoProps> = ({ bgmFile, bgmVolume, url }) => (
  <AbsoluteFill style={{ fontFamily: font.body }}>
    <Background />
    <Sequence from={INTRO.from} durationInFrames={INTRO.dur}>
      <Intro />
    </Sequence>
    <Sequence from={P1.from} durationInFrames={P1.dur}>
      <SceneFade>
        <Checkpoint
          s={faces.clean}
          no={1}
          scoreBefore={0}
          answer="pass"
          tapAt={26}
          feedback={{ message: "清潔！通過！", mark: "ok" }}
        />
      </SceneFade>
    </Sequence>
    <Sequence from={P2.from} durationInFrames={P2.dur}>
      <SceneFade>
        <Checkpoint
          s={faces.subtle}
          no={2}
          scoreBefore={10}
          answer="reject"
          tapAt={62}
          magnifyAt={16}
          feedback={{ message: "鼻毛発見！拒否！", mark: "ng" }}
        />
      </SceneFade>
    </Sequence>
    <Sequence from={TWIST.from} durationInFrames={TWIST.dur}>
      <SceneFade>
        <Twist />
      </SceneFade>
    </Sequence>
    <Sequence from={END.from} durationInFrames={END.dur}>
      <SceneFade>
        <EndCard url={url} />
      </SceneFade>
    </Sequence>
    {captions.map((c) => (
      <Sequence key={c.from} from={c.from} durationInFrames={c.dur}>
        <Caption text={c.text} tone={c.tone} instant={c.from === 0} />
      </Sequence>
    ))}
    <Voice lines={voiceLines} />
    <PromoBgm file={bgmFile} volume={bgmVolume * 0.4} />
  </AbsoluteFill>
);
