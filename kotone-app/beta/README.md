# KOTONE β比較版（ver0.2・2026-12-26）

公開先：https://kotodamaai.github.io/my-purpose/beta/（リポジトリ直下の `beta/index.html`）

1回の入力から、同じ辞書材料で2種類の診断文を作り、読み比べてアンケートに答えてもらうページです。

| | A モード（先に表示） | S モード |
|---|---|---|
| 型 | レイ型・構造分析 | ルミナ型・物語（MY PURPOSE Ⅱ改 ver0.1 の構成） |
| 構成 | 見出し／あなたの本質／才能（表）／使命／日常に現れる特性／光と影（定型文）／今のあなたと本来の可能性／道しるべ | リード文（固定）／あなたはこんな人／持って生まれた使命／使命を生きているとき／名前に宿る持ち味／活きるとき・裏目に出るとき（定型文）／迷ったときの道しるべ |
| 指示文 | レイの β 外装（2026-12-16）の指示をそのまま使い、KOTONE 全体の安全の決まりだけを足した | Ⅱ改の決まり（`src/data/prompts.js` の CONFIDENTIAL・STYLE・GENDER・HYPOTHESIS）をそのまま使い、使命の材料を数秘辞書 V1.0 に替えた |

## 辞書と診断ロジック（非公開）

辞書（50音 正本 v3.2・シャドー v3.1・定型文 v0.2・数秘辞書 V1.0）、A／S の指示文、機械チェックは、**このページにも、この公開リポジトリにも置かない**。非公開リポジトリ kotodamaai/kotone-worker の中にあり、中継サーバー（Cloudflare Worker: kotone-proxy）として動く。

- ページは名前・生年月日・性別とモードを `/diagnose` に送り、返ってきた診断文と定型文を表示するだけ
- アンケートは `/survey` に送る。Worker が算出情報を付けて、非公開リポジトリ kotone-survey に1件1ファイルで保存する。送れなかったときだけ、その端末に JSON を保存する
- Worker の変更は kotone-worker で PR → main にマージすると、GitHub Actions がテストして Cloudflare に自動で反映する

## 作り方

```
cd kotone-app
npm run build:beta   # ../beta/index.html を書き出す
```
