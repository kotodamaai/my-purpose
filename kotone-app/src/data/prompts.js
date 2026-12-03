import { SOUND_MATERIAL, DAKUON_MAP, GLIDE_MAP, HANDAKUON } from "./L1_dictionary.js";
import { SOUND_SHADOW } from "./soundShadow.js";
import { SOUND_TRAIT_TEXT, TRAIT_NOTE } from "./traitText.js";
import { NUMEROLOGY_L3 } from "./numerology.js";
import { normalizeKana } from "../utils/kotodamaEngine.js";

export const PROXY_URL = "https://kotone-proxy.daiya-asset-management.workers.dev";

// MY PURPOSE Ⅱ改 ver0.1（2026-12-04）：誕生日＝持って生まれた使命、名前＝その使命を形にする持ち味。
//   設計：claude/KOTONE_Ⅱ_次版案_使命と持ち味.md（第3稿）／50音：claude/50音マスターデータ_正本_v3_2_変更点.md
//   セクション：あなたはこんな人／持って生まれた使命／使命を生きているとき／名前に宿る持ち味／持ち味が活きるとき・裏目に出るとき（定型文）／迷ったときの道しるべ
// MY PURPOSE Ⅱ ver0.1（2026-11-29 改訂）：読みやすさの改善（和らげの回数・文体・セクション間の重複）。
// MY PURPOSE Ⅱ ver0.1：誕生日＝使命の候補、名前＝道具。二つをつなぐのは最後の「問い」で本人に委ねる。
//   設計：claude/KOTONE_ver3_5_案_使命の候補構成.md

// 全セクション共通の禁止
export const CONFIDENTIAL_RULE = `【絶対禁止】
× 音名（ひらがな一文字の呼称）× 数字解説 × 構造用語（外向・内向・収束・拡散・起点・切断・保持・接続・二面性等）
× システム説明（言霊・音霊・数秘術・五行・L1・L2等）
× 「あなたは〜な人です」と人柄を断定する言い方
× 未来の予言・運勢の良し悪し
× 書き出しに「お名前から」「お誕生日から」「お名前とお誕生日から」を使う`;

// 場面を書くセクションだけにかける（ver3.5 で共通ルールから分けた。使命の一文の言い切りとぶつかっていたため）
//   Ⅱ 0.1（11-29 改訂）：和らげを「必須」から「回数の上限」に変えた。結果画面の下に「仮説を提示するツールです」と一度示しているので、
//   一文ごとに和らげると、診断全体がぼやけて何も言っていないように読めるため（決めつけない原則は、画面の注記と各セクションの決まった締めで守る）
export const HYPOTHESIS_RULE = `【必須】「たとえば〜」を含む具体的な場面
【和らげの回数】
・「〜かもしれません」「〜傾向があります」「〜可能性があります」は、出力構造で指定された一文を除いて使わない
・それ以外の文は「〜します」「〜でしょう」「〜ことがあります」で書く
・「〜やすいかもしれません」「〜こともあるかもしれません」のような、和らげの重ねがけはしない`;

// 全セクション共通の文体（Ⅱ 0.1・11-29 改訂）
export const STYLE_RULE = `【文体】
・話し言葉として自然な日本語で書く。一文に一つのことだけを書き、長くても60字程度で区切る
・主語の「あなた」が何をするかを書く。「〜している姿があります」「〜場面が生まれます」のように、出来事がひとりでに起きる書き方をしない
・入力データの言葉（動きの方向・プロセス・修飾・姓の項目名、「広がり」「持続」「起点」などの抽象語）をそのまま文に使わない。目に見える動作や、周りの人の反応に言い換える
・「〜という形で」「〜として外に見せる」のような、抽象名詞をつなぐ言い回しを使わない
・動詞は日常で使う組み合わせにする（× 言葉を差し向ける → ○ 声をかける）。小さな行動に大げさな動詞を当てない（× 短い問いかけをやりきる）
・同じ形容の言葉（「凛とした」など）を二度使わない。文末が三回続けて同じ形にならないようにする
・火・炎・燃える・爆発のような、危うい連想のある比喩は使わない（Ⅱ改）`;

// 性別の扱い（ver2.2）：核と才能は性別で変えない。性別は言葉づかいにだけ使う
export const GENDER_RULE = `【性別の扱い】
・性別は、呼びかけや言葉づかいが不自然にならないためだけに使う。性格・才能・場面の読みには使わない
・入力データの特徴は渡された順番のまま扱う（何を主役にするかは入力データの指示に従う）。性別を理由に、前に出す特徴を入れ替えたり弱めたりしない
・場面や小物を、性別からの決まりきった連想で選ばない（家事・装い・恋愛・「母親役」「兄貴分」など）
・入れ替えテスト：書いた場面が、性別を入れ替えても不自然にならないかを確かめ、不自然なら場面を替える`;

// 名の頭の音（核）を決め打ちで取り出す（AIに主役を選ばせない）
//   base: 清音に寄せた音／voiced: 濁音だった／semi: 半濁音だった
export function getCoreSound(firstName) {
  const n = normalizeKana(firstName || "");
  for (const ch of n) {
    if (GLIDE_MAP && GLIDE_MAP[ch]) continue;
    const base = DAKUON_MAP[ch] || ch;
    if (SOUND_MATERIAL[base]) {
      const semi = HANDAKUON.has(ch);
      return { base, voiced: !semi && base !== ch, semi };
    }
  }
  return null;
}
export function getCoreFromName(firstName) {
  const c = getCoreSound(firstName);
  return c ? SOUND_MATERIAL[c.base] : null;
}

const genderLabel = (gender) => (gender === "male" ? "男性" : gender === "female" ? "女性" : "その他");
const attrBlock = (gender) => `◆ 属性
性別: ${genderLabel(gender)}（言葉づかいのためだけに使う）`;

// 誕生日の3つの役割を、数字を出さずに文章で渡す（数字解説は禁止のため）
//   使命＝使命文（「〜こと」）／才能＝力名＋行動傾向（何ができるか）／育ちの土壌＝土壌文（第1周期・人生の前半の空気）
const L3 = (num) => NUMEROLOGY_L3[num] || null;
export function buildBirthdayBlock(n_L1) {
  if (!n_L1 || !n_L1.roles) return "◆ 誕生日\n（生年月日なし）";
  const m = L3(n_L1.roles.mission.num), ta = L3(n_L1.roles.talent.num), so = L3(n_L1.roles.soil.num);
  return `◆ 誕生日
使命（主役。持って生まれた使命）: ${m && m.使命文 ? m.使命文 : "不明"}
才能（補助。生まれた日から。何ができるか）: ${ta ? `${ta.力名}。${ta.行動傾向}` : "不明"}
育ちの土壌（補助。生まれた月から。人生の前半の空気）: ${so && so.土壌文 ? so.土壌文 : "不明"}`;
}
// 使命を生きているとき用（Ⅱ改）：使命と、使命が生きているときの動きだけ。使命の光と影は渡さない（影は持ち味の側に一本化）
export function buildMissionSignBlock(n_L1) {
  if (!n_L1 || !n_L1.roles) return "◆ 使命\n（生年月日なし）";
  const m = L3(n_L1.roles.mission.num);
  if (!m) return "◆ 使命\n不明";
  return `◆ 使命
使命（持って生まれた使命）: ${m.使命文}
使命が生きているときの動き: ${m.行動傾向}`;
}

// 名前の材料（核・名・姓・名×姓）
export function buildNameBlock(firstName, adjustedState, ln_interface) {
  let directionStr = "不明";
  if (adjustedState) {
    const derived = adjustedState.derived;
    directionStr = derived && derived.complex_flag && derived.complex_pair
      ? `${derived.complex_pair[0]}と${derived.complex_pair[1]}が拮抗(僅差)`
      : adjustedState.direction;
  }
  const interStr = adjustedState && adjustedState.interaction ? adjustedState.interaction.map(o => `${o.type}: ${o.note}`).join("\n") : "（姓未入力）";
  const L = ln_interface ? ln_interface.labels : null;
  return `◆ この人の核（最優先。主役の特徴はこれに固定する）
${getCoreFromName(firstName) || "（取得できず）"}

◆ 名(エンジン)
動きの方向: ${directionStr}
プロセス: ${adjustedState ? adjustedState.process.join(" → ") : "不明"}
修飾: ${adjustedState && adjustedState.modifier && adjustedState.modifier.length ? adjustedState.modifier.join(", ") : "なし"}

◆ 姓(インターフェース)
openness: ${L ? L.openness : "不明"} / visibility: ${L ? L.visibility : "不明"} / scale: ${L ? L.scale : "不明"} / stability: ${L ? L.stability : "不明"} / constraint: ${L ? L.constraint : "不明"}

◆ 名×姓 interaction
${interStr}`;
}

// 冒頭のリード文（Ⅱ改：固定文。AI を使わない）
export const LEAD_TEXT = "お誕生日からは、あなたが持って生まれた使命を。お名前からは、その使命を形にするための持ち味を。二つの方向から、あなたを紐解いていきます。";

// 持ち味が活きるとき・裏目に出るとき（Ⅱ改：核の音ごとの定型文。AI を使わない）
export function buildTraitText(firstName) {
  const c = getCoreSound(firstName);
  const t = c ? SOUND_TRAIT_TEXT[c.base] : null;
  if (!t) return "（このお名前からは、持ち味を読み取れませんでした）";
  const note = c.voiced ? `\n${TRAIT_NOTE.voiced}` : c.semi ? `\n${TRAIT_NOTE.semi}` : "";
  return `■ 持ち味が活きるとき\n${t.活きるとき}\n\n■ 裏目に出るとき\n${t.裏目に出るとき}${note}`;
}

// 迷ったときの道しるべ用（Ⅱ改）：呼びかけに使う名と、核の音の裏目の材料
export function buildGuideBlock(firstName) {
  const c = getCoreSound(firstName);
  const sh = c ? SOUND_SHADOW[c.base] : null;
  return `◆ 名（呼びかけに使う。この表記のまま）
${(firstName || "").trim()}

◆ 持ち味が裏目に出るとき（但し書きの材料）
裏目に出るときの行動: ${sh ? sh.歪む行動 : "（取得できず）"}
気づきにくい仕組み: ${sh ? sh.気づかぬ構造 : "（取得できず）"}`;
}

// セクションごとの入力（Ⅱ改。全部入りの入力は使わない。五行の重なり・エネルギー条件は渡さない）
//   引数の lastName・n_adj・overlap は互換のために受け取るだけで使わない
// eslint-disable-next-line no-unused-vars
export function buildSectionInputs(firstName, lastName, gender, adjustedState, ln_interface, n_adj, n_L1, overlap) {
  const attr = attrBlock(gender);
  return {
    attr,
    mission: `${attr}\n\n${buildBirthdayBlock(n_L1)}`,
    missionLiving: `${attr}\n\n${buildMissionSignBlock(n_L1)}`,
    trait: `${attr}\n\n${buildNameBlock(firstName, adjustedState, ln_interface)}`,
    traitText: buildTraitText(firstName),
    guide: `${attr}\n\n${buildGuideBlock(firstName)}`,
  };
}

const RULES = (withHypothesis) => `${CONFIDENTIAL_RULE}${withHypothesis ? `\n${HYPOTHESIS_RULE}` : ""}\n${STYLE_RULE}\n${GENDER_RULE}`;

const SPIRITUAL_BAN = "宗教的・スピリチュアルな語（魂・宇宙・天命・導き・運命・波動・エネルギー）";

// 表示の順番：0 キャッチ／1 持って生まれた使命／2 使命を生きているとき／3 名前に宿る持ち味／4 持ち味が活きるとき・裏目に出るとき（定型文）／5 迷ったときの道しるべ
export const SECTION_TITLES = [
  "あなたはこんな人",
  "持って生まれた使命",
  "使命を生きているとき",
  "名前に宿る持ち味",
  "持ち味が活きるとき・裏目に出るとき",
  "迷ったときの道しるべ",
];

export function buildSectionPrompts(inputs) {
  return [
    { title: SECTION_TITLES[0], prompt:`あなたはKOTONEという自己理解診断アプリの、一流のコピーライターです。
診断を受けた人が「これ、わたしのことだ」と感じ、心が動く一行を書いてください。

【ゴール】読んだ人の感情を動かす：
ワクワク（可能性に気づく高揚）/ 温かさ（肯定されるじんわりした安心）
安らぎ（ありのままでいい落ち着き）/ 興奮（自分の中の力に火がつく感覚）

【材料（先に書かれた診断文。キャッチはここからだけ作る）】
＜名前に宿る持ち味＞
__TRAIT__
＜持って生まれた使命＞
__MISSION__

【必ず以下の順序で思考してから書くこと】
STEP 1 主役は【材料】の「名前に宿る持ち味」に固定する。複数の特徴を並べない
STEP 2 前半は持ち味の自然な行動、後半は「持って生まれた使命」の向かう先にする
STEP 3 能力・性格・抽象概念を書かない。【材料】に書かれている行動から、実際に目撃できる行動を選ぶ。【材料】にない物・色・場面を新しく足さない。【材料】の言い回しをそのまま写さず、短い言葉に言い換える
NG：本質を見抜く / 可能性を統合する / 優しい
OK：誰よりも早く動き出す / 納得するまで考え続ける / 最後までやり抜く
STEP 4 前半と後半は「〜ながら、」「〜て、」でつなぐ。使命へ向かう形のつなぎ（「〜で、〜を形にしていく人」など）も使ってよい。「だから」「〜することで〜を果たす」のような説明調のつなぎは使わない
STEP 5 キャッチコピー化する
・25〜35文字程度
・「〜人」で終える
・「のに」禁止 / 動詞の単独使用禁止

【入力データ】
${inputs.attr}
${RULES(false)}
STEP 1〜4の思考は出力しない。最も心が動く一行を1つだけ出力してください。前置き・説明不要。` },

    { title: SECTION_TITLES[1], prompt:`あなたはKOTONEという自己理解診断アプリの診断文ライターです。
【タスク】入力データの「◆ 誕生日」だけをもとに、この人が持って生まれた使命を示してください。
主役は「使命」。「才能」と「育ちの土壌」は、使命を支える補助として扱う。
【重要】お名前・名前の音への言及は厳禁。使命の意味を足したり、別の使命に言い換えたりしない。
【出力構造（厳守）】
① 「あなたが持って生まれた使命は、〜ことです。」（使命の意味を保ち、言い回しは自然に整えてよい。この一文は言い切る。「使命の一つは」とぼかさない）
② その使命を、才能がどう支えているか（1〜2文。「たとえば〜」で目撃できる行動を1つ含める）
③ 育ちの土壌：人生の前半、どんな空気の中で何を身につけてきたか（1文。「〜してきたのではないでしょうか」のように、本人が思い当たるかを確かめられる書き方にする）
【入力データ】
${inputs.mission}
${RULES(false)}
構造①〜③のみ出力。前置き不要。` },

    { title: SECTION_TITLES[2], prompt:`あなたはKOTONEという自己理解診断アプリの診断文ライターです。
【タスク】この人が使命を生きているときの状態を、心が満たされている場面として書いてください。前のセクション「持って生まれた使命」の続きとして読める書き方にする。
【重要】お名前・名前の音への言及は厳禁。使命の言い換えや要約から書き始めない。
【出力構造（厳守）】
① 「この使命を生きているとき、あなたの心は自然と満たされていきます。」（言い回しは自然に整えてよい）
② 「たとえば、〜」で始まる具体的な場面（2文）。本人の内側の手応え（充実感・静かな満足・落ち着き）を中心に書く。周りの人のひと言は入れても1つまで。使命の言葉に込められた戒め（例：「上手に使いこなす」「最後まで見届ける」）があれば、場面の中の振る舞いとして表す
③ その満たされた感覚が、使命を生きている目印になる、という趣旨の1文（和らげはこの一文だけ使ってよい）
【禁止】影・欠点・使命から遠ざかる合図／予言（「必ず」「きっと〜喜びが訪れる」）／${SPIRITUAL_BAN}／入力にない物・色・場面を足す
【入力データ】
${inputs.missionLiving}
${RULES(true)}
構造①〜③のみ出力。前置き不要。` },

    { title: SECTION_TITLES[3], prompt:`あなたはKOTONEという自己理解診断アプリの診断文ライターです。
【タスク】入力データの「名(エンジン)」と「姓」の情報だけをもとに、この人のいちばんの持ち味＝自然な動き方を書いてください。
【重要】お誕生日・使命への言及は厳禁。「何ができるか（能力）」ではなく「どう動くか」を書く。
【出力構造（厳守）】
① 「あなたのいちばんの持ち味は、〜です。」（どう動くかを一言で。構造用語禁止・定型句禁止）
② 具体的な状況→行動→結果の流れ（2〜3文。「たとえば、〜」を含める）
【入力データ】
${inputs.trait}
${RULES(true)}
構造①②のみ出力。前置き不要。` },

    // Ⅱ改：このセクションは AI で生成せず、核の音の定型文をそのまま出す
    { title: SECTION_TITLES[4], static: inputs.traitText },

    { title: SECTION_TITLES[5], prompt:`あなたはKOTONEという自己理解診断アプリの診断文ライターです。
【タスク】この診断を読んだ人が、人生の分かれ道で迷ったときに使える判断の基準を、短い言葉にして贈ってください。

【材料（先に書かれた診断文。ここからだけ作る）】
＜持って生まれた使命＞
__MISSION__
＜名前に宿る持ち味＞
__TRAIT__

【出力構造（厳守）】
① 名前で呼びかける（「〇〇さんへ。」。入力データの名をそのままの表記で使う）
② 二択の道しるべ（1文）：「〜か、〜かで迷ったら、〜の方を選んでください。」の形。二つの選択肢は、どちらも筋の通った選び方にする（良い／悪いの対比にしない）。選ぶ側は持ち味の自然な動きに沿わせる
③ 但し書き（1文）：入力データの「持ち味が裏目に出るとき」か、使命の言葉に込められた戒めから、一つだけ添える
④ 合言葉（「」付き。5〜15字）：持ち味と使命の両方を含む、その人のための短い言葉
【禁止】既存の格言・名言・ことわざの引用／実在の人物／予言／${SPIRITUAL_BAN}／称賛／材料の要約のくり返し
【入力データ】
${inputs.guide}
${RULES(false)}
構造①〜④のみ出力。前置き不要。` },
  ];
}
