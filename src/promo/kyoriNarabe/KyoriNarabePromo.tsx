import type { CSSProperties, ReactNode } from "react";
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
import { BASE, cities, CONTINENT_NAME, type City, fmt, kmFromBase, MAX_KM } from "./data";
import { color, continentColor, font, layout } from "./theme";

// 距離ならべ(https://minobun.github.io/kyori-narabe/)の15秒紹介動画。
// ゲーム画面を React で描き直し、2問ぶんのプレイ(正解1回・1つズレ1回)を見せて URL で締める。
// プレイ内容はゲームの出題ルール(既存の都市と300km以上離れた都市だけが出る)に沿っている。

export type KyoriNarabePromoProps = {
  // public/bgm/ に置いた音源のファイル名。置かれていなければ無音のまま書き出す
  bgmFile: string;
  bgmVolume: number;
  url: string;
};

export const kyoriNarabePromoDefaults: KyoriNarabePromoProps = {
  bgmFile: "kyori-narabe.mp3",
  bgmVolume: 0.5,
  url: "minobun.github.io/kyori-narabe",
};

// ---- タイムライン(全450フレーム = 15秒) ----
const INTRO = { from: 0, dur: 54 };
const Q1 = { from: 54, dur: 156 };
const Q3 = { from: 210, dur: 150 };
const END = { from: 360, dur: 90 };

// ---- ゲーム画面の論理座標(幅540) ----
const H = {
  boardTop: 290,
  card: 50,
  slotBlock: 50,
  slot: 40,
  sp: 8,
  missBlock: 44,
  trayTop: 727,
  buttonCenterY: 796,
};

const D = (c: City) => kmFromBase(c);

// ================= 共通パーツ =================

const SeaBackground: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(120% 80% at 50% 0%, ${color.glow}, transparent 60%),
        linear-gradient(${color.grid} 2px, transparent 2px) 0 0/75px 75px,
        linear-gradient(90deg, ${color.grid} 2px, transparent 2px) 0 0/75px 75px,
        ${color.sea}`,
    }}
  />
);

const Caption: React.FC<{ text: string }> = ({ text }) => (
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
      style={{
        fontFamily: font.display,
        fontSize: 72,
        lineHeight: 1.3,
        color: color.white,
        textAlign: "center",
        textShadow: `5px 5px 0 ${color.ink}`,
        whiteSpace: "pre-line",
      }}
    >
      {text}
    </FadeIn>
  </AbsoluteFill>
);

// シーン頭の6フレームフェード
const SceneFade: React.FC<{ children: ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

const useDrop = (start: number) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - start, fps, config: { damping: 11, stiffness: 160 } });
  return {
    opacity: interpolate(frame - start, [0, 4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    transform: `translateY(${(1 - p) * -40}px) rotate(${(1 - p) * -6}deg)`,
  };
};

// ================= ゲーム画面のパーツ =================

const Band: React.FC<{ c: City | null; w: number }> = ({ c, w }) => (
  <div style={{ flex: "none", width: w, background: c ? continentColor[c.continent] : color.gold }} />
);

const Card: React.FC<{ c: City | null; isNew?: boolean; dropAt?: number; tilt?: number }> = ({
  c,
  isNew = false,
  dropAt = 0,
  tilt = 0,
}) => {
  const drop = useDrop(dropAt);
  const isBase = c === null;
  const base: CSSProperties = {
    height: H.card,
    display: "flex",
    alignItems: "stretch",
    background: isBase ? color.gold : color.paper,
    color: color.ink,
    border: `2.5px solid ${color.ink}`,
    borderRadius: 9,
    boxShadow: isNew ? `0 0 0 4px ${color.gold}, 0 3px 0 4px ${color.ink}` : `0 3px 0 ${color.ink}`,
    overflow: "hidden",
    transform: `rotate(${tilt}deg)`,
  };
  return (
    <div style={isNew ? { ...drop } : undefined}>
      <div style={base}>
        {isBase ? (
          <div style={{ flex: "none", width: 34, display: "grid", placeItems: "center", background: color.ink }}>
            <svg width="16" height="22" viewBox="0 0 16 22">
              <path
                d="M8 1a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z"
                fill={color.gold}
                stroke={color.paper}
                strokeWidth="1.5"
              />
              <circle cx="8" cy="8" r="2.6" fill={color.ink} />
            </svg>
          </div>
        ) : (
          <Band c={c} w={10} />
        )}
        <div
          style={{
            flex: 1,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            padding: "0 12px",
          }}
        >
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ fontFamily: font.display, fontSize: 19 }}>{isBase ? BASE.name : c.name}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: isBase ? color.ink : color.cardSub }}>
              {isBase ? "スタート地点" : `${c.country}・${CONTINENT_NAME[c.continent]}`}
            </div>
          </div>
          <div style={{ fontWeight: 900, fontSize: 17, fontVariantNumeric: "tabular-nums" }}>
            {isBase ? "0km" : `${fmt(D(c))}km`}
          </div>
        </div>
      </div>
    </div>
  );
};

const Slot: React.FC<{ selected: boolean; cityName: string }> = ({ selected, cityName }) => (
  <div style={{ height: H.slotBlock, padding: `${(H.slotBlock - H.slot) / 2}px 0` }}>
    <div
      style={{
        height: H.slot,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: selected ? `3px solid ${color.gold}` : `2px dashed ${color.slotLine}`,
        borderRadius: 9,
        background: selected ? color.slotSel : "transparent",
        color: selected ? color.white : color.slotText,
        fontWeight: 900,
        fontSize: selected ? 15 : 14,
      }}
    >
      {selected ? (
        <>
          <span
            style={{
              background: color.paper,
              color: color.ink,
              border: `2px solid ${color.ink}`,
              borderRadius: 6,
              padding: "2px 10px",
              marginRight: 8,
              fontFamily: font.display,
              fontSize: 15,
              transform: "rotate(-2deg)",
            }}
          >
            {cityName}
          </span>
          ここに入れる
        </>
      ) : (
        "ここ？"
      )}
    </div>
  </div>
);

const Miss: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame - at, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ height: H.missBlock, padding: "5px 0", opacity }}>
      <div
        style={{
          height: H.missBlock - 10,
          display: "flex",
          alignItems: "center",
          gap: 8,
          border: `2.5px dashed ${color.red}`,
          borderRadius: 9,
          padding: "0 12px",
          fontWeight: 900,
          fontSize: 14,
          background: color.missBg,
        }}
      >
        <span
          style={{
            display: "grid",
            placeItems: "center",
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: color.red,
            color: color.white,
            fontSize: 13,
          }}
        >
          ×
        </span>
        あなたが入れた場所
      </div>
    </div>
  );
};

type Pip = "ok" | "ng" | "now" | "";

const Header: React.FC<{ score: number; scorePopAt: number | null; pips: Pip[]; track: TrackMark[] }> = ({
  score,
  scorePopAt,
  pips,
  track,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop =
    scorePopAt === null
      ? 1
      : 1 + 0.25 * Math.max(0, 1 - spring({ frame: frame - scorePopAt, fps, config: { damping: 9 } })) *
          (frame >= scorePopAt ? 1 : 0);
  return (
    <div style={{ position: "absolute", top: 14, left: 16, right: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, height: 62 }}>
        <div>
          <div style={{ fontFamily: font.display, fontSize: 30, lineHeight: 1.05, textShadow: `3px 3px 0 ${color.ink}` }}>
            距離ならべ
          </div>
          <div style={{ marginTop: 4, fontSize: 14, fontWeight: 700, color: color.sub }}>ロンドンから近い順に並べよう</div>
        </div>
        <div
          style={{
            width: 62,
            height: 62,
            borderRadius: "50%",
            background: color.gold,
            color: color.ink,
            border: `3px solid ${color.ink}`,
            boxShadow: `0 4px 0 ${color.ink}`,
            display: "grid",
            placeItems: "center",
            textAlign: "center",
            lineHeight: 1,
            transform: `scale(${pop})`,
          }}
        >
          <div>
            <div style={{ fontFamily: font.display, fontSize: 26 }}>{score}</div>
            <div style={{ fontSize: 11, fontWeight: 900 }}>点</div>
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
        {pips.map((p, i) => (
          <span
            key={i}
            style={{
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: `2px solid ${color.ink}`,
              background: p === "ok" ? color.green : p === "ng" ? color.red : p === "now" ? color.paper : color.pipEmpty,
              boxShadow: p === "now" ? `0 0 0 3px ${color.gold}` : undefined,
            }}
          />
        ))}
      </div>
      <Track marks={track} />
    </div>
  );
};

type TrackMark = { c: City | null; appearAt?: number };

const Track: React.FC<{ marks: TrackMark[] }> = ({ marks }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ticks = [];
  for (let k = 1; k <= 8; k++) {
    const p = ((k * 2500) / MAX_KM) * 100;
    ticks.push(<span key={`t${k}`} style={{ position: "absolute", top: 0, bottom: 16, width: 2, left: `${p}%`, background: color.tick }} />);
    if (k % 2 === 0)
      ticks.push(
        <span
          key={`l${k}`}
          style={{
            position: "absolute",
            bottom: 1,
            left: `${p}%`,
            transform: k === 8 ? "translateX(-105%)" : "translateX(-50%)",
            fontSize: 11,
            fontWeight: 900,
            whiteSpace: "nowrap",
          }}
        >
          {(k * 2500) / 10000}万km
        </span>,
      );
  }
  return (
    <div
      style={{
        position: "relative",
        marginTop: 14,
        height: 46,
        background: color.paper2,
        border: `3px solid ${color.ink}`,
        borderRadius: 10,
        boxShadow: `0 4px 0 ${color.ink}`,
        color: color.ink,
      }}
    >
      <span style={{ position: "absolute", bottom: 1, left: "1%", fontSize: 11, fontWeight: 900 }}>0</span>
      {ticks}
      {marks.map((m, i) => {
        const isBase = m.c === null;
        const isNew = m.appearAt !== undefined;
        const s = isNew ? spring({ frame: frame - (m.appearAt ?? 0), fps, config: { damping: 10 } }) : 1;
        const left = isBase ? 2 : Math.max(2, Math.min(98, (D(m.c as City) / MAX_KM) * 100));
        const size = isNew ? 22 : 16;
        return (
          <span
            key={i}
            style={{
              position: "absolute",
              top: isNew ? 4 : 7,
              left: `${left}%`,
              width: size,
              height: size,
              marginLeft: -size / 2,
              borderRadius: isBase ? 3 : "50%",
              border: `2px solid ${color.ink}`,
              background: isBase ? color.gold : continentColor[(m.c as City).continent],
              transform: `${isBase ? "rotate(45deg) " : ""}scale(${s})`,
              boxShadow: isNew ? `0 0 0 3px ${color.paper}, 0 0 0 5px ${color.ink}` : undefined,
            }}
          />
        );
      })}
    </div>
  );
};

const QuestionCard: React.FC<{ c: City; no: number; revealAt: number }> = ({ c, no, revealAt }) => {
  const frame = useCurrentFrame();
  const revealed = frame >= revealAt;
  const shown = interpolate(frame, [revealAt, revealAt + 14], [0, D(c)], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  return (
    <div style={{ position: "absolute", top: 180, left: 16, right: 16, height: 90 }}>
      <div
        style={{
          height: "100%",
          display: "flex",
          background: color.paper,
          color: color.ink,
          border: `3px solid ${color.ink}`,
          borderRadius: 12,
          boxShadow: `0 6px 0 ${color.ink}`,
          transform: "rotate(-1.6deg)",
          overflow: "hidden",
        }}
      >
        <Band c={c} w={14} />
        <div style={{ flex: 1, padding: "8px 14px" }}>
          <span
            style={{
              display: "inline-block",
              fontSize: 12,
              fontWeight: 900,
              background: color.ink,
              color: color.paper,
              borderRadius: 4,
              padding: "1px 7px",
            }}
          >
            お題 {no}/10
          </span>
          <div style={{ fontFamily: font.display, fontSize: 32, lineHeight: 1.1, margin: "4px 0 0" }}>{c.name}</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: color.where }}>
            {c.country}・{CONTINENT_NAME[c.continent]}
          </div>
        </div>
        <div
          style={{
            flex: "none",
            minWidth: 110,
            display: "grid",
            placeItems: "center",
            padding: "0 14px",
            borderLeft: `3px dashed ${color.dashed}`,
            fontFamily: font.display,
            fontSize: 26,
            textAlign: "center",
            lineHeight: 1,
          }}
        >
          <div>
            {revealed ? fmt(shown) : "？"}
            <div style={{ fontFamily: font.body, fontWeight: 900, fontSize: 11 }}>km</div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Tray: React.FC<{
  msg: ReactNode;
  msgTone: "" | "ok" | "ng";
  button: string;
  disabled: boolean;
  pressAt: number;
}> = ({ msg, msgTone, button, disabled, pressAt }) => {
  const frame = useCurrentFrame();
  const pressed = frame >= pressAt && frame < pressAt + 4;
  return (
    <div
      style={{
        position: "absolute",
        top: H.trayTop,
        left: 0,
        right: 0,
        bottom: 0,
        background: color.ink,
        borderTop: `4px solid ${color.paper2}`,
        borderRadius: "14px 14px 0 0",
        padding: "10px 16px 12px",
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 15, minHeight: 24, marginBottom: 8, whiteSpace: "nowrap" }}>
        {msgTone ? (
          <span
            style={{
              fontFamily: font.display,
              fontSize: 18,
              marginRight: 6,
              color: msgTone === "ok" ? color.okText : color.ngText,
            }}
          >
            {msgTone === "ok" ? "正解！ +1点" : "おしい！ 1つズレ"}
          </span>
        ) : null}
        {msg}
      </div>
      <div
        style={{
          height: 54,
          display: "grid",
          placeItems: "center",
          border: `3px solid ${color.black}`,
          borderRadius: 12,
          background: disabled ? color.disabled : color.gold,
          color: disabled ? color.disabledText : color.ink,
          fontFamily: font.display,
          fontSize: 19,
          boxShadow: pressed ? `0 1px 0 ${color.black}` : `0 5px 0 ${color.black}`,
          transform: pressed ? "translateY(4px)" : undefined,
        }}
      >
        {button}
      </div>
    </div>
  );
};

type Waypoint = { f: number; x: number; y: number };

// 画面をタップする指の代わりの丸。waypoints の間をなめらかに動き、taps のフレームで波紋を出す
const Pointer: React.FC<{ waypoints: Waypoint[]; taps: number[]; hideAt: number }> = ({ waypoints, taps, hideAt }) => {
  const frame = useCurrentFrame();
  const fs = waypoints.map((w) => w.f);
  const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) } as const;
  const x = interpolate(frame, fs, waypoints.map((w) => w.x), ease);
  const y = interpolate(frame, fs, waypoints.map((w) => w.y), ease);
  const opacity =
    interpolate(frame, [fs[0], fs[0] + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    interpolate(frame, [hideAt, hideAt + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lastTap = taps.filter((t) => frame >= t).pop();
  const since = lastTap === undefined ? 99 : frame - lastTap;
  const press = since < 5 ? 0.82 : 1;
  const ring = interpolate(since, [0, 12], [0.6, 2], { extrapolateRight: "clamp" });
  const ringOpacity = interpolate(since, [0, 12], [0.9, 0], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          width: 44,
          height: 44,
          left: -22,
          top: -22,
          borderRadius: "50%",
          border: `4px solid ${color.tapRing}`,
          transform: `scale(${ring})`,
          opacity: ringOpacity,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 34,
          height: 34,
          left: -17,
          top: -17,
          borderRadius: "50%",
          background: color.paper,
          border: `3px solid ${color.ink}`,
          boxShadow: `0 4px 0 ${color.ink}`,
          transform: `scale(${press})`,
        }}
      />
    </div>
  );
};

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
      color: color.white,
      fontFamily: font.body,
      fontSize: 16,
      lineHeight: 1.5,
    }}
  >
    {children}
  </div>
);

// ボードの1行
type Row =
  | { kind: "card"; c: City | null; isNew?: boolean }
  | { kind: "slot"; selected: boolean }
  | { kind: "sp" }
  | { kind: "miss" };

const Board: React.FC<{ rows: Row[]; cityName: string; revealAt: number }> = ({ rows, cityName, revealAt }) => (
  <div style={{ position: "absolute", top: H.boardTop, left: 16, right: 16 }}>
    {rows.map((r, i) => {
      if (r.kind === "card")
        return <Card key={i} c={r.c} isNew={r.isNew} dropAt={revealAt} tilt={i % 4 === 0 ? -0.5 : i % 4 === 2 ? 0.6 : 0} />;
      if (r.kind === "slot") return <Slot key={i} selected={r.selected} cityName={cityName} />;
      if (r.kind === "miss") return <Miss key={i} at={revealAt} />;
      return <div key={i} style={{ height: H.sp }} />;
    })}
  </div>
);

// ================= シーン =================

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const title = spring({ frame: frame - 2, fps, config: { damping: 10, stiffness: 140 } });
  const fanned: { c: City | null; rot: number; x: number; y: number; at: number }[] = [
    { c: null, rot: -4, x: 190, y: 1060, at: 12 },
    { c: cities.paris, rot: 3, x: 250, y: 1210, at: 18 },
    { c: cities.newYork, rot: -2, x: 170, y: 1360, at: 24 },
    { c: cities.sydney, rot: 4, x: 240, y: 1510, at: 30 },
  ];
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: 520,
          left: 0,
          right: 0,
          textAlign: "center",
          color: color.white,
          transform: `scale(${0.6 + 0.4 * title})`,
          opacity: Math.min(1, title * 2),
        }}
      >
        <div style={{ fontFamily: font.display, fontSize: 170, lineHeight: 1.05, textShadow: `9px 9px 0 ${color.ink}` }}>
          距離ならべ
        </div>
        <div style={{ fontFamily: font.body, fontWeight: 900, fontSize: 52, marginTop: 28, color: color.sub }}>
          ロンドンから近い順に並べよう
        </div>
      </div>
      {fanned.map((f, i) => (
        <FanCard key={i} {...f} />
      ))}
    </AbsoluteFill>
  );
};

const FanCard: React.FC<{ c: City | null; rot: number; x: number; y: number; at: number }> = ({ c, rot, x, y, at }) => {
  const drop = useDrop(at);
  return (
    <div style={{ position: "absolute", left: x, top: y, ...drop }}>
      <div style={{ transform: `scale(1.7) rotate(${rot}deg)`, transformOrigin: "top left", width: 380, color: color.ink, fontFamily: font.body }}>
        <Card c={c} />
      </div>
    </div>
  );
};

const QuestionOne: React.FC = () => {
  const frame = useCurrentFrame();
  const city = cities.nairobi;
  const tapSlot = 40;
  const press = 74;
  const reveal = 78;
  const selected = frame >= tapSlot;
  const revealed = frame >= reveal;
  const rows: Row[] = revealed
    ? [
        { kind: "card", c: null },
        { kind: "sp" },
        { kind: "card", c: city, isNew: true },
        { kind: "sp" },
        { kind: "card", c: cities.tokyo },
        { kind: "sp" },
      ]
    : [
        { kind: "card", c: null },
        { kind: "slot", selected },
        { kind: "card", c: cities.tokyo },
        { kind: "slot", selected: false },
      ];
  const slot0Y = H.boardTop + H.card + H.slotBlock / 2;
  return (
    <GameFrame>
      <Header
        score={frame >= reveal + 8 ? 1 : 0}
        scorePopAt={reveal + 8}
        pips={[revealed ? "ok" : "now", "", "", "", "", "", "", "", "", ""]}
        track={[{ c: null }, { c: cities.tokyo }, ...(revealed ? [{ c: city, appearAt: reveal }] : [])]}
      />
      <QuestionCard c={city} no={1} revealAt={reveal} />
      <Board rows={rows} cityName={city.name} revealAt={reveal} />
      <Tray
        msgTone={revealed ? "ok" : ""}
        msg={revealed ? `${city.name}まで${fmt(D(city))}kmでした。` : selected ? "よければ決定。ほかの隙間も選び直せます。" : `${city.name}は、どこに入る？`}
        button={revealed ? "次のお題へ" : selected ? "これで決定" : "隙間を選んでね"}
        disabled={!selected && !revealed}
        pressAt={press}
      />
      <Pointer
        waypoints={[
          { f: 16, x: 470, y: 560 },
          { f: tapSlot, x: 300, y: slot0Y },
          { f: 54, x: 300, y: slot0Y },
          { f: press, x: 300, y: H.buttonCenterY },
        ]}
        taps={[tapSlot, press]}
        hideAt={reveal + 4}
      />
    </GameFrame>
  );
};

const QuestionThree: React.FC = () => {
  const frame = useCurrentFrame();
  const city = cities.seoul;
  const tapSlot = 36;
  const press = 68;
  const reveal = 72;
  const selected = frame >= tapSlot;
  const revealed = frame >= reveal;
  const line = [cities.newYork, cities.nairobi, cities.tokyo];
  // 正解は ナイロビ と 東京 の間(2番目の隙間)。プレイヤーは東京の後ろ(3番目)に入れて1つズレ
  const rows: Row[] = revealed
    ? [
        { kind: "card", c: null },
        { kind: "sp" },
        { kind: "card", c: line[0] },
        { kind: "sp" },
        { kind: "card", c: line[1] },
        { kind: "sp" },
        { kind: "card", c: city, isNew: true },
        { kind: "sp" },
        { kind: "card", c: line[2] },
        { kind: "miss" },
      ]
    : [
        { kind: "card", c: null },
        { kind: "slot", selected: false },
        { kind: "card", c: line[0] },
        { kind: "slot", selected: false },
        { kind: "card", c: line[1] },
        { kind: "slot", selected: false },
        { kind: "card", c: line[2] },
        { kind: "slot", selected },
      ];
  const slot3Y = H.boardTop + 4 * H.card + 3 * H.slotBlock + H.slotBlock / 2;
  const diff = Math.abs(D(cities.tokyo) - D(city));
  return (
    <GameFrame>
      <Header
        score={2}
        scorePopAt={null}
        pips={["ok", "ok", revealed ? "ng" : "now", "", "", "", "", "", "", ""]}
        track={[{ c: null }, ...line.map((c) => ({ c })), ...(revealed ? [{ c: city, appearAt: reveal }] : [])]}
      />
      <QuestionCard c={city} no={3} revealAt={reveal} />
      <Board rows={rows} cityName={city.name} revealAt={reveal} />
      <Tray
        msgTone={revealed ? "ng" : ""}
        msg={
          revealed
            ? `となりの東京とは、たった${fmt(diff)}km差。`
            : selected
              ? "よければ決定。ほかの隙間も選び直せます。"
              : `${city.name}は、どこに入る？`
        }
        button={revealed ? "次のお題へ" : selected ? "これで決定" : "隙間を選んでね"}
        disabled={!selected && !revealed}
        pressAt={press}
      />
      <Pointer
        waypoints={[
          { f: 14, x: 470, y: 420 },
          { f: tapSlot, x: 300, y: slot3Y },
          { f: 50, x: 300, y: slot3Y },
          { f: press, x: 300, y: H.buttonCenterY },
        ]}
        taps={[tapSlot, press]}
        hideAt={reveal + 4}
      />
    </GameFrame>
  );
};

const EndCard: React.FC<{ url: string }> = ({ url }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = spring({ frame, fps, config: { damping: 11, stiffness: 140 } });
  const u = spring({ frame: frame - 12, fps, config: { damping: 12 } });
  const bounce = 1 + 0.03 * Math.sin((frame / fps) * Math.PI * 2);
  return (
    <AbsoluteFill style={{ alignItems: "center", color: color.white, fontFamily: font.body }}>
      <div
        style={{
          marginTop: 480,
          fontFamily: font.display,
          fontSize: 170,
          lineHeight: 1.05,
          textShadow: `9px 9px 0 ${color.ink}`,
          transform: `scale(${0.6 + 0.4 * t})`,
        }}
      >
        距離ならべ
      </div>
      <div style={{ display: "flex", gap: 24, marginTop: 50 }}>
        {["全10問の地理クイズ", "ブラウザですぐ遊べる"].map((s) => (
          <FadeIn key={s} delay={8}>
            <div
              style={{
                fontWeight: 900,
                fontSize: 40,
                background: color.ink,
                color: color.paper,
                borderRadius: 14,
                padding: "10px 26px",
              }}
            >
              {s}
            </div>
          </FadeIn>
        ))}
      </div>
      <div
        style={{
          marginTop: 110,
          background: color.paper,
          color: color.ink,
          border: `6px solid ${color.ink}`,
          borderRadius: 24,
          boxShadow: `0 12px 0 ${color.ink}`,
          padding: "34px 44px",
          textAlign: "center",
          transform: `scale(${(0.8 + 0.2 * u) * bounce}) rotate(-1.5deg)`,
          opacity: Math.min(1, u * 2),
        }}
      >
        <div style={{ fontWeight: 900, fontSize: 34, color: color.where }}>あそんでみてね</div>
        <div style={{ fontWeight: 900, fontSize: 52, marginTop: 6 }}>{url}</div>
      </div>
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

const captions: { from: number; dur: number; text: string }[] = [
  { from: 0, dur: 54, text: "世界の都市を、\n近い順に並べるだけ" },
  { from: 54, dur: 78, text: "ナイロビは、\nどこに入る？" },
  { from: 132, dur: 78, text: "答えると、\n距離が明かされる" },
  { from: 210, dur: 72, text: "並ぶほど、\n隙間がせまくなる" },
  { from: 282, dur: 78, text: `東京とたった${fmt(Math.abs(D(cities.tokyo) - D(cities.seoul)))}km差。\nくやしい！` },
  { from: 360, dur: 90, text: "あなたは何点\nとれる？" },
];

export const KyoriNarabePromo: React.FC<KyoriNarabePromoProps> = ({ bgmFile, bgmVolume, url }) => {
  return (
    <AbsoluteFill style={{ fontFamily: font.body }}>
      <SeaBackground />
      <Sequence from={INTRO.from} durationInFrames={INTRO.dur}>
        <SceneFade>
          <Intro />
        </SceneFade>
      </Sequence>
      <Sequence from={Q1.from} durationInFrames={Q1.dur}>
        <SceneFade>
          <QuestionOne />
        </SceneFade>
      </Sequence>
      <Sequence from={Q3.from} durationInFrames={Q3.dur}>
        <SceneFade>
          <QuestionThree />
        </SceneFade>
      </Sequence>
      <Sequence from={END.from} durationInFrames={END.dur}>
        <SceneFade>
          <EndCard url={url} />
        </SceneFade>
      </Sequence>
      {captions.map((c) => (
        <Sequence key={c.from} from={c.from} durationInFrames={c.dur}>
          <Caption text={c.text} />
        </Sequence>
      ))}
      <PromoBgm file={bgmFile} volume={bgmVolume} />
    </AbsoluteFill>
  );
};
