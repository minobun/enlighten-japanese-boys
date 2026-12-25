import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findContentFile } from "./contentFile";
import { synthesizeVoiceLines } from "./voicevox";
import { kaisetsuNarrationLines } from "../src/kaisetsu/narration";
import { kaisetsuCredits, loadKaisetsu, type Kaisetsu } from "../src/kaisetsu/schema";

// 解説フォーマット(docs/spec.md §16)を JSON 1つから横長の動画にする。
//   pnpm kaisetsu <id>                 検証 → 合成 → レンダリング → 概要欄
//   pnpm kaisetsu <id> --no-render     検証 → 合成 → 概要欄
//   pnpm kaisetsu <id> --studio        検証 → 合成 → その JSON を読み込んだ Studio を開く
//   pnpm kaisetsu <id> --still 300     検証 → 合成 → 300フレーム目を out/{id}-300.png に書き出す(見た目の確認用)
// 実話を含む JSON は content/private/ に置く(コミットしない)

const ROOT_DIR = join(__dirname, "..");
const AUDIO_DIR = join(ROOT_DIR, "public", "audio");
const OUT_DIR = join(ROOT_DIR, "out");
const REMOTION_BIN = join(ROOT_DIR, "node_modules", ".bin", "remotion");
const HASHTAGS = ["#ずんだもん", "#四国めたん", "#恋愛"];

// 手元の Chrome を使いたいときは REMOTION_BROWSER_EXECUTABLE にパスを入れる
const browserArgs = (): string[] =>
  process.env.REMOTION_BROWSER_EXECUTABLE ? [`--browser-executable=${process.env.REMOTION_BROWSER_EXECUTABLE}`] : [];

const writeProps = (k: Kaisetsu): string => {
  const path = join(mkdtempSync(join(tmpdir(), "enlighten-kaisetsu-")), "props.json");
  writeFileSync(path, JSON.stringify({ ...k, debugSafeArea: false }));
  return path;
};

export const buildKaisetsuDescription = (k: Kaisetsu): string => {
  const credits = kaisetsuCredits(k);
  if (!credits.includes("VOICEVOX:ずんだもん")) {
    throw new Error("概要欄に VOICEVOX:ずんだもん が入らないのだ");
  }
  const chapters = k.chapters.map((c) => `・${c.title}`);
  return [k.title, "", ...chapters, "", ...credits, "", HASHTAGS.join(" ")].join("\n");
};

const run = (args: string[]) => execFileSync(REMOTION_BIN, [...args, ...browserArgs()], { cwd: ROOT_DIR, stdio: "inherit" });

const main = async () => {
  const id = process.argv[2];
  if (!id) {
    console.error("使い方: pnpm kaisetsu <id> [--no-render | --studio | --still <frame>]");
    process.exit(1);
  }
  const k = loadKaisetsu(JSON.parse(readFileSync(findContentFile(id), "utf-8")));
  console.log(`[${id}] 企画の一行: ${k.target}`);
  await synthesizeVoiceLines(AUDIO_DIR, k.id, kaisetsuNarrationLines(k));

  const stillAt = process.argv.indexOf("--still");
  if (process.argv.includes("--studio")) {
    console.log(`[${id}] Studio を開くのだ。左の一覧から Kaisetsu を選ぶのだ(終了は Ctrl+C)`);
    execFileSync(REMOTION_BIN, ["studio", `--props=${writeProps(k)}`], { cwd: ROOT_DIR, stdio: "inherit" });
    return;
  }
  mkdirSync(OUT_DIR, { recursive: true });
  if (stillAt > 0) {
    const frame = process.argv[stillAt + 1] ?? "0";
    run(["still", "Kaisetsu", join(OUT_DIR, `${id}-${frame}.png`), `--frame=${frame}`, `--props=${writeProps(k)}`]);
    return;
  }
  if (!process.argv.includes("--no-render")) {
    run(["render", "Kaisetsu", join(OUT_DIR, `${id}.mp4`), `--props=${writeProps(k)}`]);
  }
  writeFileSync(join(OUT_DIR, `${id}.description.txt`), buildKaisetsuDescription(k));
  console.log(`[${id}] 概要欄を書き出したのだ: out/${id}.description.txt`);
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
