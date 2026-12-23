import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { findContentFile } from "./contentFile";
import { dramaNarrationLines } from "../src/drama/narration";
import { dramaCredits, loadDrama, type Drama } from "../src/drama/schema";
import { defaultVoice } from "../src/schema";

// 劇フォーマット(docs/spec.md §15)を content/*.json 1つから動画にする。
//   pnpm drama <id>               検証 → 合成 → レンダリング → 概要欄
//   pnpm drama <id> --no-render   検証 → 合成 → 概要欄
//   pnpm drama <id> --studio      検証 → 合成 → その JSON を読み込んだ Studio を開く(実話版の見た目確認)
// 実話の台本は content/private/ に置く(コミットしない。docs/spec.md §15.4)。Studio の既定はテスト用ダミーなので、
// 実話版を見るときは --studio を使う
// 合成は台詞ごとに話者(cast[].speaker)を切り替える。キャッシュの考え方は scripts/synthesize.ts と同じ

const ROOT_DIR = join(__dirname, "..");
const AUDIO_DIR = join(ROOT_DIR, "public", "audio");
const OUT_DIR = join(ROOT_DIR, "out");
const REMOTION_BIN = join(ROOT_DIR, "node_modules", ".bin", "remotion");
const ENGINE_URL = process.env.VOICEVOX_URL ?? "http://localhost:50021";
const HASHTAGS = ["#Shorts", "#恋愛", "#ずんだもん"];

type AudioQuery = Record<string, unknown>;

const post = async (path: string, body?: unknown): Promise<Response> => {
  const res = await fetch(`${ENGINE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`VOICEVOX ${path} に失敗したのだ(status ${res.status})`);
  }
  return res;
};

const checkEngine = async (): Promise<void> => {
  try {
    const res = await fetch(`${ENGINE_URL}/version`);
    if (!res.ok) {
      throw new Error();
    }
  } catch {
    console.error(`VOICEVOX ENGINE (${ENGINE_URL}) に接続できないのだ。先に起動するのだ:\n`);
    console.error("  docker run --rm -p 50021:50021 voicevox/voicevox_engine:cpu-ubuntu20.04-latest\n");
    process.exit(1);
  }
};

const synthesize = async (drama: Drama): Promise<void> => {
  const outDir = join(AUDIO_DIR, drama.id);
  mkdirSync(outDir, { recursive: true });
  const manifestPath = join(outDir, "manifest.json");
  const manifest: Record<string, string> = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf-8"))
    : {};
  const next: Record<string, string> = {};
  let engineChecked = false;

  for (const line of dramaNarrationLines(drama)) {
    const voice = { ...defaultVoice, ...(line.speedScale ? { speedScale: line.speedScale } : {}) };
    const hash = createHash("sha256")
      .update(JSON.stringify({ text: line.text, speaker: line.speaker, voice }))
      .digest("hex");
    const wavPath = join(outDir, `${line.key}.wav`);
    next[line.key] = hash;
    if (manifest[line.key] === hash && existsSync(wavPath)) {
      console.log(`[${drama.id}] ${line.key}: skip`);
      continue;
    }
    if (!engineChecked) {
      await checkEngine();
      engineChecked = true;
    }
    const q = encodeURIComponent(line.text);
    const query = (await (await post(`/audio_query?text=${q}&speaker=${line.speaker}`)).json()) as AudioQuery;
    const finalQuery = { ...query, ...voice };
    const wav = await (await post(`/synthesis?speaker=${line.speaker}`, finalQuery)).arrayBuffer();
    writeFileSync(wavPath, Buffer.from(wav));
    writeFileSync(join(outDir, `${line.key}.query.json`), JSON.stringify(finalQuery, null, 2));
    console.log(`[${drama.id}] ${line.key}: synth (speaker ${line.speaker})`);
  }
  writeFileSync(manifestPath, JSON.stringify(next, null, 2));
};

// 概要欄。声のクレジットは台詞のある役から必ず入れる(docs/spec.md §12)
export const buildDramaDescription = (drama: Drama): string => {
  const credits = dramaCredits(drama);
  if (!credits.includes("VOICEVOX:ずんだもん")) {
    throw new Error("概要欄に VOICEVOX:ずんだもん が入らないのだ。ずんだもんの台詞を入れるのだ");
  }
  return [drama.title, "", drama.headline.instruct, "", ...credits, "", HASHTAGS.join(" ")].join("\n");
};

const writeProps = (drama: Drama): string => {
  const propsDir = mkdtempSync(join(tmpdir(), "enlighten-drama-"));
  const propsPath = join(propsDir, "props.json");
  writeFileSync(propsPath, JSON.stringify({ ...drama, debugSafeArea: false }));
  return propsPath;
};

const studio = (drama: Drama): void => {
  console.log(`[${drama.id}] Studio を開くのだ。左の一覧から Drama を選ぶと ${drama.id} が出るのだ(終了は Ctrl+C)`);
  execFileSync(REMOTION_BIN, ["studio", `--props=${writeProps(drama)}`], { cwd: ROOT_DIR, stdio: "inherit" });
};

const render = (drama: Drama): void => {
  const propsPath = writeProps(drama);
  execFileSync(REMOTION_BIN, ["render", "Drama", join(OUT_DIR, `${drama.id}.mp4`), `--props=${propsPath}`], {
    cwd: ROOT_DIR,
    stdio: "inherit",
  });
};

const main = async () => {
  const id = process.argv[2];
  if (!id) {
    console.error("使い方: pnpm drama <id> [--no-render | --studio]  例: pnpm drama ep12(content/private/ に置いた JSON の id)");
    process.exit(1);
  }
  const drama = loadDrama(JSON.parse(readFileSync(findContentFile(id), "utf-8")));
  console.log(`[${id}] 企画の一行: ${drama.target}`);

  await synthesize(drama);
  if (process.argv.includes("--studio")) {
    studio(drama);
    return;
  }
  if (!process.argv.includes("--no-render")) {
    render(drama);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, `${id}.description.txt`), buildDramaDescription(drama));
  console.log(`[${id}] 概要欄を書き出したのだ: out/${id}.description.txt`);
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
