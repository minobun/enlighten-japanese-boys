import { z } from "zod";
import { layoutTimeline } from "./timeline";

// 解説フォーマット(docs/spec.md §16)。ボケ役と解説役の掛け合いで、実話を1つずつ章にして解説する横長の長尺動画。
// 新しい回は content/private/*.json(実話を含むのでコミットしない)を書くだけで作れる。章ごとのレイアウトは書かない

const castColorSchema = z.enum(["green", "warm", "pink", "blue"]);

const castMemberSchema = z.object({
  name: z.string(), // 字幕に出す名前(例: "ずんだもん")
  role: z.enum(["boke", "explain"]), // boke: ボケ役 / explain: 解説しながら突っ込む役
  speaker: z.number().int(), // VOICEVOX の話者 ID
  speedScale: z.number().optional(),
  // 声の前の無音(秒、話速で割られる)。話速を上げると頭の子音や SE と重なるので、その回だけ伸ばせるようにする。省略時は 0.1
  prePhonemeLength: z.number().min(0).max(1.5).optional(),
  credit: z.string(), // 例: "VOICEVOX:ずんだもん"
  color: castColorSchema,
  side: z.enum(["left", "right"]),
  // public/character/ の下のフォルダ名。中に mouth_close.png と mouth_open.png を置くと、話している間だけ口を開け閉めする
  // (nyanko3141592/remotion-voicevox-template と同じファイル名。表情差分は {表情}_close.png / {表情}_open.png)。無ければ図形で描く
  imageDir: z.string().optional(),
  // 立ち絵のどこからどこまでを見せるか(画像の高さに対する割合、0 が上端)。胸から上を見せるのが既定。
  // キャラごとに絵の大きさや頭の位置が違うので、ここで合わせる(docs/spec.md §16.1)
  crop: z.object({ top: z.number().min(0).max(1), bottom: z.number().min(0).max(1) }).optional(),
  flip: z.boolean().optional(), // 左右反転(キャラを画面の内側に向けたいとき)
});

// 手元の SE 素材（public/se の既存3種）を、区切りまたは台詞の先頭で再生する。
const kaisetsuSeSchema = z.enum(["stamp", "switch", "page"]);
const kaisetsuBgmSchema = z.object({
  file: z.string().regex(/^[^/\\:]+\.(mp3|wav|ogg|m4a)$/i, "public/bgm の音源ファイル名を指定するのだ"),
  volume: z.number().min(0).max(1).default(0.08),
});

const lineSchema = z.object({
  who: z.string(),
  emotion: z.string().optional(), // 立ち絵の表情差分(例: "surprised")。ファイルが無ければ通常の顔
  se: kaisetsuSeSchema.optional(), // 台詞の先頭。指定したときだけ鳴らす
  text: z.string(), // 字幕と、指定がない場合の読み上げ文
  speechText: z.string().trim().min(1).optional(), // 漢字の誤読修正用。字幕は text のまま
});

// public/illustrations/ 内の利用許諾を確認済みの画像のみ。URL・絶対パス・親ディレクトリは禁止。
const imageSchema = z.object({
  file: z.string().refine((file) => {
    const parts = file.split("/");
    return parts.every((part) => part.length > 0 && part !== "." && part !== ".." && !/[\\:%?#\x00-\x1f]/.test(part)) &&
      /\.(png|jpe?g|webp|svg)$/i.test(file);
  }, "public/illustrations 内の画像を相対パスで指定するのだ"),
  alt: z.string().min(1),
  credit: z.string().min(1).optional(), // 配布元が要求する表記。必要ならURLも含める
});

// line はこの板を指定した beat 内の台詞番号（1始まり）。座標は元画像に対する割合。
const cue = {
  line: z.number().int().positive(),
  offsetSec: z.number().nonnegative().default(0),
  durationSec: z.number().positive().default(0.45),
};
const position = { x: z.number().min(0).max(1), y: z.number().min(0).max(1) };
const motionSchema = z.strictObject({
  width: z.number().positive(),
  height: z.number().positive(),
  zoom: z.strictObject({ ...cue, ...position, scale: z.number().min(1).max(10) }).optional(),
  circle: z.strictObject({ ...cue, ...position, radius: z.number().positive().max(1) }).optional(),
  highlight: z.strictObject({
    ...cue, ...position,
    shape: z.enum(["band", "ellipse", "glow"]),
    rx: z.number().positive().max(1),
    ry: z.number().positive().max(1),
  }).optional(),
  compare: z.strictObject({
    ...cue,
    after: imageSchema,
    beforeLabel: z.string().min(1).max(10).default("Before"),
    afterLabel: z.string().min(1).max(10).default("After"),
  }).optional(),
}).refine(m => m.zoom || m.circle || m.highlight || m.compare, "演出を1つ以上指定してください")
  .refine(m => !(m.circle && m.highlight), "circle と highlight は片方だけ指定してください");
export type BoardMotion = z.infer<typeof motionSchema>;

const quadrant = z.enum(["top left", "top right", "bottom left", "bottom right"]);
const galleryItem = z.union([quadrant, imageSchema.extend({ quadrant })]);
const stillSchema = imageSchema.extend({
  quadrant: quadrant.optional(),
  gallery: z.strictObject({
    order: z.array(galleryItem).min(2).max(4),
    expandSec: z.number().nonnegative().optional(),
  }).refine(g => g.order.length === (g.expandSec === undefined ? 2 : 4), "2枚から4枚に増やす場合は expandSec を指定してください").optional(),
  side: z.enum(["left", "right"]).optional(),
}).refine(s => !(s.quadrant && s.gallery), "quadrant と gallery は片方だけ指定してください");
const illustrationSchema = stillSchema.safeExtend({
  motion: motionSchema.optional(),
});
const optionalIllustration = illustrationSchema.optional();

// 公開できる一次資料だけ。実話の内部メモ (sources) とは別。リンク先は取得せず、表示と概要欄に使用する。
const citationSchema = z.object({
  title: z.string().min(1).max(64),
  url: z.string().max(2048).refine((value) => {
    if (/\s/.test(value)) return false;
    try {
      const url = new URL(value);
      return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    } catch { return false; }
  }, "公開資料の https/http URL を指定するのだ"),
  date: z.string().min(1).max(20).optional(),
  page: z.string().min(1).max(20).optional(), // PDFのページや表番号 (例: "p. 5")
});
const citationFields = { citations: z.array(citationSchema).min(1).max(2).optional() };
const tableCell = z.string().max(24);
const tableSchema = z.object({
  type: z.literal("table"),
  heading: z.string().min(1).max(36),
  unit: z.string().min(1).max(24).optional(),
  columns: z.array(z.string().min(1).max(16)).min(2).max(4),
  rows: z.array(z.array(tableCell).min(2).max(4)).min(1).max(5),
  highlightRow: z.number().int().min(0).optional(),
  // 表は全幅で見せる。イラストは別 board を使う。
  illustration: z.never().optional(),
  ...citationFields,
});

const chartPoints = z.array(z.object({
  x: z.number().min(-1e12).max(1e12),
  y: z.number().min(-1e12).max(1e12),
})).min(2).max(121);
const chartSchema = z.object({
  type: z.literal("chart"),
  heading: z.string().min(1).max(36),
  kind: z.enum(["bar", "line"]),
  xLabel: z.string().min(1).max(28),
  yLabel: z.string().min(1).max(28),
  // 1本だけなら points。複数の線を重ねるときは series(line のみ、2〜4本)。どちらか片方を書く
  points: chartPoints.optional(),
  series: z.array(z.object({
    name: z.string().min(1).max(16), // 凡例に出す名前
    points: chartPoints,
    dashed: z.boolean().optional(), // 点線で描く
    color: z.number().int().min(0).max(8).optional(), // 色(kaisetsu.chart.palette の番号)。同じ会社は板をまたいで同じ番号にする
  })).min(2).max(4).optional(),
  color: z.number().int().min(0).max(8).optional(), // points で描く1本のグラフの色の番号
  yMin: z.number().optional(), // 折れ線だけ。縦軸をこの値から始める(0から始めないときは note にそう書く)
  note: z.string().min(1).max(60).optional(), // 板の下に小さく出す一言(計算の仕方・区分の変わり目など)
  // 注目する点(最大3つ)。series は線の番号(0始まり、1本なら省略)、x はその線にある点の x
  marks: z.array(z.strictObject({
    series: z.number().int().min(0).optional(),
    x: z.number(),
    text: z.string().min(1).max(16),
  })).max(3).optional(),
  illustration: z.never().optional(),
  ...citationFields,
});

// 項目(会社名など)ごとの横棒グラフ。items を上から並べ、series を書くと1項目に2〜3本の棒を並べる。
// 値は棒の先に数字で出す(decimals 桁、valueSuffix を後ろに付ける。signed で増減の+を付ける)
const barsSchema = z.object({
  type: z.literal("bars"),
  heading: z.string().min(1).max(36),
  unit: z.string().min(1).max(24).optional(),
  note: z.string().min(1).max(60).optional(), // 板の下に小さく出す一言(計算の仕方など)
  valueSuffix: z.string().min(1).max(6).optional(),
  decimals: z.number().int().min(0).max(2).optional(),
  signed: z.boolean().optional(),
  series: z.array(z.string().min(1).max(16)).min(2).max(3).optional(), // 凡例に出す名前
  seriesColors: z.array(z.number().int().min(0).max(8)).min(2).max(3).optional(), // series ごとの色の番号
  items: z.array(z.object({
    label: z.string().min(1).max(14),
    values: z.array(z.number().min(-1e12).max(1e12)).min(1).max(3),
    highlight: z.boolean().optional(),
    color: z.number().int().min(0).max(8).optional(), // series が無いときの棒の色の番号(会社ごとにそろえる)
  })).min(2).max(6),
  illustration: z.never().optional(),
  ...citationFields,
});

// 円グラフ(ドーナツ)。groups は横に並べる円(1〜3個)。割合は value から計算して表示する
const pieSchema = z.object({
  type: z.literal("pie"),
  heading: z.string().min(1).max(36),
  note: z.string().min(1).max(60).optional(), // 板の下に小さく出す一言(計算の仕方など)
  groups: z.array(z.object({
    label: z.string().min(1).max(16), // 円の上に出す名前(例: 会社名)
    slices: z.array(z.object({
      label: z.string().min(1).max(12),
      value: z.number().positive().max(1e15),
      highlight: z.boolean().optional(), // 太字と縁どりで強調する
    })).min(2).max(9),
  })).min(1).max(3),
  illustration: z.never().optional(),
  ...citationFields,
});

// 年表。lanes(会社など1〜3本)を上から並べ、events を年の位置に点と「年 文字」で出す。
// 年の順に1つずつ出す。同じ lanes の年表を続けて置くと、前からあるできごとは残して新しいものだけ足す
const timelineSchema = z.object({
  type: z.literal("timeline"),
  heading: z.string().min(1).max(36),
  lanes: z.array(z.strictObject({
    label: z.string().min(1).max(7), // 行の左に出す名前(例: 会社名)
    color: z.number().int().min(0).max(8).optional(), // kaisetsu.chart.palette の番号。同じ会社は板をまたいで同じ番号にする
  })).min(1).max(3),
  events: z.array(z.strictObject({
    lane: z.number().int().min(0), // lanes の番号(0始まり)
    year: z.number().int().min(1000).max(3000),
    text: z.string().min(1).max(12), // 年のあとに出す短い文字
    highlight: z.boolean().optional(), // 太字と輪で強調する
  })).min(1).max(12),
  note: z.string().min(1).max(60).optional(), // 板の下に小さく出す一言
  illustration: z.never().optional(),
  ...citationFields,
});

const pointFields = {
  heading: z.string().optional(),
  items: z.array(z.string()).min(1).max(4),
};
const stepFields = {
  line: cue.line,
  offsetSec: cue.offsetSec,
  illustration: stillSchema,
};
const pointStep = z.strictObject({ ...stepFields, ...pointFields });
const bigStep = z.strictObject({ ...stepFields, text: z.string().min(1), illustration: stillSchema.optional() });

// 板に出すもの。板は次に board を持つ区切りまで残る。
const boardSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("title"), text: z.string(), sub: z.string().optional(), illustration: optionalIllustration, ...citationFields }),
  // 実話の一言。source は sources のキー(実話の出典メモ)で、無いものは検証で止める
  z.object({ type: z.literal("quote"), text: z.string(), speaker: z.string(), source: z.string(), illustration: optionalIllustration, ...citationFields }),
  z.object({ type: z.literal("big"), text: z.string(), tone: z.enum(["prohibit", "instruct", "neutral"]), steps: z.array(bigStep).optional(), illustration: optionalIllustration, ...citationFields }),
  z.object({ type: z.literal("points"), ...pointFields, illustration: optionalIllustration, steps: z.array(pointStep).optional(), ...citationFields }),
  z.object({ type: z.literal("compare"), ng: z.string(), ok: z.string(), illustration: optionalIllustration, ...citationFields }),
  z.object({ type: z.literal("illustration"), illustration: illustrationSchema, caption: z.string().optional(), ...citationFields }),
  tableSchema,
  chartSchema,
  pieSchema,
  barsSchema,
  timelineSchema,
]);

const beatSchema = z.object({
  board: boardSchema.optional(),
  se: kaisetsuSeSchema.optional(), // 区切りの先頭。指定したときだけ鳴らす
  lines: z.array(lineSchema).min(1),
});

const chapterSchema = z.object({
  title: z.string(), // 左上の章名。最初の区切りに board が無ければ、板にも大きく出す
  source: z.string().optional(), // この章で扱う実話(sources のキー)
  beats: z.array(beatSchema).min(1),
});

// サムネイルの文言(docs/spec.md §16.9)。1行に収まる長さだけ受け付ける
const thumbnailSchema = z.strictObject({
  lines: z.array(z.string().trim().min(1).max(10)).min(1).max(2), // 右の役の大きな一言。1行目が赤
  reply: z.string().trim().min(1).max(10).optional(), // 左の役の返し
  band: z.string().trim().min(1).max(16).optional(), // 左下の帯
});

export const kaisetsuSchema = z
  .object({
    format: z.literal("kaisetsu"),
    id: z.string(),
    title: z.string(), // 概要欄の1行目
    target: z.string(), // 企画の一行: 誰に・何を持ち帰ってもらうか
    // 実話の出典メモ。キーごとに、オーナーの体験のどこまでが事実かを書く(作り話はしない)
    sources: z.record(z.string(), z.object({ text: z.string() })),
    cast: z.record(z.string(), castMemberSchema),
    chapters: z.array(chapterSchema).min(1),
    credits: z.array(z.string()).optional(), // 立ち絵などの素材クレジット
    thumbnail: thumbnailSchema.optional(), // 無指定ならサムネイルを書き出さない
    bgm: kaisetsuBgmSchema.optional(), // 無指定なら従来どおり音声のみ
    seVolume: z.number().min(0).max(1).optional(),
    fitLongCaptions: z.boolean().optional(),
    lineGapSec: z.number().min(0).max(1).optional(),
    chapterGapSec: z.number().min(0).max(3).optional(),
    minBoardHoldSec: z.number().min(0).max(10).optional(), // 板が出そろってから次の板へ移るまでの最低秒数。無指定なら待たない
    descriptionNotes: z.array(z.string()).optional(), // 製品情報等、章・出典とは別に概要欄へ出す
    references: z.array(z.string()).optional(), // 台詞で触れた研究や調査(概要欄の「参考」に出す)
    hashtags: z.array(z.string().regex(/^#[^\s#]+$/u)).max(8).optional(), // 未指定なら従来の恋愛向けハッシュタグ
  })
  .superRefine((k, ctx) => {
    const sides = Object.values(k.cast).map((m) => m.side);
    if (new Set(sides).size !== sides.length) {
      ctx.addIssue({ code: "custom", path: ["cast"], message: "左右に1人ずつ置くのだ(side が重なっているのだ)" });
    }
    // ボケ役と解説役を1人ずつ(docs/spec.md §16)
    for (const role of ["boke", "explain"] as const) {
      const count = Object.values(k.cast).filter((m) => m.role === role).length;
      if (count !== 1) {
        ctx.addIssue({ code: "custom", path: ["cast"], message: `${role} 役はちょうど1人にするのだ(今は${count}人なのだ)` });
      }
    }
    // 声のクレジットは「VOICEVOX:キャラ名」の形で全員分(docs/spec.md §12)
    Object.entries(k.cast).forEach(([key, m]) => {
      if (m.credit !== `VOICEVOX:${m.name}`) {
        ctx.addIssue({ code: "custom", path: ["cast", key, "credit"], message: `credit は "VOICEVOX:${m.name}" にするのだ` });
      }
    });
    k.chapters.forEach((chapter, c) => {
      if (chapter.source && !k.sources[chapter.source]) {
        ctx.addIssue({ code: "custom", path: ["chapters", c, "source"], message: `sources に "${chapter.source}" がないのだ` });
      }
      chapter.beats.forEach((beat, b) => {
        if (beat.board?.type === "points" || beat.board?.type === "big") {
          beat.board.steps?.forEach((step, i, steps) => {
            const prev = steps[i - 1];
            if (step.line > beat.lines.length || (prev && (step.line < prev.line ||
                (step.line === prev.line && step.offsetSec <= prev.offsetSec)))) {
              ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "steps", i],
                message: "この区切りにある台詞と秒数を、切り替える順に指定してください" });
            }
          });
        }
        const motion = beat.board?.illustration?.motion;
        if (motion && (beat.board?.illustration?.quadrant || beat.board?.illustration?.gallery)) {
          ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "illustration"],
            message: "quadrant・gallery は motion と併用できません" });
        }
        for (const effect of ["zoom", "circle", "highlight", "compare"] as const) {
          const cue = motion?.[effect];
          if (cue && cue.line > beat.lines.length) {
            ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "illustration", "motion", effect, "line"],
              message: "この区切りに指定の台詞がありません" });
          }
        }
        if (beat.board?.type === "quote" && !k.sources[beat.board.source]) {
          ctx.addIssue({
            code: "custom",
            path: ["chapters", c, "beats", b, "board"],
            message: `実話の一言の出典 "${beat.board.source}" が sources にないのだ(作り話は入れないのだ)`,
          });
        }
        if (beat.board?.type === "table") {
          const table = beat.board;
          table.rows.forEach((row, i) => {
            if (row.length !== table.columns.length) {
              ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "rows", i], message: "表の列数と行のセル数を合わせるのだ" });
            }
          });
          if (table.highlightRow !== undefined && table.highlightRow >= table.rows.length) {
            ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "highlightRow"], message: "強調する行が表の範囲外なのだ" });
          }
        }
        if (beat.board?.type === "chart") {
          const chart = beat.board;
          const path = ["chapters", c, "beats", b, "board"];
          if ((chart.points ? 1 : 0) + (chart.series ? 1 : 0) !== 1) {
            ctx.addIssue({ code: "custom", path, message: "グラフは points か series のどちらか片方を書くのだ" });
          }
          if (chart.series && chart.kind !== "line") {
            ctx.addIssue({ code: "custom", path: [...path, "series"], message: "複数の系列は折れ線(kind: line)だけなのだ" });
          }
          if (chart.kind === "bar" && chart.points && chart.points.length > 30) {
            ctx.addIssue({ code: "custom", path: [...path, "points"], message: "棒グラフは30点まで。必要なら別の板に分けるのだ" });
          }
          const lines = chart.series ? chart.series.map((s, i) => ({ points: s.points, path: [...path, "series", i, "points"] }))
            : chart.points ? [{ points: chart.points, path: [...path, "points"] }] : [];
          if (chart.yMin !== undefined && (chart.kind !== "line" || lines.some(line => line.points.some(point => point.y < chart.yMin!)))) {
            ctx.addIssue({ code: "custom", path: [...path, "yMin"], message: "yMin は折れ線だけ、すべての値より小さくするのだ" });
          }
          (chart.marks ?? []).forEach((mark, m) => {
            const line = lines[mark.series ?? 0];
            if (chart.kind !== "line" || !line || !line.points.some(point => point.x === mark.x)) {
              ctx.addIssue({ code: "custom", path: [...path, "marks", m], message: "印は折れ線の、ある点の x に付けるのだ" });
            }
          });
          for (const line of lines) {
            if (line.points.some((point, i) => i > 0 && point.x <= line.points[i - 1].x)) {
              ctx.addIssue({ code: "custom", path: line.path, message: "xの値は重複せず昇順に並べるのだ" });
            }
          }
        }
        if (beat.board?.type === "bars") {
          const bars = beat.board;
          const count = bars.series?.length ?? 1;
          if (bars.seriesColors && bars.seriesColors.length !== (bars.series?.length ?? 0)) {
            ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "seriesColors"], message: "seriesColors は series と同じ数にするのだ" });
          }
          bars.items.forEach((item, i) => {
            if (item.values.length !== count) {
              ctx.addIssue({ code: "custom", path: ["chapters", c, "beats", b, "board", "items", i, "values"], message: "棒の数は series の数(無ければ1本)にそろえるのだ" });
            }
          });
        }
        if (beat.board?.type === "timeline") {
          const timeline = beat.board;
          const path = ["chapters", c, "beats", b, "board"];
          const seen = new Set<string>();
          timeline.events.forEach((event, e) => {
            if (event.lane >= timeline.lanes.length) {
              ctx.addIssue({ code: "custom", path: [...path, "events", e, "lane"], message: "lane は lanes の範囲の番号にするのだ" });
            }
            const key = `${event.lane}/${event.year}/${event.text}`;
            if (seen.has(key)) ctx.addIssue({ code: "custom", path: [...path, "events", e], message: "同じできごとが2回あるのだ" });
            seen.add(key);
          });
          if (timeline.events.every(event => event.lane < timeline.lanes.length)) {
            layoutTimeline(timeline.events).forEach((placed, e) => {
              if (placed.row < 0) {
                ctx.addIssue({ code: "custom", path: [...path, "events", e], message: "近い年のできごとが多くて文字が重なるのだ。文字を短くするか、板を分けるのだ" });
              }
            });
          }
        }
        beat.lines.forEach((line, l) => {
          if (!k.cast[line.who]) {
            ctx.addIssue({
              code: "custom",
              path: ["chapters", c, "beats", b, "lines", l],
              message: `cast に "${line.who}" がいないのだ`,
            });
          }
        });
      });
    });
  });

export type Kaisetsu = z.infer<typeof kaisetsuSchema>;
export type KaisetsuBoard = z.infer<typeof boardSchema>;
export type KaisetsuCastMember = z.infer<typeof castMemberSchema>;
export type KaisetsuCitation = z.infer<typeof citationSchema>;
export type KaisetsuChart = z.infer<typeof chartSchema>;
export type KaisetsuPie = z.infer<typeof pieSchema>;
export type KaisetsuBars = z.infer<typeof barsSchema>;
export type KaisetsuTimeline = z.infer<typeof timelineSchema>;

export const citationLabel = (citation: KaisetsuCitation): string =>
  [citation.title, citation.date, citation.page].filter(Boolean).join(" ｜ ");

export const citationScreenUrl = (citation: KaisetsuCitation): string => {
  const url = new URL(citation.url);
  // 長いPDFリンクはドメインまで。省略しないリンクを概要欄に自動出力。
  return citation.url.length <= 52 ? citation.url : url.hostname + "（URLは概要欄）";
};

export const kaisetsuCitationReferences = (k: Kaisetsu): string[] => [
  ...new Set(k.chapters.flatMap(chapter => chapter.beats.flatMap(beat =>
    (beat.board?.citations ?? []).map(citation => citationLabel(citation) + " " + citation.url)
  ))),
];

export const isKaisetsuContent = (data: unknown): boolean =>
  typeof data === "object" && data !== null && (data as { format?: unknown }).format === "kaisetsu";

export const loadKaisetsu = (data: unknown): Kaisetsu => {
  const result = kaisetsuSchema.safeParse(data);
  if (!result.success) {
    throw new Error(`解説の JSON が仕様と合わないのだ:\n${result.error.issues.map((i) => `✖ ${i.message} (${i.path.join(".")})`).join("\n")}`);
  }
  return result.data;
};

// 声と素材のクレジット(重複は除く)。VOICEVOX のクレジットは必須(docs/spec.md §12)
export const kaisetsuIllustrations = (k: Kaisetsu) =>
  k.chapters.flatMap((chapter) => chapter.beats.flatMap((beat) => {
    const image = beat.board?.illustration;
    const after = image?.motion?.compare?.after;
    const steps = beat.board?.type === "points" || beat.board?.type === "big" ? beat.board.steps : undefined;
    const images = [...(image ? [image] : []), ...(steps ?? []).flatMap(step => step.illustration ? [step.illustration] : [])];
    const extras = images.flatMap(item => item.gallery?.order.filter(entry => typeof entry !== "string") ?? []);
    return [...images, ...(after ? [after] : []), ...extras];
  }));

export const kaisetsuCredits = (k: Kaisetsu): string[] => [
  ...new Set([
    ...Object.values(k.cast).map((m) => m.credit),
    ...(k.credits ?? []),
    ...kaisetsuIllustrations(k).flatMap((illustration) => illustration.credit ? [illustration.credit] : []),
  ]),
];
