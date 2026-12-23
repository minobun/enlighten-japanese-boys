import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bubbleTails, dramaSchema, isDramaContent, type Drama } from "../src/drama/schema";

// 劇フォーマットの検証(docs/spec.md §15)。pnpm check:drama
// - content/ と content/private/ の劇 JSON と tests/fixtures/ のテスト用 JSON がスキーマを通るか
// - 吹き出しの尾が発言者を指すか(舞台にいない人の発言を、舞台の誰かの吹き出しとして描かないか)
// tests/fixtures/ はテスト専用のダミー。実話ではないので動画にしない

const ROOT_DIR = join(__dirname, "..");
let failed = 0;
const ok = (label: string, cond: boolean) => {
  console.log(`${cond ? "ok  " : "NG  "} ${label}`);
  if (!cond) {
    failed++;
  }
};

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf-8"));
const files = [
  ...readdirSync(join(ROOT_DIR, "content")).map((f) => join(ROOT_DIR, "content", f)),
  ...(existsSync(join(ROOT_DIR, "content", "private"))
    ? readdirSync(join(ROOT_DIR, "content", "private")).map((f) => join(ROOT_DIR, "content", "private", f))
    : []),
  ...readdirSync(join(ROOT_DIR, "tests", "fixtures")).map((f) => join(ROOT_DIR, "tests", "fixtures", f)),
].filter((f) => f.endsWith(".json"));

const dramas: Drama[] = [];
for (const file of files) {
  const data = readJson(file);
  if (!isDramaContent(data)) {
    continue;
  }
  const result = dramaSchema.safeParse(data);
  ok(`${file.replace(ROOT_DIR + "/", "")} がスキーマを通る`, result.success);
  if (result.success) {
    dramas.push(result.data);
  }
}

for (const drama of dramas) {
  drama.scenes.forEach((scene, s) => {
    if (scene.type !== "stage") {
      return;
    }
    const tails = bubbleTails(scene);
    if (scene.quote) {
      const expected = scene.quote.state === "active" ? scene.cast.indexOf(scene.quote.who) : null;
      ok(
        `${drama.id} 場面${s + 1}: 上の一言の尾は ${expected === null ? "付けない" : scene.cast[expected]} を指す`,
        tails.quote === expected && (expected === null || expected >= 0),
      );
    }
    if (scene.answer) {
      ok(
        `${drama.id} 場面${s + 1}: 代わりの行動の尾は ${scene.answer.who} を指す`,
        tails.answer !== null && scene.cast[tails.answer] === scene.answer.who,
      );
    }
  });
}

// 誤った JSON はスキーマで止まるか(テスト用ダミーを書き換えて確かめる)
const dummy = readJson(join(ROOT_DIR, "tests", "fixtures", "drama-dummy.json")) as Drama;
const withStage = (patch: Record<string, unknown>): unknown => ({
  ...dummy,
  scenes: [{ ...dummy.scenes[0], ...patch }, ...dummy.scenes.slice(1)],
});
ok(
  "舞台にいない人のその場の一言(active)は止まる",
  !dramaSchema.safeParse(withStage({ cast: ["a"], quote: { who: "b", text: "x", state: "active" } })).success,
);
ok(
  "舞台にいない人の代わりの行動は止まる",
  !dramaSchema.safeParse(withStage({ cast: ["a"], answer: { who: "b", text: "x" } })).success,
);
ok("cast にいない人の台詞は止まる", !dramaSchema.safeParse(withStage({ lines: [{ who: "z", kind: "say", text: "x" }] })).success);
ok(
  "台詞があるのに声のクレジットが無い役は止まる",
  !dramaSchema.safeParse(withStage({ cast: ["c"], quote: undefined, lines: [{ who: "c", kind: "say", text: "x" }] })).success,
);

if (failed > 0) {
  console.error(`\n${failed} 件 NG なのだ`);
  process.exit(1);
}
console.log("\n全部 ok なのだ");
