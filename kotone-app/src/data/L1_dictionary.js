// 言霊L1辞書 v1.4（v1.4: 辞書本体は変更なし。濁音の増幅(4/3)を追加、名の位置の重み(2/3ずつ)とプロセス上限はkotodamaEngine.js側で適用 / v1.3: 濁音・半濁音・拗音・促音・長音の上乗せ定義を追加。50音本体の定義は変更なし）
export const KOTODAMA_L1 = {
  "あ": { direction: "外向", motion: ["起点", "拡散"], modifier: [] },
  "い": { direction: "内向", motion: ["収束"], modifier: [] },
  "う": { direction: "内向", motion: ["保持"], modifier: ["蓄積"] },
  "え": { direction: "双方向", motion: ["接続"], modifier: ["媒介"] },
  "お": { direction: "中立", motion: ["収束", "保持"], modifier: [] },
  "か": { direction: "外向", motion: ["起点", "切断"], modifier: [] },
  "き": { direction: "外向", motion: ["切断", "収束"], modifier: [] },
  "く": { direction: "内向", motion: ["切断", "保持"], modifier: ["蓄積"] },
  "け": { direction: "双方向", motion: ["切断", "接続"], modifier: ["媒介"] },
  "こ": { direction: "中立", motion: ["切断", "収束", "保持"], modifier: [] },
  "さ": { direction: "外向", motion: ["接続", "起点"], modifier: ["反復"] },
  "し": { direction: "内向", motion: ["接続", "収束"], modifier: ["反復"] },
  "す": { direction: "内向", motion: ["接続", "保持"], modifier: ["反復", "蓄積"] },
  "せ": { direction: "双方向", motion: ["接続"], modifier: ["反復", "媒介"] },
  "そ": { direction: "中立", motion: ["接続", "収束", "保持"], modifier: ["反復"] },
  "た": { direction: "外向", motion: ["起点", "切断", "保持"], modifier: [] },
  "ち": { direction: "外向", motion: ["切断", "収束", "保持"], modifier: [] },
  "つ": { direction: "内向", motion: ["切断", "保持"], modifier: ["蓄積"] },
  "て": { direction: "双方向", motion: ["切断", "接続", "保持"], modifier: ["媒介"] },
  "と": { direction: "中立", motion: ["切断", "収束", "保持"], modifier: [] },
  "な": { direction: "外向", motion: ["接続", "起点"], modifier: ["持続"] },
  "に": { direction: "内向", motion: ["接続", "収束"], modifier: ["持続"] },
  "ぬ": { direction: "内向", motion: ["接続", "保持"], modifier: ["持続", "蓄積"] },
  "ね": { direction: "双方向", motion: ["接続"], modifier: ["持続", "媒介"] },
  "の": { direction: "中立", motion: ["接続", "収束", "保持"], modifier: ["持続"] },
  "は": { direction: "外向", motion: ["拡散", "起点"], modifier: [] },
  "ひ": { direction: "外向", motion: ["拡散", "収束"], modifier: [] },
  "ふ": { direction: "内向", motion: ["拡散", "保持"], modifier: ["蓄積"] },
  "へ": { direction: "双方向", motion: ["拡散", "接続"], modifier: ["媒介"] },
  "ほ": { direction: "中立", motion: ["拡散", "収束", "保持"], modifier: [] },
  "ま": { direction: "外向", motion: ["保持", "起点"], modifier: [] },
  "み": { direction: "外向", motion: ["保持", "収束"], modifier: [] },
  "む": { direction: "内向", motion: ["保持"], modifier: ["蓄積"] },
  "め": { direction: "双方向", motion: ["保持", "接続"], modifier: ["媒介"] },
  "も": { direction: "中立", motion: ["保持", "収束"], modifier: [] },
  "や": { direction: "外向", motion: ["接続", "起点"], modifier: [] },
  "ゆ": { direction: "内向", motion: ["接続", "保持"], modifier: ["蓄積"] },
  "よ": { direction: "中立", motion: ["接続", "収束", "保持"], modifier: [] },
  "ら": { direction: "外向", motion: ["拡散", "起点"], modifier: ["反復"] },
  "り": { direction: "外向", motion: ["拡散", "収束"], modifier: ["反復"] },
  "る": { direction: "内向", motion: ["拡散", "保持"], modifier: ["反復", "蓄積"] },
  "れ": { direction: "双方向", motion: ["拡散", "接続"], modifier: ["反復", "媒介"] },
  "ろ": { direction: "中立", motion: ["拡散", "収束", "保持"], modifier: ["反復"] },
  "わ": { direction: "外向", motion: ["接続", "起点"], modifier: ["媒介"] },
  "を": { direction: "中立", motion: [], modifier: [] },
  "ん": { direction: "内向シフト", motion: [], modifier: [] },
};

// 濁音→清音マップ
export const DAKUON_MAP = {
  "が":"か","ぎ":"き","ぐ":"く","げ":"け","ご":"こ",
  "ざ":"さ","じ":"し","ず":"す","ぜ":"せ","ぞ":"そ",
  "だ":"た","ぢ":"ち","づ":"つ","で":"て","ど":"と",
  "ば":"は","び":"ひ","ぶ":"ふ","べ":"へ","ぼ":"ほ",
  "ぱ":"は","ぴ":"ひ","ぷ":"ふ","ぺ":"へ","ぽ":"ほ",
  "ゔ":"う", // v1.4: カタカナ「ヴ」の変換先
};

// 半濁音（ぱ行）。DAKUON_MAPでは「は行」に寄せるが、上乗せは濁音と区別する
export const HANDAKUON = new Set(["ぱ","ぴ","ぷ","ぺ","ぽ"]);

// 拗音の小書き文字 → 対応する音
export const GLIDE_MAP = { "ゃ":"や","ゅ":"ゆ","ょ":"よ","ぁ":"あ","ぃ":"い","ぅ":"う","ぇ":"え","ぉ":"お" };

// 特殊音の上乗せmodifier（v1.3）
// 清音の意味はそのまま使い、音の性質だけを修飾語として足す（円錐原則：意味の面と響きの面を併記）
// ※長音は既存modifier「持続」（な行）と区別するため「伸長」とした
export const SPECIAL_SOUND_OVERLAY = {
  dakuon: "重量",     // 濁音：存在感・押し出しの強さ
  handakuon: "弾み",  // 半濁音：軽快さ・親しみ
  youon: "軽快",      // 拗音：動きの軽やかさ・速さ
  sokuon: "瞬発",     // 促音：ためてから一気に出す
  chouon: "伸長",     // 長音：響きを伸ばす
};

// 音の比率（純正律）による係数（v1.4）
//  完全4度 4:3 … 濁音は清音の働きを「強く・濃く・荒く・重く・大きく」増幅する
//  完全5度 3:2 … 名の位置の重みは頭から 2/3 倍ずつ減衰する（kotodamaEngine.js）
export const INTERVAL_PERFECT_FOURTH = 4 / 3;
export const INTERVAL_PERFECT_FIFTH = 3 / 2;
export const DAKUON_AMPLIFY = INTERVAL_PERFECT_FOURTH;

// 姓インターフェースへの上乗せ（v0.3）。拗音・促音・長音は姓の見え方には影響させない
export const SURNAME_OVERLAY = {
  "重量": { scale: +1, visibility: +1 },
  "弾み": { openness: +1 },
};

// 姓インターフェース辞書 v0.3（v0.3: SURNAME_OVERLAYで濁音・半濁音を反映）
// ※「き」「く」「け」「に」「ぬ」「ね」「ひ」「ふ」「へ」「ゆ」「よ」「り」「る」「れ」「ん」を追加（要検証）
// 「き」：「い」系の内向収束音・切断も持つ → visibility低め・constraint強め（ささき等の姓で外向き抑制に働く）
export const SURNAME_INTERFACE = {
  // 母音
  "あ": { openness: +2, scale: +1 },
  "い": { visibility: -1, constraint: +1 },
  "う": { openness: -2, scale: -1 },
  "え": { openness: +1, visibility: +1 },
  "お": { openness: +2, visibility: +1 },
  // か行
  "か": { scale: +1, visibility: +1 },
  "き": { visibility: -1, constraint: +2 },   // 要検証: い系+切断 → 内に絞る・抑制
  "く": { openness: -1, stability: +1 },       // 要検証: 内向・保持 → 閉じて安定
  "け": { openness: +1, constraint: +1 },      // 要検証: 双方向・切断+接続
  "こ": { stability: +2, constraint: +1 },
  // さ行
  "さ": { openness: +1, visibility: +1 },
  "し": { constraint: +1, stability: +1 },
  // た行
  "た": { scale: +1, constraint: +1 },
  "て": { constraint: +1, visibility: +1 },
  "と": { scale: +1, openness: +1 },
  "つ": { scale: +1, constraint: +1 },
  // な行
  "な": { stability: +2, openness: +1 },
  "に": { stability: +1, constraint: +1 },     // 要検証: 内向収束・持続
  "ぬ": { openness: -1, stability: +1 },       // 要検証: 内向・持続・蓄積
  "ね": { stability: +1, openness: +1 },       // 要検証: 双方向・持続・媒介
  "の": { openness: +1, stability: +1 },
  // は行
  "は": { openness: +2, visibility: +1 },
  "ひ": { visibility: +1, openness: +1 },      // 要検証: 外向・拡散収束
  "ふ": { openness: -1, stability: +1 },       // 要検証: 内向・拡散保持・蓄積
  "へ": { openness: +1, visibility: +1 },      // 要検証: 双方向・拡散接続・媒介
  // ま行
  "ま": { stability: +2, openness: +1 },
  "み": { visibility: +1, stability: +1 },
  "む": { openness: -2, visibility: -1 },
  // や行
  "や": { openness: +1, visibility: -1 },
  "ゆ": { openness: -1, stability: +1 },       // 要検証: 内向・接続保持・蓄積
  "よ": { openness: +1, scale: +1 },           // 要検証: 中立・接続収束保持・持続
  // ら行
  "ら": { openness: +1, visibility: +1 },
  "り": { visibility: +1, constraint: +1 },    // 要検証: 外向・拡散収束・反復
  "る": { openness: -1, stability: +1 },       // 要検証: 内向・拡散保持・反復蓄積
  "れ": { openness: +1, visibility: +1 },      // 要検証: 双方向・拡散接続・反復媒介
  // わ行
  "わ": { openness: +1, stability: +1 },
  // ん（内向シフト音 → 姓全体を内向きに引き寄せる）
  "ん": { openness: -1, visibility: -1 },      // 要検証
  // グライド音（拗音用）
  "ゃ": { openness: +1 },
  "ゅ": { openness: -1 },
  "ょ": { visibility: -1 },
};

// 50音マスター素材（v2.0: 正本 v3.0 に合わせる。claude.ai プロジェクト「新KOTONE」の 50音マスターデータ_正本_v3_0.md が正）
// SOUND_MATERIAL 3.2（2026-12-04）：正本 v3.2 に合わせて せ・れ を変更（claude/50音マスターデータ_正本_v3_2_変更点.md §6）
export const SOUND_MATERIAL = {
  "あ": "創造性と開拓力",
  "い": "鋭い感受性と一点への集中力",
  "う": "包み込む受容性",
  "え": "変化に柔軟に対応する適応力",
  "お": "全体を捉える統合力",
  "か": "瞬発的な行動力と機転",
  "き": "鋭い判断力と決断力",
  "く": "内側で深める醸成力",
  "け": "気配りと察する力",
  "こ": "責任感と誠実さ",
  "さ": "爽やかで客観的な分析力",
  "し": "信念を曲げない一貫性",
  "す": "摩擦なく流れを通す調整力",
  "せ": "曲がったことを嫌う、澄んだまっすぐさ",
  "そ": "陰で支える献身性",
  "た": "確定させる安定性",
  "ち": "細やかに気づく鋭敏さ",
  "つ": "圧を溜めて貫く突破力",
  "て": "工夫と改善の手腕",
  "と": "広く見渡して着実に形にする力",
  "な": "柔らかく場に溶け込む調和力",
  "に": "人を和ませる信頼感",
  "ぬ": "深く潜って極める専門性",
  "ね": "根を張る継続力",
  "の": "自分のペースを保つ、温かな自由さ",
  "は": "晴れやかに広がる開放感",
  "ひ": "周囲を照らす表現力",
  "ふ": "自然体で人を受け止める柔らかさ",
  "へ": "方向を指し示す指向力",
  "ほ": "温かく包む受容性",
  "ま": "円満にまとめる調和力",
  "み": "細部まで鋭く捉える観察眼と感性",
  "む": "内に蓄えて深める内省力",
  "め": "大切なものを守り、取り次ぐ力",
  "も": "大切なものを保ち続ける継続性",
  "や": "一途に目標へ向かう達成力",
  "ゆ": "しなやかな弾力性",
  "よ": "大きく受け止める包容力",
  "ら": "外に向けて流れを作る発信力",
  "り": "物事を整え、一直線に進む力",
  "る": "取り込んで巡らせる吸収力",
  "れ": "場の流れを読む力",
  "ろ": "途切れずに進み続ける持続力",
  "わ": "関係性のインフラを作る接続力",
};
