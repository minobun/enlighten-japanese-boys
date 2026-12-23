import { z } from "zod";
import { episodeSchema, type Episode } from "./schema";

// content/*.json を episodeSchema で検証する。schema 違反があれば理由が分かるエラーで落とす。
export const loadEpisode = (data: unknown): Episode => {
  if (typeof data === "object" && data !== null && (data as { format?: unknown }).format === "drama") {
    throw new Error("この JSON は劇フォーマット(format: \"drama\")なのだ。`pnpm drama <id>` で動画にするのだ(docs/spec.md §15)");
  }
  const result = episodeSchema.safeParse(data);
  if (!result.success) {
    const details = z.prettifyError(result.error);
    throw new Error(`episodeSchema の検証に失敗したのだ:\n${details}`);
  }
  return result.data;
};
