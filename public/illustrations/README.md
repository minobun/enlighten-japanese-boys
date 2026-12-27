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

### 台詞に合わせて画像を動かす

`board.illustration.motion` に使う演出だけを書きます。画像のみの板にも、文字と画像を併記する板にも指定できます。以下は2行以上ある beat の board の例です。

```json
{
  "type": "points",
  "heading": "仕上がりを確認",
  "items": ["気になるところを確認", "手入れの前後を比較"],
  "illustration": {
    "file": "care/before.png",
    "alt": "手入れ前の状態",
    "side": "right",
    "motion": {
      "width": 800,
      "height": 1000,
      "zoom": { "line": 1, "offsetSec": 0.4, "durationSec": 0.8, "x": 0.5, "y": 0.45, "scale": 2 },
      "circle": { "line": 1, "offsetSec": 1.2, "x": 0.5, "y": 0.45, "radius": 0.12 },
      "compare": {
        "line": 2,
        "durationSec": 0.7,
        "beforeLabel": "手入れ前",
        "afterLabel": "手入れ後",
        "after": { "file": "care/after.png", "alt": "手入れ後の状態" }
      }
    }
  }
}
```

- `width` と `height` は元画像の幅と高さです。SVGでは viewBox の幅と高さを使います。
- 各演出の `line` はこの板を指定した beat 内で1から数えます。台詞開始から `offsetSec` 秒後（既定0秒）に開始し、`durationSec` 秒（既定0.45秒）かけて動きます。音声や動画の尺は変わりません。次の板に切り替わるまでに終わるように設定します。
- `x` と `y` は元画像の左上を (0, 0)、右下を (1, 1) とした位置です。透明な余白も含みます。`zoom.scale` は拡大倍率、`circle.radius` は元画像の短辺に対する半径の割合です。
- `compare` はズームを戻しながら元画像を左、比較先を右に並べます。赤丸は元画像に残ります。ラベルの既定値は Before と After です。`after.credit` も概要欄に含まれます。
- `motion` を省略すると従来の表示になります。板を省略した次の beat にも演出の経過が引き継がれます。

長い字幕を3行に収める目安で文字を縮小する場合は、台本の最上位に `"fitLongCaptions": true` を指定します。省略時は従来の固定サイズです。

### 一つの台詞の途中で絵と箇条書きを切り替える

`type: "points"` の board に任意の `steps` を追加できます。次の例は最初の台詞の開始から2.5秒後に切り替えます。元の音声・字幕・出典はそのままです。

```json
{
  "type": "points",
  "heading": "肌の手入れ",
  "items": ["風呂上がりに保湿"],
  "illustration": { "file": "care/skin.svg", "alt": "頬を保湿する人", "side": "right" },
  "steps": [
    {
      "line": 1,
      "offsetSec": 2.5,
      "heading": "ひげの確認",
      "items": ["横からも確認する"],
      "illustration": { "file": "care/shaving.svg", "alt": "ひげを剃る人", "side": "right" }
    }
  ]
}
```

各ステップに台詞番号（1始まり）、その台詞内の秒数（省略時は0）、新しい箇条書きと静止画を指定します。複数あるときは時刻順に並べます。台詞の尺を超えたステップは表示されません。

### 大きな文字と絵を台詞の途中で切り替える

`type: "big"` でも `steps` を使えます。各ステップには `heading`、`items` の代わりに `text` を指定します。元の板の色と出典は維持されます。

質問中に答えを出さない場合は、最初の板に問いを書き、次の台詞の開始時に `{"line": 2, "offsetSec": 0, "text": "答え"}` を指定します。
`big` のステップで `illustration` を省略すると、画像なしの板は文字だけが切り替わり、画像がある板は直前の画像と進行中の強調を保ちます。

```json
{
  "type": "big",
  "tone": "neutral",
  "text": "鏡でチェック",
  "illustration": { "file": "mirror.svg", "alt": "鏡を見る人" },
  "steps": [
    {
      "line": 1,
      "offsetSec": 2.5,
      "text": "見落としに気づいた！",
      "illustration": { "file": "faces.svg", "alt": "驚いた表情", "quadrant": "top right" }
    }
  ]
}
```

2行2列に並んだ素材は、静止画の `illustration.quadrant` に `top left`、`top right`、`bottom left`、`bottom right` のいずれかを指定すると、その区画だけ表示できます。元ファイルは変更しません。同じ画像への `motion` との併用はできません。

### 強調する範囲の形を変える

`motion.circle` の代わりに `motion.highlight` を指定すると、半透明の帯（`band`）、赤い楕円（`ellipse`）、ぼかした色（`glow`）を重ねられます。素材の幅に対する横半径を `rx`、高さに対する縦半径を `ry` に指定します。以下は両目をまとめて囲む例です。

```json
{
  "width": 284, "height": 299,
  "highlight": {
    "shape": "ellipse", "line": 1, "offsetSec": 1.14, "durationSec": 0.62,
    "x": 0.503, "y": 0.405, "rx": 0.204, "ry": 0.056
  }
}
```

### 2枚の比較から4枚の一覧へ

2行2列の画像を使う場合、`illustration.gallery` に以下の設定を入れます。`quadrant`、`motion` とは同時に使えません。

- 最初の板には `{"order":["top left","bottom right"]}` を指定すると、選んだ2人を左右に表示します。
- 次の beat の板に `{"order":["top left","bottom right","bottom left","top right"],"expandSec":0.42}` を指定すると、beat の先頭から0.42秒後に2人が上段に移り、3人目と4人目が順に現れます。
- 別のファイルから1人を選ぶ場合、区画名の代わりに `{"file":"other.svg","alt":"笑顔の男性","quadrant":"top left"}` も使えます。
