# KOTONE β比較版（ver0.1・2026-12-18）

公開先：https://kotodamaai.github.io/my-purpose/beta/（リポジトリ直下の `beta/index.html`）

1回の入力から、同じ辞書材料で2種類の診断文を作り、読み比べてアンケートに答えてもらうページです。

| | A モード（先に表示） | S モード |
|---|---|---|
| 型 | レイ型・構造分析 | ルミナ型・物語（MY PURPOSE Ⅱ改 ver0.1 の構成） |
| 構成 | 見出し／あなたの本質／才能（表）／使命／日常に現れる特性／光と影（定型文）／今のあなたと本来の可能性／道しるべ | リード文（固定）／あなたはこんな人／持って生まれた使命／使命を生きているとき／名前に宿る持ち味／活きるとき・裏目に出るとき（定型文）／迷ったときの道しるべ |
| 指示文 | レイの β 外装（2026-12-16）の指示をそのまま使い、KOTONE 全体の安全の決まりだけを足した | Ⅱ改の決まり（`src/data/prompts.js` の CONFIDENTIAL・STYLE・GENDER・HYPOTHESIS）をそのまま使い、使命の材料を数秘辞書 V1.0 に替えた |

## 辞書（両モード共通）

- 50音：正本 v3.2（`claude/言霊辞書パック_正本v3_2_レイ共有用_v0_2.md`。注記の欄は渡さない）→ `src/data/soundTalents.js`、`L1_dictionary.js` の一言
- 光と影：定型文 v0.2（`traitText.js`）、シャドー v3.1（`soundShadow.js`）
- 数秘：KOTONE 数秘辞書 V1.0 / 20261213 → `src/data/numerologyV1.js`（A＝主作用、B＝補足作用。マスターナンバーは使わない）

辞書を直すときは、正本の資料 → `src/data/` → `npm run build:beta` の順にする。β の HTML の中で辞書を手で直さない。

## AI の呼び出し

- 中継サーバー（`PROXY_URL`）経由で Claude Haiku 5.5。モードごとに1回、同時に呼ぶ（1回の比較で2回）。
- 返ってきた文章を機械で確かめ（JSON の形、禁止語、音の名前、内部の言葉、S モードの決まった書き出し・字数・和らげの回数など）、外れたときだけ、指摘と前回の出力を付けて1回だけ直させる。Sonnet による点検は使わない。
- 5.5 世代が使えないとき（400/404）は 4.5 世代に自動で戻す（本体アプリと同じ）。

## アンケートの保存先

- 「回答を送信する」で、中継サーバーの `/survey` に送る。Worker が非公開リポジトリ（`SURVEY_REPO`、例 kotodamaai/kotone-survey）の `responses/年-月/` に1件1ファイルで保存する
- 送れなかったときだけ、予備としてその端末に JSON を保存する
- Worker のコードの控えは `beta/worker.js`（実際に動くのは Cloudflare の画面に貼ったコード）。必要なシークレット・変数：`API_KEY`、`GITHUB_TOKEN`、`SURVEY_REPO`
- 公開リポジトリ（my-purpose）には回答を置かない（実名・生年月日を含むため）

## 開発用

- `?dev=1`：指示文の表示、回答（JSON）の取り込み（ChatGPT LUNA などとの比較用）、モデル切り替え（Haiku／Sonnet）、使用トークン数
- `?dev=1&ai=off`：AI を呼ばず、取り込みだけで試す

## 作り方

```
cd kotone-app
npm run build:beta   # ../beta/index.html を書き出す
```
