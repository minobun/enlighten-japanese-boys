import { Img, getStaticFiles, staticFile, useVideoConfig } from "remotion";
import type { KaisetsuBeatLayout } from "./metadata";
import type { BoardMotion } from "./schema";
import { fontFamily } from "../theme";

export type BoardClock = { frame: number; lines: KaisetsuBeatLayout["lines"] };

export const cueProgress = (
  clock: BoardClock,
  cue: { line: number; offsetSec: number; durationSec: number } | undefined,
  fps: number,
) => {
  if (!cue) return 0;
  const start = clock.lines[cue.line - 1].from + cue.offsetSec * fps;
  const t = Math.max(0, Math.min(1, (clock.frame - start) / (cue.durationSec * fps)));
  return t * t * (3 - 2 * t);
};

// 拡大率や出力解像度で破線の長さが変わらないよう、描画中は円弧、完了後は閉じた円を使う。
export const focusRing = (cx: number, cy: number, r: number, progress: number, ry = r) => {
  if (progress >= 1 && ry !== r) return <ellipse cx={cx} cy={cy} rx={r} ry={ry} vectorEffect="non-scaling-stroke" />;
  if (progress >= 1) return <circle cx={cx} cy={cy} r={r} vectorEffect="non-scaling-stroke" />;
  const angle = progress * Math.PI * 2;
  const x = cx + r * Math.sin(angle);
  const y = cy - ry * Math.cos(angle);
  return <path d={`M ${cx} ${cy - ry} A ${r} ${ry} 0 ${progress > 0.5 ? 1 : 0} 1 ${x} ${y}`} vectorEffect="non-scaling-stroke" />;
};

export const highlightShape = (mark: NonNullable<BoardMotion["highlight"]>, width: number, height: number, progress: number) => {
  const cx = mark.x * width;
  const cy = mark.y * height;
  const rx = mark.rx * width;
  const ry = mark.ry * height;
  if (mark.shape === "band") {
    return <rect x={cx - rx} y={cy - ry} width={2 * rx * progress} height={2 * ry}
      rx={ry * 0.55} fill="#ffd32e" opacity={0.65} />;
  }
  if (mark.shape === "glow") {
    return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#ff8663" opacity={progress * 0.52}
      style={{ filter: `blur(${ry * 0.22}px)` }} />;
  }
  return focusRing(cx, cy, rx, progress, ry);
};

export const MovingIllustration: React.FC<{
  motion: BoardMotion;
  clock: BoardClock;
  src: string;
  alt: string;
}> = ({ motion, clock, src, alt }) => {
  const { fps } = useVideoConfig();
  const { width, height, zoom, circle, highlight, compare } = motion;
  const afterPath = compare && `illustrations/${compare.after.file}`;
  const afterSrc = afterPath && getStaticFiles().some(f => f.name === afterPath) ? staticFile(afterPath) : undefined;
  const split = afterSrc ? cueProgress(clock, compare, fps) : 0;
  const reveal = Math.max(0, (split - 0.55) / 0.45);
  const draw = cueProgress(clock, circle ?? highlight, fps);
  const focus = cueProgress(clock, zoom, fps) * (1 - split);
  const scale = 1 + focus * ((zoom?.scale ?? 1) - 1);
  const shift = (coordinate = 0.5) => (0.5 - coordinate) * 100 * focus * scale;
  const label = (text: string, color: string) => (
    <div style={{ position: "absolute", inset: "auto 0 0", opacity: reveal, color, fontSize: 32,
      fontFamily: fontFamily.jp, fontWeight: 800, textAlign: "center", lineHeight: "48px" }}>{text}</div>
  );

  // 画像と円の座標系を共通にし、縦長・横長の余白を座標に含めない。
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", minHeight: 0, flex: "1 1 auto", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: `0 ${split * 51}% 0 0` }}>
        <div style={{ position: "absolute", inset: `0 0 ${split * 54}px`, containerType: "size", borderRadius: 24, overflow: "hidden", display: "grid", placeItems: "center" }}>
          <div style={{ position: "relative", width: `min(100cqw, ${100 * width / height}cqh)`, aspectRatio: `${width} / ${height}`,
            transform: `translate(${shift(zoom?.x)}%, ${shift(zoom?.y)}%) scale(${scale})` }}>
            <Img src={src} alt={alt} style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }} />
            {draw > 0 && (
              <svg viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
                <g fill="none" stroke={highlight && highlight.shape !== "ellipse" ? "none" : "#df2638"} strokeWidth={highlight ? 5 : 7} strokeLinecap="round">
                  {circle && focusRing(circle.x * width, circle.y * height, circle.radius * Math.min(width, height), draw)}
                  {highlight && highlightShape(highlight, width, height, draw)}
                </g>
              </svg>
            )}
          </div>
        </div>
        {compare && label(compare.beforeLabel, "#b62434")}
      </div>
      {compare && afterSrc && (
        <div style={{ position: "absolute", inset: "0 0 0 51%", opacity: reveal, transform: `translateX(${(1 - reveal) * 30}%)` }}>
          <Img src={afterSrc} alt={compare.after.alt} style={{ width: "100%", height: "calc(100% - 54px)", objectFit: "contain" }} />
          {label(compare.afterLabel, "#147253")}
        </div>
      )}
    </div>
  );
};
