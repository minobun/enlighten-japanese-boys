import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultVoice } from "../src/schema";

// 台詞ごとに話者を切り替えて VOICEVOX で合成する(劇 §15 と解説 §16 で共用)。
// キャッシュの考え方は scripts/synthesize.ts と同じ(文・話者・声の設定のハッシュが同じなら作り直さない)

export type VoiceLine = { key: string; text: string; speaker: number; speedScale?: number; prePhonemeLength?: number };

const ENGINE_URL = process.env.VOICEVOX_URL ?? "http://localhost:50021";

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

export const synthesizeVoiceLines = async (audioDir: string, id: string, lines: VoiceLine[]): Promise<void> => {
  const outDir = join(audioDir, id);
  mkdirSync(outDir, { recursive: true });
  const manifestPath = join(outDir, "manifest.json");
  const manifest: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf-8")) : {};
  const next: Record<string, string> = {};
  let engineChecked = false;

  for (const line of lines) {
    const voice = {
      ...defaultVoice,
      ...(line.speedScale ? { speedScale: line.speedScale } : {}),
      ...(line.prePhonemeLength !== undefined ? { prePhonemeLength: line.prePhonemeLength } : {}),
    };
    const hash = createHash("sha256").update(JSON.stringify({ text: line.text, speaker: line.speaker, voice })).digest("hex");
    const wavPath = join(outDir, `${line.key}.wav`);
    next[line.key] = hash;
    if (manifest[line.key] === hash && existsSync(wavPath)) {
      console.log(`[${id}] ${line.key}: skip`);
      continue;
    }
    if (!engineChecked) {
      await checkEngine();
      engineChecked = true;
    }
    const query = (await (await post(`/audio_query?text=${encodeURIComponent(line.text)}&speaker=${line.speaker}`)).json()) as Record<string, unknown>;
    const finalQuery = { ...query, ...voice };
    const wav = await (await post(`/synthesis?speaker=${line.speaker}`, finalQuery)).arrayBuffer();
    writeFileSync(wavPath, Buffer.from(wav));
    writeFileSync(join(outDir, `${line.key}.query.json`), JSON.stringify(finalQuery, null, 2));
    console.log(`[${id}] ${line.key}: synth (speaker ${line.speaker})`);
  }
  writeFileSync(manifestPath, JSON.stringify(next, null, 2));
};
