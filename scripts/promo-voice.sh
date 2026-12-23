#!/usr/bin/env bash
# 紹介動画(src/promo/)のナレーションを VOICEVOX ENGINE で合成して public/promo-audio/ に置く。
# 事前に ENGINE を起動しておく: docker run --rm -p 50021:50021 voicevox/voicevox_engine:cpu-ubuntu20.04-latest
# 台詞を変えたら、src/promo/*/ の voiceLines の秒数も合わせて見直すこと。
set -euo pipefail
ENGINE="${VOICEVOX_URL:-http://127.0.0.1:50021}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/promo-audio"
mkdir -p "$OUT"

# ファイル名|話者ID|話速|台詞
LINES=(
  "kyori-1|3|1.15|ロンドンから近い順に並べるのだ。ナイロビはどこなのだ？"
  "kyori-2|3|1.1|正解なのだ！"
  "kyori-3|3|1.1|距離ならべ、遊んでみてほしいのだ！"
  "nose-1|13|1.05|この人、通してOKか？"
  "nose-2|13|1.05|鼻毛が出てるぞ！"
  "nose-3|13|1.0|お前の鼻毛は、出てないか？"
  "nose-4|13|1.05|整えて、かっこよくいこうぜ！"
)

for entry in "${LINES[@]}"; do
  IFS='|' read -r name speaker speed text <<<"$entry"
  query="$(curl -sf --noproxy '*' -X POST "$ENGINE/audio_query?speaker=$speaker" --get --data-urlencode "text=$text")"
  query="$(printf '%s' "$query" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const q=JSON.parse(s);q.speedScale=$speed;q.prePhonemeLength=0.05;q.postPhonemeLength=0.1;process.stdout.write(JSON.stringify(q))})")"
  curl -sf --noproxy '*' -X POST "$ENGINE/synthesis?speaker=$speaker" -H 'Content-Type: application/json' -d "$query" -o "$OUT/$name.wav"
  echo "$name.wav"
done
