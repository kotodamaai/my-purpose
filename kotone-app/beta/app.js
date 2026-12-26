/* KOTONE β比較版（A モード＝レイ型・構造分析／S モード＝ルミナ型・物語、Ⅱ改の構成）
 * 1回の入力から、同じ辞書材料で2種類の診断文を作り、読み比べてアンケートに答えてもらう。
 * 辞書：50音 正本 v3.2（言霊辞書パック v0.2。注記の欄は渡さない）／定型文 v0.2／シャドー v3.1／KOTONE 数秘辞書 V1.0
 * AI：中継サーバー経由で Claude Haiku 5.5（安さ優先）。モードごとに1回呼び、決まりを機械で確かめ、外れたときだけ1回直させる。
 * このファイルは build-beta.mjs で template.html に差し込み、リポジトリ直下の beta/index.html を作る。
 */
'use strict';
(() => {
const get = id => document.getElementById(id);
const DATA = JSON.parse(get('kotone-data').textContent);
const PARAMS = new URLSearchParams(location.search);
const DEV = PARAMS.has('dev');              // 開発用：指示文の表示・取り込み・モデル切り替え・使用量
const AI_OFF = DEV && PARAMS.get('ai') === 'off'; // 開発用：AI を呼ばず、取り込みだけで試す

const profile = get('profile');
const feedback = get('feedback');
const tabs = [get('tab-a'), get('tab-s')];
const panels = [get('panel-a'), get('panel-s')];
const modes = ['A', 'S'];
const modeLabels = { A: 'A モード（解析風）', S: 'S モード（物語風）' };
const agreement = ['納得できた', '一部納得できた', '納得できなかった'];
const usefulness = ['役に立った', '少し役に立った', '役に立たなかった'];
const comparison = ['A モード（解析風）', 'S モード（物語風）', 'どちらも良かった', 'どちらも良くなかった'];
const interests = ['自己診断の深掘り', '相性・人間関係診断', '興味なし'];
let diagnosis = null;

const now = new Date();
const latestBirth = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

/* ───────── 名前の読み（言霊辞書パック v0.2 §1 の決まり／本体アプリの decomposeSounds と同じ扱い） ───────── */
const toHiragana = s => String(s || '').normalize('NFC').replace(/[\s\u3000]/g, '')
  .replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const HANDAKUON = new Set(DATA.kana.handakuon);
const MARK_TEXT = {
  重み: '濁音。清音の意味が、重く強めに表れる',
  弾み: '半濁音。は行の意味に、弾みが加わる',
  軽快: '拗音。軽快さが加わる',
  伸長: '長音。少し強まり、伸びやかさが加わる',
  内向き: '撥音が続く。働きが内向きになる',
  瞬発: '促音。瞬発が加わる',
};

function readName(raw) {
  const name = toHiragana(raw);
  const sounds = [];        // { sound, surface, share, marks, pos, small }
  const nameMarks = [];     // 名全体に添える響き（促音）
  const unresolved = [];
  let pos = 0;
  const last = () => sounds.filter(s => !s.small).at(-1);
  for (let i = 0; i < name.length; i++) {
    const ch = name[i];
    const next = name[i + 1];
    if (ch === 'っ') { if (!nameMarks.includes('瞬発')) nameMarks.push('瞬発'); continue; }
    if (ch === 'ー') { const p = last(); if (p) { p.share += 0.5; p.marks.push('伸長'); } else unresolved.push(ch); continue; }
    if (ch === 'ん') { const p = last(); if (p) p.marks.push('内向き'); else unresolved.push(ch); continue; }
    const base = ch === 'を' ? 'お' : (DATA.kana.dakuon[ch] || ch);
    if (!DATA.sounds[base]) { unresolved.push(ch); continue; }
    const marks = [];
    let amp = 1;
    if (HANDAKUON.has(ch)) marks.push('弾み');
    else if (DATA.kana.dakuon[ch]) { marks.push('重み'); amp = 4 / 3; }
    if (next && DATA.kana.glide[next]) {
      marks.push('軽快');
      sounds.push({ sound: base, surface: ch + next, share: 0.5 * amp, marks, pos });
      sounds.push({ sound: DATA.kana.glide[next], surface: next, share: 0.5, marks: [], pos, small: true });
      i++; pos++;
      continue;
    }
    sounds.push({ sound: base, surface: ch, share: amp, marks, pos });
    pos++;
  }
  return { sounds, nameMarks, unresolved };
}

function numerology(birth) {
  const sum = s => [...String(s)].reduce((t, d) => t + Number(d), 0);
  const S = sum(birth.replace(/\D/g, ''));
  const reduction = [S];
  while (reduction.at(-1) >= 10) reduction.push(sum(reduction.at(-1)));
  return { S, reduction, A: reduction.at(-1), B: S % 10 };
}

function derive(input) {
  const given = readName(input.given);
  const family = readName(input.family);
  const first = given.sounds[0] || null;
  return {
    given, family,
    // marks は定型文の注記（濁音・半濁音）だけに使う。allMarks は材料として AI に渡す響き
    core: first ? { sound: first.sound, marks: first.marks.filter(m => m === '重み' || m === '弾み'), allMarks: [...first.marks] } : null,
    numbers: numerology(input.birth),
  };
}

/* ───────── 両モード共通の材料（同じ辞書・同じ算出条件で比べるため、材料は一つにする） ───────── */
function soundLine(entry, index, list, withScene) {
  const d = DATA.sounds[entry.sound];
  const earlier = list.slice(0, index).findIndex(e => e.sound === entry.sound);
  const head = `${index + 1}.${entry.small ? '（小さく添う音）' : ''}`;
  if (earlier !== -1) return `${head} （${earlier + 1}番目と同じ音）`;
  const parts = [`一言: ${d.label}`, `才能: ${d.talents}`];
  if (d.duality) parts.push(`別の面（主にしない）: ${d.duality}`);
  if (withScene) parts.push(`活きる場面: ${d.scene}`);
  const marks = entry.marks.length ? `（響き: ${entry.marks.join('・')}）` : '';
  return `${head} ${parts.join(' ／ ')}${marks}`;
}

function materialsText(d) {
  const L = [];
  L.push('◆ 属性', `性別: ${d.input.gender || '回答しない'}（言葉づかいのためだけに使う）`, '');
  L.push('◆ お名前から（持ち味の材料）');
  L.push('名と姓は一体で働く。主役は「名の核」に固定する。ほかの音は、核の動き方に添える色合いとしてだけ使う。');
  if (d.trace.core) {
    const c = DATA.sounds[d.trace.core.sound];
    L.push('【名の核】いちばんの持ち味（名の頭の音）');
    L.push(`・一言: ${c.label}`, `・才能: ${c.talents}`);
    if (c.duality) L.push(`・別の面（主の才能とは別。主役にはしない）: ${c.duality}`);
    for (const m of d.trace.core.allMarks) L.push(`・響き: ${MARK_TEXT[m]}`);
    L.push(`・活きる場面: ${c.scene}`, `・裏目に出る動き: ${c.overuse}`, `・気づきにくい仕組み: ${c.blind}`);
  } else {
    L.push('【名の核】読み取れず（核を決めつけない）');
  }
  const rest = d.trace.given.sounds;
  if (rest.length > 1) {
    L.push('【名の音】（頭から順に。後ろの音ほど働きは控えめ。1番目が核）');
    rest.forEach((e, i) => { if (i > 0) L.push(soundLine(e, i, rest, false)); });
  }
  const fam = d.trace.family.sounds;
  if (fam.length) {
    L.push('【姓の音】（名と一体で働く。姓だけを取り出して書かない）');
    fam.forEach((e, i) => L.push(soundLine(e, i, fam, false)));
  }
  const marks = [...new Set([...d.trace.given.nameMarks, ...d.trace.family.nameMarks])];
  if (marks.length) L.push(`【名前全体に添える響き】${marks.map(m => MARK_TEXT[m]).join('／')}`);
  if (d.trace.core) {
    const c = DATA.sounds[d.trace.core.sound];
    L.push('', '◆ 画面に定型文として出る「持ち味が活きるとき・裏目に出るとき」（アプリが表示する。同じ内容を本文でくり返さない）');
    L.push(`活きるとき: ${c.light}`, `裏目に出るとき: ${c.shadow.replace(/\n/g, ' ')}`);
  }
  const n = d.trace.numbers;
  const num = k => DATA.numbers[k];
  const line = k => `${num(k).本質}（${num(k).中核作用}。言い方の例：${num(k).表現例}）`;
  L.push('', '◆ お誕生日から（使命の材料）');
  L.push(`使命の主作用: ${line(n.A)}`);
  L.push(`使命の補足作用: ${n.A === n.B ? `主作用と同じ作用（${num(n.B).本質}）` : line(n.B)}`);
  for (const k of [...new Set([n.A, n.B])]) if (num(k).区別) L.push(`（${num(k).本質}の区別：${num(k).区別}）`);
  L.push('言い方の例は例示で、固定の文ではない。');
  return L.join('\n');
}

/* ───────── 指示文 ───────── */
const R = DATA.rules;
// A モード：レイの β 外装（2026-12-16）の指示をそのまま保ち、KOTONE 全体の安全の決まりだけを足す
// 診断の方法は非公開（どの音・どの数を見ているかを本文に書かない）
const METHOD_SECRET = '診断の方法は非公開。名前のどの音を見ているか（頭の音・最初の音・響き・音の意味など）や、誕生日から何をどう計算しているかを、本文で説明しない。「お名前の〜から」「お誕生日の〜から」「この読みでは」のように、根拠の出どころを書かない。結果だけを、その人の動き方や向かう先として書く';
const COMMON_SAFETY = `【KOTONE 全体の決まり】
・音の名前（ひらがな一文字の呼び名）、数字、言霊・数秘術などの仕組みの名前、「主作用」「補足作用」「辞書」などの内部の言葉を本文に出さない
・${METHOD_SECRET}
・未来の予言、運勢の良し悪しを書かない
・${R.spiritualBan}を使わない
・火・炎・燃える・爆発のような、危うい連想のある比喩を使わない
・性別は呼びかけや言葉づかいのためだけに使う。性格・才能・場面の読みには使わない`;

function promptA(d) {
  return [
    'KOTONE β版の日本語診断文（A モード：構造分析型）を書いてください。',
    '参照できるのは末尾の辞書材料だけです。職業、年齢、過去、性格や体験を事実として断定せず、場面は「たとえば」の仮の描写としてください。核は指定されたものを使い、核が空なら決めつけません。姓の外見や社会的役割、才能の順位、音や数字の相互作用・合成、持ち味と使命の関係の型を新しく決めないでください。旧辞書の使命文、マスターナンバーの特別な意味、終結の解釈も加えません。使命の主作用と補足作用を尊重し、読者が持ち味の活かし方を考えられる文にします。辞書にない才能を足さないでください。',
    'titleは短い見出し。essenceは本質を2〜3段落。talentsは根拠のある才能と働きを組の配列 [["才能","発揮される力"]] で、材料から説明できる範囲で書きます。missionは中心の一文と具体的な説明。dailyは日常の具体例を3段落。reflectionは現状を振り返る2〜3問。guidanceは小さな行動と短い結び。光と影はアプリが定型文を差し込むので出力不要。A全体は定型文を含めて1200〜1800字を目安にします。',
    COMMON_SAFETY,
    '返すのはJSONオブジェクトだけ。通常の文字列に段落の改行を入れ、本文にMarkdownの記号や見出しを追加しないでください。',
    '{"title":"","essence":"","talents":[["",""]],"mission":"","daily":"","reflection":"","guidance":""}',
    '辞書材料',
    materialsText(d),
  ].join('\n\n');
}

// S モード：MY PURPOSE Ⅱ改 ver0.1 の構成（6セクション）を、数秘辞書 V1.0 の材料で書く。Ⅱ改の決まり（prompts.js）をそのまま使う
function promptS(d) {
  return `あなたはKOTONEという自己理解診断アプリの診断文ライターです。
下の【材料】だけを使って、この人の診断文を書いてください。読んだ人が「これ、わたしのことだ」と感じ、心が動く文章にします。

【書くもの（この順番で書く）】
■ mission「持って生まれた使命」：材料の「お誕生日から」だけを使う。お名前・名前の響きには触れない
① 「あなたが持って生まれた使命は、〜ことです。」の一文。使命の主作用を、文の中心の動き（「〜こと」の直前の動き）にする。補足作用は、進め方（「〜ながら」）、向かう先（「〜ように」）、続き（「〜し、それを〜」）のどれか一つの形で添える。作用の意味を足したり、別の意味に言い換えたりしない。言い回しは日常の言葉に整えてよい。この一文は言い切る（「使命の一つは」とぼかさない）
② その使命が、ふだんの暮らしや仕事でどう表れるか（1〜2文。「たとえば〜」で、目撃できる行動を1つ含める）
■ living「使命を生きているとき」：mission の続きとして読める書き方。お名前・名前の響きには触れない。使命の言い換えや要約から書き始めない
① 「この使命を生きているとき、あなたの心は自然と満たされていきます。」（言い回しは自然に整えてよい）
② 「たとえば、〜」で始まる具体的な場面（2文）。本人の内側の手応え（充実感・静かな満足・落ち着き）を中心に書く。周りの人のひと言は入れても1つまで
③ その満たされた感覚が、使命を生きている目印になる、という趣旨の1文（和らげはこの一文だけ使ってよい）
禁止：影・欠点・使命から遠ざかる合図
■ trait「名前に宿る持ち味」：材料の「お名前から」だけを使う。お誕生日・使命には触れない。「何ができるか（能力）」ではなく「どう動くか」を書く。主役は名の核に固定し、持ち味を並べない
① 「あなたのいちばんの持ち味は、〜です。」（どう動くかを一言で。定型句は使わない）
② 具体的な状況→行動→結果の流れ（2〜3文。「たとえば、〜」を含める）。名のほかの音や姓の音は、核の動き方に添える色合いとしてだけ使う。画面に出る定型文（活きるとき・裏目に出るとき）と同じ場面をくり返さない
■ catch「あなたはこんな人」：書き終えた trait と mission だけから作る、心が動く一行
・前半は持ち味の自然な行動、後半は使命の向かう先。「〜ながら、」「〜て、」でつなぐ（「〜で、〜を形にしていく人」のような、使命へ向かうつなぎも可）。「だから」「〜することで〜を果たす」のような説明調のつなぎは使わない
・能力・性格・抽象語ではなく、目撃できる行動で書く。trait と mission にない物・色・場面を足さない。言い回しをそのまま写さず、短い言葉に言い換える
・25〜35字。「〜人」で終える。「のに」は使わない
■ guide「迷ったときの道しるべ」：書き終えた mission と trait から作る。呼びかけ（「〇〇さんへ。」）はアプリが付けるので書かない
・choice：「〜か、〜かで迷ったら、〜の方を選んでください。」の1文。二つの選択肢は、どちらも筋の通った選び方にする（良い／悪いの対比にしない）。選ぶ側は持ち味の自然な動きに沿わせる
・caution：但し書きの1文。材料の「裏目に出る動き」「気づきにくい仕組み」から一つだけ添える
・motto：合言葉。5〜15字。持ち味と使命の両方を含む、その人のための短い言葉。「」は付けない
禁止：既存の格言・名言・ことわざの引用／実在の人物／称賛／材料の要約のくり返し

【全体の決まり】
${R.confidential}
【診断の方法は非公開】${METHOD_SECRET}
${R.style}
${R.gender}
【living と trait にだけかける決まり】
${R.hypothesis}
【禁止（全体）】${R.spiritualBan}／未来の予言（「必ず」「きっと〜」）／材料にない物・色・場面を足す

【出力】JSONオブジェクトだけを返す。前置き・説明・Markdown は書かない。
{"mission":"","living":"","trait":"","catch":"","guide":{"choice":"","caution":"","motto":""}}
・mission・living・trait は、①②③の区切りごとに改行（\\n）を入れる。①②③の番号は書かない

【材料】
${materialsText(d)}`;
}

/* ───────── 中継サーバー経由の呼び出し（本体アプリ aiGenerator.js と同じ形） ───────── */
const MODELS = {
  haiku:  { id: 'claude-haiku-5-5',  label: 'Haiku 5.5',  extra: { thinking: { type: 'adaptive' },      output_config: { effort: 'low' } }, headroom: 1500, legacy: 'claude-haiku-4-5-20251001', legacyLabel: 'Haiku 4.5' },
  sonnet: { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', extra: { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } }, headroom: 300,  legacy: 'claude-sonnet-4-5',         legacyLabel: 'Sonnet 4.5' },
};
const TOKEN_FACTOR = 1.3;            // 5.5 世代は同じ文章を約3割多いトークンで数える
const REQUEST_TIMEOUT_MS = 120000;
const RETRY_WAITS_MS = [1500, 4000];
const MAX_TOKENS = { A: 3000, S: 2400 };
let modelKey = DEV && PARAMS.get('model') === 'sonnet' ? 'sonnet' : 'haiku';
let useLegacy = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function buildBody(prompt, maxTokens) {
  const m = MODELS[modelKey];
  const messages = [{ role: 'user', content: prompt }];
  if (useLegacy) return { model: m.legacy, max_tokens: maxTokens, temperature: 0.7, messages };
  return { model: m.id, max_tokens: Math.ceil(maxTokens * TOKEN_FACTOR) + m.headroom, ...m.extra, messages };
}

async function callOnce(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(DATA.proxyUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    if (!resp.ok) {
      const e = await resp.json().catch(() => ({}));
      const err = Error(e.error?.message || `HTTP ${resp.status}`);
      err.status = resp.status;
      err.retryable = resp.status === 429 || resp.status >= 500;
      throw err;
    }
    const data = await resp.json();
    const text = (data.content || []).map(c => c.text || '').join('');
    return { text, usage: data.usage || null, model: data.model || body.model, stop: data.stop_reason || null };
  } catch (e) {
    if (e.name === 'AbortError') { const t = Error('時間切れ'); t.retryable = true; throw t; }
    if (e instanceof TypeError) e.retryable = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function callAI(prompt, maxTokens) {
  for (let attempt = 0; ; attempt++) {
    const sentLegacy = useLegacy;
    try {
      return await callOnce(buildBody(prompt, maxTokens));
    } catch (e) {
      if (!sentLegacy && (e.status === 400 || e.status === 404)) {
        console.warn('[KOTONE β] 5.5 世代のモデルが使えなかったため 4.5 世代に戻します:', e.message);
        useLegacy = true;
        continue;
      }
      if (!e.retryable || attempt >= RETRY_WAITS_MS.length) throw e;
      await sleep(RETRY_WAITS_MS[attempt]);
    }
  }
}

/* ───────── 回答の読み取りと、決まりの機械チェック ───────── */
function parseJSON(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const s = t.indexOf('{');
  const e = t.lastIndexOf('}');
  if (s < 0 || e <= s) throw Error('JSON が見つかりません');
  return JSON.parse(t.slice(s, e + 1));
}
const clean = v => String(v ?? '')
  .replace(/^[ \t\u3000]*[①②③④⑤][ \t\u3000]*/gm, '')
  .replace(/\*\*/g, '').replace(/^#+\s*/gm, '')
  .replace(/\n{2,}/g, '\n').trim();

function normalize(mode, obj) {
  if (!obj || typeof obj !== 'object') throw Error('JSON の形が違います');
  if (mode === 'A') {
    const out = {};
    for (const k of ['title', 'essence', 'mission', 'daily', 'reflection', 'guidance']) out[k] = clean(obj[k]);
    out.talents = Array.isArray(obj.talents)
      ? obj.talents.filter(r => Array.isArray(r) && r.length >= 2).map(r => [clean(r[0]), clean(r[1])]).filter(r => r[0] && r[1])
      : [];
    return out;
  }
  const g = obj.guide && typeof obj.guide === 'object' ? obj.guide : {};
  const choice = clean(g.choice).replace(/^.{1,12}さんへ。\s*/, '');
  return {
    mission: clean(obj.mission), living: clean(obj.living), trait: clean(obj.trait),
    catch: clean(obj.catch).replace(/^「(.*)」$/, '$1'),
    guide: { choice, caution: clean(g.caution), motto: clean(g.motto).replace(/^「(.*)」$/, '$1') },
  };
}

const COMMON_CHECKS = [
  [/魂|宇宙|天命|導き|運命|波動|エネルギー/g, '宗教的・スピリチュアルな語'],
  [/火|炎|燃え|燃や|爆発/g, '火・炎の連想がある言葉'],
  [/「[ぁ-ゖァ-ヶ]」/g, '音の名前（一文字の呼び名）'],
  [/言霊|音霊|数秘|五十音|50音|主作用|補足作用|辞書|使命数|誕生数/g, '仕組みや内部の言葉'],
  [/(?:お?名前|名)の(?:頭|最初|先頭|はじめ|音|響き)|(?:頭|最初|先頭)(?:に|の)?ある音|最初の音|頭の音|音の(?:響き|意味|持つ)|響きが|響きから|この読み|(?:お?誕生日|生年月日)の(?:数|数字|合計|計算)|(?:お?名前|お?誕生日|生年月日)から(?:読|見|わか|分か)/g, '診断の方法（どの音・どの数を見ているか）の説明'],
];
const allText = (mode, r) => mode === 'A'
  ? [r.title, r.essence, ...r.talents.flat(), r.mission, r.daily, r.reflection, r.guidance].join('\n')
  : [r.catch, r.mission, r.living, r.trait, r.guide.choice, r.guide.caution, r.guide.motto].join('\n');

function problemsOf(mode, r) {
  const p = [];
  const text = allText(mode, r);
  for (const [re, why] of COMMON_CHECKS) {
    const hits = [...new Set(text.match(re) || [])];
    if (hits.length) p.push(`${why}を使っている（${hits.join('、')}）`);
  }
  if (mode === 'A') {
    for (const k of ['title', 'essence', 'mission', 'daily', 'reflection', 'guidance']) if (!r[k]) p.push(`${k} が空`);
    if (r.talents.length < 2) p.push('talents が2行に満たない（[["才能","発揮される力"]] の配列で書く）');
    if (text.length < 600) p.push('全体が短すぎる（途中で切れている可能性）');
    return p;
  }
  for (const k of ['mission', 'living', 'trait', 'catch']) if (!r[k]) p.push(`${k} が空`);
  if (!r.guide.choice || !r.guide.caution || !r.guide.motto) p.push('guide の choice・caution・motto のどれかが空');
  if (r.mission && !/あなたが持って生まれた使命は、/.test(r.mission)) p.push('mission が「あなたが持って生まれた使命は、〜ことです。」で始まっていない');
  if (r.mission && !/ことです。/.test(r.mission.split('\n')[0])) p.push('mission の最初の一文が「〜ことです。」で終わっていない');
  if (/お名前|名前|響き/.test(r.mission + r.living)) p.push('mission・living でお名前に触れている');
  if (r.living && !/使命を生きているとき/.test(r.living.split('\n')[0])) p.push('living が「この使命を生きているとき、〜」で始まっていない');
  if (r.trait && !/あなたのいちばんの持ち味は、/.test(r.trait)) p.push('trait が「あなたのいちばんの持ち味は、〜です。」で始まっていない');
  if (/誕生日|使命/.test(r.trait)) p.push('trait でお誕生日・使命に触れている');
  const c = r.catch.replace(/[。」\s]+$/, '');
  if (c && !/人$/.test(c)) p.push('catch が「〜人」で終わっていない');
  if (c && (c.length < 20 || c.length > 40)) p.push(`catch が ${c.length} 字（25〜35字にする）`);
  if (/のに/.test(c)) p.push('catch に「のに」を使っている');
  if (r.guide.choice && !/迷ったら/.test(r.guide.choice)) p.push('guide.choice が「〜か、〜かで迷ったら、〜の方を選んでください。」の形でない');
  const m = r.guide.motto;
  if (m && (m.length < 4 || m.length > 16)) p.push(`guide.motto が ${m.length} 字（5〜15字にする）`);
  const hedges = (text.match(/かもしれません|傾向があります|可能性があります/g) || []).length;
  if (hedges > 2) p.push(`「かもしれません」などの和らげが ${hedges} 回（living の最後の一文だけにする）`);
  if (/やすいかもしれません|こともあるかもしれません/.test(text)) p.push('和らげの重ねがけがある（〜やすいかもしれません 等）');
  if (/(^|\n)(お名前から|お誕生日から)/.test(text)) p.push('書き出しに「お名前から」「お誕生日から」を使っている');
  return p;
}

// 1回目の結果が決まりから外れたときだけ、指摘と前回の出力を付けて1回だけ直させる（安さ優先。Sonnet の点検は使わない）
async function generate(mode, d, onStatus) {
  const prompt = mode === 'A' ? promptA(d) : promptS(d);
  const log = { attempts: [], model: null, usage: { input_tokens: 0, output_tokens: 0 }, problems: [], ms: 0 };
  const t0 = performance.now();
  let report = null;
  let raw = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ask = attempt === 0 ? prompt
      : `${prompt}\n\n【前回の出力】\n${raw}\n\n【前回の出力の問題点】\n${log.problems.map(x => '・' + x).join('\n')}\n問題点だけを直し、ほかは変えずに、JSON 全体をもう一度出力してください。`;
    if (attempt) onStatus('決まりに合わせて直しています');
    const res = await callAI(ask, MAX_TOKENS[mode]);
    log.model = res.model;
    if (res.usage) {
      log.usage.input_tokens += res.usage.input_tokens || 0;
      log.usage.output_tokens += res.usage.output_tokens || 0;
    }
    raw = res.text;
    let problems;
    let candidate = null;
    try {
      candidate = normalize(mode, parseJSON(res.text));
      problems = problemsOf(mode, candidate);
    } catch (e) {
      problems = [`JSON として読み取れない（${e.message}）。JSON オブジェクトだけを、最後の } まで出力する`];
    }
    if (res.stop === 'max_tokens') problems.unshift('出力が途中で切れた。文字数の目安を守って短めに書く');
    log.attempts.push({ stop: res.stop, problems });
    log.problems = problems;
    if (candidate) report = candidate;
    if (!problems.length) break;
  }
  log.ms = Math.round(performance.now() - t0);
  if (!report) throw Error('診断文を読み取れませんでした');
  return { report, log, prompt };
}

/* ───────── 表示 ───────── */
function paragraphs(container, text) {
  for (const line of String(text).split('\n')) if (line.trim()) container.append(node('p', line.trim()));
}
function chapter(container, title) {
  const s = node('section', null, 'chapter');
  s.append(node('h4', title));
  container.append(s);
  return s;
}
function traitTextChapter(container, d, title, subA, subB) {
  if (!d.trace.core) return;
  const c = DATA.sounds[d.trace.core.sound];
  const ch = chapter(container, title);
  ch.append(node('p', subA, 'sub'));
  paragraphs(ch, c.light);
  ch.append(node('p', subB, 'sub'));
  paragraphs(ch, c.shadow);
  const mark = d.trace.core.marks[0];
  if (mark === '重み') ch.append(node('p', DATA.notes.voiced));
  if (mark === '弾み') ch.append(node('p', DATA.notes.semi));
}
function modelNote(container, log) {
  if (log?.model) container.append(node('p', `生成：${modelName(log.model)}${log.attempts.length > 1 ? '（直し1回）' : ''}`, 'model-note'));
}
function modelName(id) {
  for (const m of Object.values(MODELS)) { if (id.startsWith(m.id)) return m.label; if (id.startsWith(m.legacy)) return m.legacyLabel; }
  return id;
}

function renderA(container, d, r, log) {
  container.replaceChildren();
  container.append(node('h3', r.title));
  paragraphs(chapter(container, 'あなたの本質'), r.essence);
  const table = node('table');
  const hr = table.createTHead().insertRow();
  for (const t of ['才能', '発揮される力']) { const th = node('th', t); th.scope = 'col'; hr.append(th); }
  const body = table.createTBody();
  for (const [a, b] of r.talents) { const row = body.insertRow(); row.append(node('td', a), node('td', b)); }
  chapter(container, 'あなたが持っている才能').append(table);
  paragraphs(chapter(container, 'あなたの使命'), r.mission);
  paragraphs(chapter(container, '日常に現れるあなたの特性'), r.daily);
  traitTextChapter(container, d, 'あなたの光と影', '持ち味が活きるとき', '裏目に出るとき');
  paragraphs(chapter(container, '今のあなたと本来の可能性'), r.reflection);
  paragraphs(chapter(container, 'あなたへの道しるべ'), r.guidance);
  modelNote(container, log);
}

function renderS(container, d, r, log) {
  container.replaceChildren();
  container.append(node('p', DATA.lead, 'lead'));
  const catchSec = chapter(container, 'あなたはこんな人');
  catchSec.classList.add('catch');
  catchSec.append(node('p', r.catch, 'catch-line'));
  paragraphs(chapter(container, '持って生まれた使命'), r.mission);
  paragraphs(chapter(container, '使命を生きているとき'), r.living);
  paragraphs(chapter(container, '名前に宿る持ち味'), r.trait);
  traitTextChapter(container, d, '持ち味が活きるとき・裏目に出るとき', '■ 持ち味が活きるとき', '■ 裏目に出るとき');
  const g = chapter(container, '迷ったときの道しるべ');
  g.append(node('p', `${d.input.given}さんへ。`));
  g.append(node('p', r.guide.choice), node('p', r.guide.caution), node('p', `「${r.guide.motto}」`, 'motto'));
  modelNote(container, log);
}
const renderers = { A: renderA, S: renderS };

function setPanelState(mode, state, message) {
  const panel = panels[modes.indexOf(mode)];
  if (state === 'done') return;
  panel.replaceChildren();
  const box = node('div', null, state === 'error' ? 'panel-state error-state' : 'panel-state');
  if (state === 'loading') box.append(node('span', null, 'spinner'));
  box.append(node('p', message));
  if (state === 'error') {
    const again = node('button', 'もう一度作る', 'secondary');
    again.type = 'button';
    again.addEventListener('click', () => runMode(diagnosis, mode));
    box.append(again);
  }
  panel.append(box);
}

function updateStatus(d) {
  const st = modes.map(m => d.status[m]);
  const status = get('result-status');
  if (st.every(s => s === 'done')) {
    status.textContent = 'A モード（解析風）と S モード（物語風）を読み比べて、アンケートにお答えください。';
    get('open-survey').hidden = false;
  } else if (st.includes('loading')) {
    status.textContent = '診断文を作成しています。30秒ほどかかります。A モードから順に表示します。';
    get('open-survey').hidden = true;
  } else {
    status.textContent = '作成できなかった診断文があります。「もう一度作る」を押してください。';
    get('open-survey').hidden = true;
  }
  if (DEV) renderDevLog(d);
}

async function runMode(d, mode) {
  if (AI_OFF) { d.status[mode] = 'waiting'; setPanelState(mode, 'loading', '開発用：AI を呼ばない設定です。下の取り込み欄に回答を貼ってください。'); updateStatus(d); return; }
  d.status[mode] = 'loading';
  setPanelState(mode, 'loading', `${modeLabels[mode]}の診断文を作成しています…`);
  updateStatus(d);
  try {
    const out = await generate(mode, d, msg => { if (d === diagnosis) setPanelState(mode, 'loading', `${modeLabels[mode]}：${msg}…`); });
    if (d !== diagnosis) return;
    d.reports[mode] = out.report;
    d.logs[mode] = out.log;
    d.status[mode] = 'done';
    renderers[mode](panels[modes.indexOf(mode)], d, out.report, out.log);
  } catch (e) {
    if (d !== diagnosis) return;
    console.warn('[KOTONE β]', mode, e);
    d.status[mode] = 'error';
    d.logs[mode] = { error: String(e.message || e) };
    setPanelState(mode, 'error', `${modeLabels[mode]}の診断文を作成できませんでした（${e.message || e}）。`);
  }
  updateStatus(d);
}

/* ───────── 開発用パネル（?dev=1） ───────── */
function renderDevLog(d) {
  const box = get('dev-log');
  if (!box) return;
  const rows = modes.map(m => {
    const l = d.logs[m];
    if (!l) return `${modeLabels[m]}：${d.status[m] || '-'}`;
    if (l.error) return `${modeLabels[m]}：エラー ${l.error}`;
    const u = l.usage;
    return `${modeLabels[m]}：${l.model}／試行 ${l.attempts.length}／入力 ${u.input_tokens}・出力 ${u.output_tokens} トークン／${(l.ms / 1000).toFixed(1)} 秒` +
      (l.problems.length ? `\n  残った指摘：${l.problems.join('／')}` : '') +
      (l.attempts.length > 1 ? `\n  1回目の指摘：${l.attempts[0].problems.join('／')}` : '');
  });
  box.textContent = rows.join('\n');
}
function setupDev(d) {
  if (!DEV) return;
  get('dev-panel').hidden = false;
  get('dev-prompt-a').value = promptA(d);
  get('dev-prompt-s').value = promptS(d);
  get('dev-model').value = modelKey;
  renderDevLog(d);
}
if (DEV) {
  get('dev-model').addEventListener('change', e => { modelKey = e.target.value; useLegacy = false; });
  for (const mode of modes) {
    get('dev-import-' + mode.toLowerCase()).addEventListener('click', () => {
      const msg = get('dev-message');
      try {
        const r = normalize(mode, parseJSON(get('dev-received-' + mode.toLowerCase()).value));
        const problems = problemsOf(mode, r);
        diagnosis.reports[mode] = r;
        diagnosis.logs[mode] = { model: 'imported', attempts: [{ problems }], usage: { input_tokens: 0, output_tokens: 0 }, problems, ms: 0 };
        diagnosis.status[mode] = 'done';
        renderers[mode](panels[modes.indexOf(mode)], diagnosis, r, null);
        msg.textContent = `${modeLabels[mode]}を取り込みました。${problems.length ? '指摘：' + problems.join('／') : '指摘なし'}`;
        updateStatus(diagnosis);
      } catch (e) { msg.textContent = '取り込めませんでした：' + e.message; }
    });
  }
}

/* ───────── 画面の切り替え・入力 ───────── */
function show(view, focus) {
  for (const el of document.querySelectorAll('.view')) el.hidden = el.id !== view + '-view';
  const current = { entry: 0, result: 1, survey: 2, complete: 2 }[view];
  document.querySelectorAll('.progress li').forEach((item, i) => {
    if (i === current) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
    item.classList.toggle('done', i < current);
  });
  get(focus).focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function selectMode(index, focus = false) {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(index === i));
    tab.tabIndex = index === i ? 0 : -1;
    panels[i].hidden = index !== i;
  });
  if (focus) tabs[index].focus();
  const other = modes[1 - index];
  get('switch-mode').textContent = `${modeLabels[other]}を読む`;
  get('switch-mode').dataset.target = String(1 - index);
}
get('switch-mode').addEventListener('click', event => {
  selectMode(Number(event.currentTarget.dataset.target));
  get('result-title').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectMode(index));
  tab.addEventListener('keydown', event => {
    const next = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectMode(next, true);
  });
});

function readInput() {
  const input = Object.fromEntries([...new FormData(profile)].map(([k, v]) => [k, String(v).trim()]));
  const year = get('birth-year').value.trim();
  const month = get('birth-month').value.trim().padStart(2, '0');
  const day = get('birth-day').value.trim().padStart(2, '0');
  const birth = `${year}-${month}-${day}`;
  const parsed = new Date(birth + 'T00:00:00Z');
  if (!/^\d{4}$/.test(year) || year < '1900' || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== birth || birth > latestBirth) {
    throw Error('生年月日を確認してください。');
  }
  return { ...input, family: toHiragana(input.family), given: toHiragana(input.given), gender: input.gender || '回答しない', birth };
}

function choices(group, values, label, type = 'radio') {
  const fieldset = node('fieldset', null, 'options');
  fieldset.append(node('legend', label));
  values.forEach((value, index) => {
    const option = node('label', null, 'option');
    const input = node('input');
    Object.assign(input, { type, name: group, value, required: type === 'radio' && index === 0 });
    option.append(input, node('span', value));
    fieldset.append(option);
  });
  return fieldset;
}
[
  ['mission', '持って生まれた使命に納得できましたか？', agreement],
  ['strengths', '持ち味に納得できましたか？', agreement],
  ['selfUnderstanding', '自己理解に役立ちましたか？', usefulness],
].forEach(([group, title, values], index) => {
  const question = node('section', null, 'question');
  const heading = node('h3', `Q${index + 1}. ${title}`, 'question-title');
  heading.id = 'question-' + group;
  question.setAttribute('aria-labelledby', heading.id);
  const ratings = node('div', null, 'ratings');
  for (const mode of modes) ratings.append(choices(`${group}-${mode}`, values, modeLabels[mode]));
  question.append(heading, ratings);
  get('questions').append(question);
});
get('questions').append(Object.assign(choices('comparison', comparison, 'Q4. AとS、どちらの診断が気に入りましたか？'), { className: 'options question' }));
// Q5・Q6：項目ごとの良し悪し（任意・複数選択可）。項目名は画面の見出しと同じ
const SECTION_NAMES = {
  A: ['あなたの本質', 'あなたが持っている才能', 'あなたの使命', '日常に現れるあなたの特性', 'あなたの光と影', '今のあなたと本来の可能性', 'あなたへの道しるべ'],
  S: ['あなたはこんな人', '持って生まれた使命', '使命を生きているとき', '名前に宿る持ち味', '持ち味が活きるとき・裏目に出るとき', '迷ったときの道しるべ'],
};
[
  ['liked', 'Q5. 特によかった項目はどれですか？（任意・複数選択可）'],
  ['disliked', 'Q6. いまいちだった項目はどれですか？（任意・複数選択可）'],
].forEach(([group, title]) => {
  const question = node('section', null, 'question');
  const heading = node('h3', title, 'question-title');
  heading.id = 'question-' + group;
  question.setAttribute('aria-labelledby', heading.id);
  const ratings = node('div', null, 'ratings');
  for (const mode of modes) ratings.append(choices(`${group}-${mode}`, SECTION_NAMES[mode], modeLabels[mode], 'checkbox'));
  question.append(heading, ratings);
  get('questions').append(question);
});
get('questions').append(Object.assign(choices('interests', interests, 'Q7. 興味のある有料診断はありますか？（複数選択可）', 'checkbox'), { className: 'options question' }));

const interestInputs = [...feedback.querySelectorAll('[name="interests"]')];
const noInterest = interestInputs.at(-1);
function validateInterests(event) {
  if (event?.target.checked) {
    if (event.target === noInterest) for (const i of interestInputs.slice(0, -1)) i.checked = false;
    else noInterest.checked = false;
  }
  interestInputs[0].setCustomValidity(interestInputs.some(i => i.checked) ? '' : '関心のある項目を選択してください。');
}
for (const i of interestInputs) i.addEventListener('change', validateInterests);
validateInterests();

function clearEntryMessage() {
  get('entry-message').hidden = true;
  for (const id of ['family', 'given']) get(id).setCustomValidity('');
}
profile.addEventListener('input', clearEntryMessage);

profile.addEventListener('submit', event => {
  event.preventDefault();
  let input;
  try { input = readInput(); } catch (e) {
    get('entry-message').textContent = e.message;
    get('entry-message').hidden = false;
    get('birth-year').focus();
    return;
  }
  for (const name of ['family', 'given']) {
    if (!/^[ぁ-ゖー]+$/u.test(input[name])) {
      get(name).setCustomValidity('ひらがなで入力してください。');
      get(name).reportValidity();
      return;
    }
  }
  const trace = derive(input);
  if (!trace.core) {
    get('given').setCustomValidity('名の最初の音を読み取れませんでした。ひらがなで入力してください。');
    get('given').reportValidity();
    return;
  }
  const same = diagnosis && Object.keys(input).every(k => input[k] === diagnosis.input[k]);
  if (!same) {
    diagnosis = { input, trace, reports: {}, logs: {}, status: {}, startedAt: new Date().toISOString() };
    feedback.reset();
    validateInterests();
    get('open-survey').hidden = true;
    selectMode(0);
    setupDev(diagnosis);
    const d = diagnosis;
    // A モードを先に表示する。呼び出しは同時に始める（待ち時間を短くするため）
    for (const mode of modes) runMode(d, mode);
  }
  const [y, mo, da] = input.birth.split('-').map(Number);
  get('result-who').textContent = `${input.family} ${input.given} さん\u3000${y}年${mo}月${da}日生まれ`;
  const unresolved = [...new Set([...trace.family.unresolved, ...trace.given.unresolved])];
  const note = get('unresolved-sounds');
  note.hidden = !unresolved.length;
  note.textContent = unresolved.length ? `いまの辞書で読みを確定できない文字（${unresolved.join('・')}）があります。読める音だけで診断しています。` : '';
  show('result', 'result-title');
});

get('edit-profile').onclick = () => show('entry', 'entry-title');
get('open-survey').onclick = () => show('survey', 'survey-title');
get('review-result').onclick = () => show('result', 'result-title');
get('review-feedback').onclick = () => show('survey', 'survey-title');

feedback.addEventListener('submit', async event => {
  event.preventDefault();
  if (!diagnosis || !modes.every(m => diagnosis.status[m] === 'done')) return;
  const values = new FormData(feedback);
  const forBoth = key => Object.fromEntries(modes.map(m => [m, values.get(`${key}-${m}`)]));
  const t = diagnosis.trace;
  const record = {
    schema: 'kotone-beta-compare-1',
    app: { name: 'KOTONE β比較版', version: DATA.appVersion, builtAt: DATA.builtAt, dev: DEV },
    dictionaryVersions: DATA.versions,
    input: diagnosis.input,
    derivation: {
      core: t.core,
      given: t.given.sounds.map(s => ({ sound: s.sound, surface: s.surface, marks: s.marks, small: !!s.small })),
      family: t.family.sounds.map(s => ({ sound: s.sound, surface: s.surface, marks: s.marks, small: !!s.small })),
      nameMarks: [...t.given.nameMarks, ...t.family.nameMarks],
      unresolved: [...t.given.unresolved, ...t.family.unresolved],
      numbers: t.numbers,
    },
    generation: diagnosis.logs,
    reports: diagnosis.reports,
    survey: {
      mission: forBoth('mission'),
      strengths: forBoth('strengths'),
      selfUnderstanding: forBoth('selfUnderstanding'),
      comparison: values.get('comparison'),
      liked: Object.fromEntries(modes.map(m => [m, values.getAll(`liked-${m}`)])),
      disliked: Object.fromEntries(modes.map(m => [m, values.getAll(`disliked-${m}`)])),
      interests: values.getAll('interests'),
      request: values.get('request'),
      comments: values.get('comments'),
    },
    savedAt: new Date().toISOString(),
  };
  // 回答は中継サーバー経由で、非公開の GitHub リポジトリに保存する。送れなかったときだけ、予備としてこの端末に保存する
  const submit = feedback.querySelector('button[type=submit]');
  submit.disabled = true;
  submit.textContent = '送信しています…';
  let sent = false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const resp = await fetch(new URL('/survey', DATA.proxyUrl), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record), signal: ctrl.signal,
    });
    clearTimeout(timer);
    sent = resp.ok;
    if (!sent) console.warn('[KOTONE β] 回答の送信に失敗しました:', resp.status, await resp.text().catch(() => ''));
  } catch (e) {
    console.warn('[KOTONE β] 回答の送信に失敗しました:', e);
  }
  if (!sent) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json;charset=utf-8' }));
    const link = node('a');
    link.href = url;
    link.download = `KOTONE_beta_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  get('complete-sent').hidden = !sent;
  get('complete-saved').hidden = sent;
  submit.disabled = false;
  submit.textContent = '回答を送信する';
  show('complete', 'complete-title');
});

get('restart').onclick = () => {
  profile.reset();
  feedback.reset();
  diagnosis = null;
  for (const p of panels) p.replaceChildren();
  clearEntryMessage();
  validateInterests();
  selectMode(0);
  get('open-survey').hidden = true;
  show('entry', 'intro');
};

// テスト用に、材料と指示文の組み立てだけを外から呼べるようにする（画面の動きには使わない）
window.KOTONE_BETA = { derive, materialsText, promptA, promptS, problemsOf, normalize, parseJSON };
})();
