import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const CONTENT_DIR = join(__dirname, "..", "content");
// 実話の台本を置く場所(コミットしない。docs/spec.md §15.4)
const PRIVATE_DIR = join(CONTENT_DIR, "private");

const jsonFiles = (dir: string): string[] => {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => join(dir, name));
  } catch {
    return [];
  }
};

// content/ 以下は `{id}-何らかの説明.json` のような名前で置かれるため、
// ファイル名ではなく JSON 内の `id` フィールドで対象を探す(docs/spec.md §9)。content/private/ も探す
export const findContentFile = (id: string): string => {
  const match = [...jsonFiles(CONTENT_DIR), ...jsonFiles(PRIVATE_DIR)].find((path) => {
    try {
      const data = JSON.parse(readFileSync(path, "utf-8"));
      return data.id === id;
    } catch {
      return false;
    }
  });
  if (!match) {
    throw new Error(`content/ と content/private/ に id="${id}" の JSON が見つからないのだ`);
  }
  return match;
};
