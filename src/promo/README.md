# ゲームの紹介動画

- KyoriNarabePromo: 距離ならべ(下)
- NoseHairPromo: 鼻毛検問官(https://minobun.github.io/nose-hair-inspector/)。2人の検問とオチを見せて URL で締める15秒・縦動画。BGM は `public/bgm/nose-hair-inspector.mp3`

## 距離ならべ 紹介動画

https://minobun.github.io/kyori-narabe/ をツイートで紹介するための15秒・縦動画(1080x1920 / 30fps)。
ゲーム画面を React で描き直し、2問ぶんのプレイ(正解・1つズレ)を見せて URL で締める。
Shorts 本編(`src/Episode.tsx` など)とは別物で、本編のルール(3項目・ずんだもん口調など)は適用しない。

```bash
pnpm exec remotion studio src/promo/index.ts                       # プレビュー
pnpm exec remotion render src/promo/index.ts KyoriNarabePromo out/kyori-narabe-promo.mp4
```

本編の Studio(`pnpm studio`)にも KyoriNarabePromo として出る。

## BGM

`public/bgm/kyori-narabe.mp3` を置くと全編に敷かれる(冒頭と末尾1秒でフェード)。無ければ無音で書き出す。
ファイル名と音量は composition の props(`bgmFile` / `bgmVolume`)で変えられる。
