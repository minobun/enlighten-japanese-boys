import { execFileSync } from "node:child_process";
import { existsSync, statSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findContentFile } from "./contentFile";
import { synthesizeVoiceLines } from "./voicevox";
import { buildKaisetsuLayout } from "../src/kaisetsu/metadata";
import { kaisetsuNarrationLines } from "../src/kaisetsu/narration";
import { FPS } from "../src/metadata";
import { kaisetsuCredits, kaisetsuIllustrations, kaisetsuCitationReferences, loadKaisetsu, type Kaisetsu } from "../src/kaisetsu/schema";

// 解説フォーマット(docs/spec.md §16)を JSON 1つから横長の動画にする。
//   pnpm kaisetsu <id>                 検証 → 合成 → レンダリング → サムネイル → 概要欄
//   pnpm kaisetsu <id> --thumbnail     検証 → サムネイルだけ(合成しない)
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

// wav の長さ(秒)。fmt と data のチャンクを探して読む
const wavSeconds = (path: string): number => {
  const buf = readFileSync(path);
  let byteRate = 0;
  for (let offset = 12; offset + 8 <= buf.length; ) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "fmt ") byteRate = buf.readUInt32LE(offset + 16);
    if (id === "data" && byteRate > 0) return size / byteRate;
    offset += 8 + size + (size % 2);
  }
  throw new Error(`wav の長さが読めないのだ: ${path}`);
};

const timestamp = (sec: number): string => {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// 章の頭の時刻(秒)。合成した wav の実長から、動画と同じ計算で出す
const chapterStarts = (k: Kaisetsu): number[] =>
  buildKaisetsuLayout(k, (key) => wavSeconds(join(AUDIO_DIR, k.id, `${key}.wav`)), FPS).chapters.map((c) => c.from / FPS);

export const buildKaisetsuDescription = (k: Kaisetsu, starts?: number[]): string => {
  const credits = kaisetsuCredits(k);
  for (const member of Object.values(k.cast)) {
    if (!credits.includes(member.credit)) {
      throw new Error(`概要欄に ${member.credit} が入らないのだ`);
    }
  }
  // YouTube のチャプターになるよう、0:00 から始まる時刻を付ける
  const chapters = k.chapters.map((c, i) => (starts ? `${timestamp(starts[i])} ${c.title}` : `・${c.title}`));
  const allReferences = [...new Set([...(k.references ?? []), ...kaisetsuCitationReferences(k)])];
  const references = allReferences.length > 0 ? ["参考", ...allReferences.map((r) => `・${r}`), ""] : [];
  const notes = k.descriptionNotes?.length ? [...k.descriptionNotes, ""] : [];
  return [k.title, "", ...chapters, "", ...notes, ...references, ...credits, "", (k.hashtags ?? HASHTAGS).join(" ")].join("\n");
};

// 立ち絵が置かれているのに素材のクレジットが無ければ止める(作者ごとの規約で表記が要る)
const checkImageCredits = (k: Kaisetsu) => {
  const used = Object.values(k.cast).filter((m) => {
    const dir = m.imageDir ? join(ROOT_DIR, "public", "character", m.imageDir) : undefined;
    return dir !== undefined && existsSync(dir) && readdirSync(dir).some((f) => f.endsWith(".png"));
  });
  if (used.length > 0 && (k.credits ?? []).length === 0) {
    throw new Error(`${used.map((m) => m.name).join("・")}の立ち絵を使うなら、作者の規約どおりのクレジットを credits に書くのだ`);
  }
  if (used.length < Object.keys(k.cast).length) {
    console.warn(`[${k.id}] 立ち絵が無いキャラは図形で描くのだ: ${Object.values(k.cast).filter((m) => !used.includes(m)).map((m) => m.name).join("・")}`);
  }
};

// 声の音量をそろえる(目安 -16 LUFS、ピーク -1.5 dBTP)。映像はそのままコピーする
const LOUDNESS = "loudnorm=I=-16:TP=-1.5:LRA=11";

const run = (args: string[]) => execFileSync(REMOTION_BIN, [...args, ...browserArgs()], { cwd: ROOT_DIR, stdio: "inherit" });

// 文言は台本の thumbnail(docs/spec.md §16.9)。無い台本では書き出さない
const renderThumbnail = (k: Kaisetsu): boolean => {
  if (!k.thumbnail) {
    console.warn(`[${k.id}] 台本に thumbnail が無いので、サムネイルは書き出さないのだ`);
    return false;
  }
  checkImageCredits(k);
  mkdirSync(OUT_DIR, { recursive: true });
  run(["still", "KaisetsuThumbnail", join(OUT_DIR, `${k.id}.thumbnail.png`), `--props=${writeProps(k)}`]);
  console.log(`[${k.id}] サムネイルを書き出したのだ: out/${k.id}.thumbnail.png`);
  return true;
};

const main = async () => {
  const id = process.argv[2];
  if (!id) {
    console.error("使い方: pnpm kaisetsu <id> [--no-render | --studio | --still <frame> | --thumbnail]");
    process.exit(1);
  }
  const k = loadKaisetsu(JSON.parse(readFileSync(findContentFile(id), "utf-8")));
  if (process.argv.includes("--thumbnail")) {
    if (!renderThumbnail(k)) process.exitCode = 1;
    return;
  }
  // Studio は素材未配置でも文字で確認可能。書き出し時は指定画像が欠けていないか先に確認する。
  if (!process.argv.includes("--studio") && !process.argv.includes("--no-render")) {
    for (const illustration of kaisetsuIllustrations(k)) {
      const path = join(ROOT_DIR, "public", "illustrations", illustration.file);
      if (!existsSync(path) || !statSync(path).isFile()) {
        throw new Error(`指定したイラストが見つからないのだ: public/illustrations/${illustration.file}`);
      }
    }
  }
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
    checkImageCredits(k);
    const raw = join(OUT_DIR, `${id}.raw.mp4`);
    run(["render", "Kaisetsu", raw, `--props=${writeProps(k)}`]);
    const final = join(OUT_DIR, `${id}.mp4`);
    execFileSync(REMOTION_BIN, ["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-af", LOUDNESS, "-ar", "48000", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", final], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    renameSync(raw, join(OUT_DIR, `${id}.raw-before-loudnorm.mp4`));
    console.log(`[${id}] 書き出したのだ: out/${id}.mp4`);
    renderThumbnail(k);
  }
  writeFileSync(join(OUT_DIR, `${id}.description.txt`), buildKaisetsuDescription(k, chapterStarts(k)));
  console.log(`[${id}] 概要欄を書き出したのだ: out/${id}.description.txt`);
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
