# public/illustrations/

item とまとめ(Outro)に表示するイラスト画像を置く場所(docs/spec.md 改善 / Issue #43 フォローアップ)。

このディレクトリの中身は `.gitignore` でコミット対象外(この README のみコミット)。
画像の選定・作成・同梱はリポジトリオーナーが行う。

## 置き方

固定ファイル名ではなく、`content/{id}.json` の `illustration` / `outroIllustration` フィールドで
ファイル名を指定する(bgm / 立ち絵と同じく、コード側にファイル名を決め打ちしない)。

1. 画像ファイル(png 等)をこのディレクトリに置く
2. `content/{id}.json` の該当する item に `illustration` フィールドを追加する

### item に1枚だけ出す

```json
"items": [
  {
    "no": 1,
    "headline": "剃った\"つもり\"の髭",
    "illustration": "item1.png"
  }
]
```

### 標識の切り替え(✕ → ✓)で絵も差し替える

`prohibit`(NGを指摘している間)と `instruct`(今日やることを出している間)の2枚を書くと、
**標識・背景・立ち絵と同じフレームで絵も差し替わる**(6フレームのクロスフェード)。

```json
"items": [
  {
    "no": 1,
    "headline": "剃った\"つもり\"の髭",
    "illustration": {
      "prohibit": "item1_ng.png",
      "instruct": "item1_ok.png"
    }
  }
]
```

### まとめ(Outro)に出す

エピソード直下に `outroIllustration` を書く。Outro は標識の切り替えが無いので1枚だけ。

```json
"outroIllustration": "outro.png"
```

- ファイル名はすべて `public/illustrations/` からの相対パス。いずれも任意フィールド

## 表示仕様

- 表示位置はキーワードタグの下。item 全体を通して出しっぱなしになり、
  上のキーワードタグだけがブロックごとに切り替わる
- 立ち絵(`character.enabled`)を出すときは左寄せでずんだもんと横に並び、出さないときは中央に置かれる
- 最大 560x560px の枠に収まるよう縮小される(`src/theme.ts` の `illustration`)。
  枠のサイズは固定なので、絵ごとに縦横比が違ってもまわりのレイアウトは動かない
- 縦横比は保たれるため、**背景透過 PNG・正方形に近い比率**が扱いやすい
- 登場時は他のテキストと同じフェード + 上方向スライドで表示される(docs/spec.md §9 の動きの統一)

## 未配置のとき

`illustration` / `outroIllustration` を書かない場合は、これまでどおりテキストのみで表示される。
ファイル名を書いたのに画像が置かれていない場合も、警告ログを出すだけで
イラストなしのままレンダリングされる(レンダリングは通る)。

`prohibit` / `instruct` のどちらか片方だけが置かれていない場合は、**置かれている側を
出したまま差し替えない**(切り替わった瞬間に絵が消えるのを避けるため)。

## クレジット表記

素材のクレジットが必要な場合は、`content/{id}.json` の `credits` フィールドに書けば
`scripts/description.ts` が概要欄に自動で追記する(docs/spec.md §12 / Issue #14)。

## 解説フォーマット（横長・kaisetsu）

板の中に画像を表示できます。画像未指定の板の構成は変わりません。利用条件を確認した画像を `public/illustrations/` に置き、台本の `chapters[].beats[].board` から指定してください。画像自体はGitにコミットしません。

### 文字と画像を一緒に表示する

```json
{
  "type": "big",
  "text": "似合う髪型を相談する",
  "tone": "neutral",
  "illustration": {
    "file": "haircut.png",
    "alt": "美容室で髪型を相談しているイラスト",
    "side": "right",
    "credit": "配布元が求めるクレジット"
  }
}
```

title/big/points/quote/compareのどの板にも追加可能です。sideはrightが既定、leftも指定できます。`file` はこのフォルダからの相対パス（PNG/JPG/WebP/SVG、子フォルダ可）、`alt` は必須。creditは配布元の条件に従い、必要ならURLも含めます。書いたcreditは概要欄へ重複なしで出力されます。

### 画像だけの板

```json
{
  "type": "illustration",
  "illustration": {
    "file": "floss.png",
    "alt": "フロスで歯間を掃除するイラスト"
  },
  "caption": "歯ブラシの届きにくい歯の間も"
}
```

captionは任意。全体の縦横比を維持し、はみ出さないように収めます。板は次にboardを指定した区切りまで残るため、台詞の途中で画像を切り替えたいときはbeatを分けます。

Studioでは未配置の画像を指定しても文字（画像のみならcaptionまたはalt）が表示されます。MP4・静止画を書き出す際は指定した画像が欠損していれば先にエラーとなります。自動ダウンロードは行わず、配布元の動画・商用利用・加工・クレジット条件を確認して素材を配置してください。

### 同梱の汎用図解

`builtin/face-attention.svg`、`builtin/hair.svg`、`builtin/mouth.svg`、`builtin/nose.svg`、`builtin/eyes.svg`、`builtin/skin.svg`、`builtin/mirror-check.svg` は本プロジェクトの自作図解。外部素材不要、台本の illustration.file で指定できます。注視の部位を示す模式図で、研究の実験画像・結果の可視化ではありません。
