import { z } from "zod";

// 解説フォーマット(docs/spec.md §16)。ボケ役と解説役の掛け合いで、実話を1つずつ章にして解説する横長の長尺動画。
// 新しい回は content/private/*.json(実話を含むのでコミットしない)を書くだけで作れる。章ごとのレイアウトは書かない

const castColorSchema = z.enum(["green", "warm", "pink", "blue"]);

const castMemberSchema = z.object({
  name: z.string(), // 字幕に出す名前(例: "ずんだもん")
  role: z.enum(["boke", "explain"]), // boke: ボケ役 / explain: 解説しながら突っ込む役
  speaker: z.number().int(), // VOICEVOX の話者 ID
  speedScale: z.number().optional(),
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
  text: z.string(), // 読み上げ文。字幕にもこの文を出す(劇と同じく台詞と字幕は同じ文)
});

// public/illustrations/ 内の利用許諾を確認済みの画像のみ。URL・絶対パス・親ディレクトリは禁止。
const illustrationSchema = z.object({
  file: z.string().refine((file) => {
    const parts = file.split("/");
    return parts.every((part) => part.length > 0 && part !== "." && part !== ".." && !/[\\:%?#\x00-\x1f]/.test(part)) &&
      /\.(png|jpe?g|webp|svg)$/i.test(file);
  }, "public/illustrations 内の画像を相対パスで指定するのだ"),
  alt: z.string().min(1),
  credit: z.string().min(1).optional(), // 配布元が要求する表記。必要ならURLも含める
  side: z.enum(["left", "right"]).optional(),
});
const optionalIllustration = illustrationSchema.optional();

// 板に出すもの。板は次に board を持つ区切りまで残る。
const boardSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("title"), text: z.string(), sub: z.string().optional(), illustration: optionalIllustration }),
  // 実話の一言。source は sources のキー(実話の出典メモ)で、無いものは検証で止める
  z.object({ type: z.literal("quote"), text: z.string(), speaker: z.string(), source: z.string(), illustration: optionalIllustration }),
  z.object({ type: z.literal("big"), text: z.string(), tone: z.enum(["prohibit", "instruct", "neutral"]), illustration: optionalIllustration }),
  z.object({ type: z.literal("points"), heading: z.string().optional(), items: z.array(z.string()).min(1).max(4), illustration: optionalIllustration }),
  z.object({ type: z.literal("compare"), ng: z.string(), ok: z.string(), illustration: optionalIllustration }),
  z.object({ type: z.literal("illustration"), illustration: illustrationSchema, caption: z.string().optional() }),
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
    bgm: kaisetsuBgmSchema.optional(), // 無指定なら従来どおり音声のみ
    seVolume: z.number().min(0).max(1).optional(),
    descriptionNotes: z.array(z.string()).optional(), // 製品情報等、章・出典とは別に概要欄へ出す
    references: z.array(z.string()).optional(), // 台詞で触れた研究や調査(概要欄の「参考」に出す)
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
        if (beat.board?.type === "quote" && !k.sources[beat.board.source]) {
          ctx.addIssue({
            code: "custom",
            path: ["chapters", c, "beats", b, "board"],
            message: `実話の一言の出典 "${beat.board.source}" が sources にないのだ(作り話は入れないのだ)`,
          });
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
  k.chapters.flatMap((chapter) => chapter.beats.flatMap((beat) => beat.board?.illustration ? [beat.board.illustration] : []));

export const kaisetsuCredits = (k: Kaisetsu): string[] => [
  ...new Set([
    ...Object.values(k.cast).map((m) => m.credit),
    ...(k.credits ?? []),
    ...kaisetsuIllustrations(k).flatMap((illustration) => illustration.credit ? [illustration.credit] : []),
  ]),
];
