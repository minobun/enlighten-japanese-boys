import { z } from "zod";

// 劇フォーマット(docs/spec.md §15)。1話1エピソードの実話を、配役つきの短い劇として見せる。
// 3選フォーマット(src/schema.ts の episodeSchema)とは別のコンポジション("Drama")で描画する。

// 人物の色。色コードは theme.ts の drama.cast にだけ書き、ここでは名前で選ぶ(CLAUDE.md ルール6)
export const castColorSchema = z.enum(["green", "warm", "pink", "blue"]);

export const castMemberSchema = z.object({
  name: z.string(), // 画面に出す役名(例: "ぼく（ずんだもん）")。公式キャラの名前を悪役に付けないこと(§15.4)
  speaker: z.number().int().optional(), // VOICEVOX の話者 ID。喋らない役は省略
  speedScale: z.number().optional(),
  credit: z.string().optional(), // 喋る役は必須(例: "VOICEVOX:ずんだもん")。概要欄と動画末尾に出す
  color: castColorSchema,
  // 立ち絵(public/character/ からの相対パス)。素材はオーナーが用意する。無ければ図形の人物で描く
  image: z.string().optional(),
});

export const dramaLineSchema = z.object({
  who: z.string(), // cast のキー
  // say: 声に出した台詞 / mono: 語り / inner: 心の声(字幕に「心の声」と出し、舞台では雲形の吹き出しにする)
  kind: z.enum(["say", "mono", "inner"]),
  text: z.string(), // 読み上げる文(TTS に読ませるのはこれだけ。CLAUDE.md ルール4)
  thought: z.string().optional(), // kind=inner のとき舞台の雲に出す短い文言
});

const headlineModeSchema = z.enum(["prohibit", "instruct"]);

// 舞台の上部に残る一言(例: 友達の「彼女いることは、内緒で」)。who は実際にそれを言った人
const quoteSchema = z.object({
  who: z.string(),
  text: z.string(),
  // active: その場で言っている(赤。舞台に who が立っていて、吹き出しの尾が who を指す)
  // dim: 前に言われた言葉を灰色で残す / struck: 前の言葉に取り消し線
  // dim と struck は尾を付けず「〇〇の言葉」と出す(その場の誰かが言ったように見せない)
  state: z.enum(["active", "dim", "struck"]).default("active"),
});

// 青い吹き出しで出す代わりの行動(例: ずんだもんの「最初から伝える」)。who は舞台に立っている人
const answerSchema = z.object({
  who: z.string(),
  text: z.string(),
});

const openSceneSchema = z.object({
  type: z.literal("open"),
  headline: headlineModeSchema,
  label: z.string().optional(), // 大きな文字の上に出す小さなラベル(例: "ぼくの心の声")
  bigText: z.array(z.string()).min(1).max(3), // 画面中央の大きな文字(行ごと)
  lines: z.array(dramaLineSchema).min(1),
});

const stageSceneSchema = z.object({
  type: z.literal("stage"),
  headline: headlineModeSchema,
  label: z.string().optional(), // 場面の時点(例: "合コンの前" / "その後")
  cast: z.array(z.string()).min(1).max(3), // 舞台に立つ人物(左から順)
  quote: quoteSchema.optional(),
  answer: answerSchema.optional(),
  lines: z.array(dramaLineSchema).min(1),
});

const outroSceneSchema = z.object({
  type: z.literal("outro"),
  headline: headlineModeSchema,
  lines: z.array(dramaLineSchema).min(1),
});

export const dramaSceneSchema = z.discriminatedUnion("type", [
  openSceneSchema,
  stageSceneSchema,
  outroSceneSchema,
]);

export const dramaSchema = z
  .object({
    format: z.literal("drama"),
    id: z.string(),
    title: z.string(), // 概要欄の1行目
    target: z.string(), // 企画の一行: 誰が・どんな場面で・何に困り・次に何をするか(§15.1)
    source: z.string(), // 実話の出典メモ(例: "本人の体験・本人が直接聞いた範囲")。作り話はしない(§15.4)
    cast: z.record(z.string(), castMemberSchema),
    headline: z.object({ prohibit: z.string(), instruct: z.string() }),
    scenes: z.array(dramaSceneSchema).min(2),
    credits: z.array(z.string()).optional(), // 立ち絵・BGM 等の素材クレジット
  })
  .superRefine((drama, ctx) => {
    const castKeys = new Set(Object.keys(drama.cast));
    const speakers = new Set<string>();
    drama.scenes.forEach((scene, s) => {
      const lineRefs = scene.lines.map((line) => line.who);
      const stageRefs =
        scene.type === "stage"
          ? [...scene.cast, ...(scene.quote ? [scene.quote.who] : []), ...(scene.answer ? [scene.answer.who] : [])]
          : [];
      for (const who of [...lineRefs, ...stageRefs]) {
        if (!castKeys.has(who)) {
          ctx.addIssue({
            code: "custom",
            path: ["scenes", s],
            message: `cast に "${who}" がいないのだ`,
          });
        }
      }
      lineRefs.forEach((who) => speakers.add(who));
      // 吹き出しの尾は発言者を指す。舞台にいない人の発言を、舞台の誰かの吹き出しとして描かない
      if (scene.type === "stage") {
        if (scene.quote?.state === "active" && !scene.cast.includes(scene.quote.who)) {
          ctx.addIssue({
            code: "custom",
            path: ["scenes", s, "quote", "who"],
            message: `その場の一言(state: active)は舞台に立つ人の発言にするのだ。"${scene.quote.who}" は scenes[${s}].cast にいないのだ(前の発言なら dim か struck にするのだ)`,
          });
        }
        if (scene.answer && !scene.cast.includes(scene.answer.who)) {
          ctx.addIssue({
            code: "custom",
            path: ["scenes", s, "answer", "who"],
            message: `代わりの行動は舞台に立つ人の発言にするのだ。"${scene.answer.who}" は scenes[${s}].cast にいないのだ`,
          });
        }
      }
    });
    for (const who of speakers) {
      const member = drama.cast[who];
      if (member && (member.speaker === undefined || !member.credit)) {
        ctx.addIssue({
          code: "custom",
          path: ["cast", who],
          message: `"${who}" は台詞があるので speaker と credit(例: VOICEVOX:ずんだもん)が必要なのだ`,
        });
      }
    }
  });

export type Drama = z.infer<typeof dramaSchema>;
export type StageScene = z.infer<typeof stageSceneSchema>;

// 吹き出しの尾が指す人物(舞台の左からの位置)。尾を付けないときは null
export const bubbleTails = (scene: StageScene): { quote: number | null; answer: number | null } => ({
  quote: scene.quote?.state === "active" ? scene.cast.indexOf(scene.quote.who) : null,
  answer: scene.answer ? scene.cast.indexOf(scene.answer.who) : null,
});
export type DramaScene = z.infer<typeof dramaSceneSchema>;
export type DramaLine = z.infer<typeof dramaLineSchema>;
export type CastMember = z.infer<typeof castMemberSchema>;

export const isDramaContent = (data: unknown): boolean =>
  typeof data === "object" && data !== null && (data as { format?: unknown }).format === "drama";

export const loadDrama = (data: unknown): Drama => {
  const result = dramaSchema.safeParse(data);
  if (!result.success) {
    throw new Error(`dramaSchema の検証に失敗したのだ:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
};

// 動画末尾・概要欄に出すクレジット。喋る役の声クレジット(重複なし)→ 素材クレジットの順
export const dramaCredits = (drama: Drama): string[] => {
  const voices = new Set<string>();
  for (const scene of drama.scenes) {
    for (const line of scene.lines) {
      const credit = drama.cast[line.who]?.credit;
      if (credit) {
        voices.add(credit);
      }
    }
  }
  return [...voices, ...(drama.credits ?? [])];
};
