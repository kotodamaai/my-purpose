import { PROXY_URL, buildSectionInputs, buildSectionPrompts } from '../data/prompts.js';

// ver3.1：スマホで「Load failed」（通信が途中で切れる）が出るため、
//   ・1回の通信に時間制限（60秒）を設ける
//   ・通信エラー・タイムアウト・429/5xx は、少し待って最大2回やり直す
//   ・画面が裏に回っている間は、表に戻るまで待ってからやり直す
const REQUEST_TIMEOUT_MS = 60000;
const RETRY_WAITS_MS = [1500, 4000];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function waitUntilVisible() {
  if (typeof document === "undefined" || !document.hidden) return Promise.resolve();
  return new Promise(resolve => {
    const onVis = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", onVis); resolve(); } };
    document.addEventListener("visibilitychange", onVis);
  });
}

// ver3.3：モデルを 5.5 世代に切り替え
//   fast（各セクションの生成・点検）＝ Claude Haiku 5.5／strong（作り直し・修正）＝ Claude Sonnet 5.5
//   5.5 世代は temperature を受け付けない（指定すると 400）。考える量は output_config.effort で決める
//   Haiku 5.5 は考える処理を止められないので effort を low にし、考える分のトークンを max_tokens に上乗せする
//   Sonnet 5.5 は thinking: between_tools で前もって考える処理を止める
//   中継サーバーが 5.5 世代を受け付けない場合（400/404）は、4.5 世代に自動で戻す
const MODELS = {
  fast:   { id: "claude-haiku-5-5",  extra: { thinking: { type: "adaptive" },      output_config: { effort: "low" } }, thinkHeadroom: 1500 },
  strong: { id: "claude-sonnet-5-5", extra: { thinking: { type: "between_tools" }, output_config: { effort: "low" } }, thinkHeadroom: 300 },
};
const LEGACY_MODELS = { fast: "claude-haiku-4-5-20251001", strong: "claude-sonnet-4-5" };
const NEW_TOKENIZER_FACTOR = 1.3; // 5.5 世代は同じ文章を約3割多いトークンで数える
let useLegacy = false;
export const modelLabel = (role) => (useLegacy ? { fast: "Haiku4.5", strong: "Sonnet4.5" } : { fast: "Haiku5.5", strong: "Sonnet5.5" })[role];

function buildBody(prompt, role, maxTokens, temperature) {
  const messages = [{ role: "user", content: prompt }];
  if (useLegacy) return { model: LEGACY_MODELS[role], max_tokens: maxTokens, temperature, messages };
  const m = MODELS[role];
  return { model: m.id, max_tokens: Math.ceil(maxTokens * NEW_TOKENIZER_FACTOR) + m.thinkHeadroom, ...m.extra, messages };
}

async function callProxyOnce(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!resp.ok) {
      const e = await resp.json().catch(() => ({}));
      const err = new Error(e.error?.message || `HTTP ${resp.status}`);
      err.retryable = resp.status === 429 || resp.status >= 500;
      err.status = resp.status;
      throw err;
    }
    const data = await resp.json();
    const text = data.content?.map(c => c.text || "").join("") || "";
    if (!text.trim()) console.warn("[KOTONE] 本文が空で返りました", { model: body.model, stop_reason: data.stop_reason, usage: data.usage });
    return text;
  } catch (e) {
    // fetch 自体の失敗（Safari の「Load failed」、Chrome の「Failed to fetch」）と時間切れはやり直し対象
    if (e.name === "AbortError") { const t = new Error("時間切れ"); t.retryable = true; throw t; }
    if (e instanceof TypeError) e.retryable = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// role: "fast"（Haiku）か "strong"（Sonnet）。temperature は 4.5 世代に戻ったときだけ使う
export async function callProxy(prompt, role, maxTokens = 550, temperature = 0.5) {
  for (let attempt = 0; ; attempt++) {
    const sentLegacy = useLegacy; // 同時に走る呼び出しがあるので、送った時点の世代で判断する
    try {
      await waitUntilVisible();
      return await callProxyOnce(buildBody(prompt, role, maxTokens, temperature));
    } catch (e) {
      if (!sentLegacy && (e.status === 400 || e.status === 404)) {
        if (!useLegacy) console.warn("[KOTONE] 5.5 世代のモデルが使えなかったため 4.5 世代に戻します:", e.message);
        useLegacy = true;
        continue;
      }
      if (!e.retryable || attempt >= RETRY_WAITS_MS.length) throw e;
      await sleep(RETRY_WAITS_MS[attempt]);
    }
  }
}

// 生成のあいだ画面が消えないようにする（対応ブラウザのみ。iOS Safari 16.4 以降など）
async function requestWakeLock() {
  try {
    if (typeof navigator !== "undefined" && navigator.wakeLock) return await navigator.wakeLock.request("screen");
  } catch { /* 対応していない・許可されない場合は何もしない */ }
  return null;
}

// Ⅱ 0.1（11-29 改訂）：点検の観点を「不自然な動詞・比喩」から、読みにくさの主な原因4つに広げた。指摘は最大3行
async function selfCheck(text) {
  const p = `以下の文章を、日本語の校正者として読んでください。次の4点に当てはまる箇所があれば、「NG: 箇所 → 修正案」の形で1行ずつ、多くても3行まで返してください。なければ「OK」とだけ返してください。
1. 日常では使わない言葉の組み合わせ・意味がずれた動詞や比喩（例：言葉を差し向ける）
2. 主語の「あなた」が消え、出来事がひとりでに起きている書き方（例：〜している姿があります）
3. 同じ言葉・同じ言い回し・同じ文末のくり返し
4. 「かもしれません」「傾向があります」「可能性があります」の重ねがけ（例：〜やすいかもしれません）や、一つの文章での多用
---
${text}`;
  return (await callProxy(p, "strong", 160)).trim();
}

/**
 * 全セクションをAI生成する
 * @param {object} params - 診断パラメータ
 * @param {function} onSectionComplete - コールバック(idx, title, text, model)
 * @param {function} onSectionStart - コールバック(idx, title, status)
 */
export async function generateAllSections(params, onSectionComplete, onSectionStart) {
  const { firstName, lastName, gender, adjustedState, output, ln_interface, n_adj, n_L1, overlap } = params;

  const stateWithInteraction = adjustedState
    ? { ...adjustedState, interaction: output ? output.interaction : null }
    : null;

  const inputs = buildSectionInputs(firstName, lastName, gender, stateWithInteraction, ln_interface, n_adj, n_L1, overlap);
  const sections = buildSectionPrompts(inputs);


  // 作る順番（表示の順番とは別）。ver3.5／Ⅱ改：4（持ち味が活きるとき・裏目に出るとき）は定型文なので AI を呼ばない
  //   ① 生まれ持った使命・使命のサイン・道具・道具のサイン（互いに独立なので同時に作る）
  //   ② キャッチと問い（どちらも ①の「使命」と「道具」の本文だけを材料にする）
  // 数字は表示の位置（0:キャッチ 1:生まれ持った使命 2:使命のサイン 3:道具 4:道具のサイン 5:問い）
  const GENERATION_STEPS = [[1, 2, 3, 4], [0, 5]];
  // 先に書いた文章を、後のプロンプトへ差し込む
  const FILL = { 1: "__MISSION__", 3: "__TRAIT__" };
  const fill = (token, value) => {
    for (const s2 of sections) if (s2.prompt) s2.prompt = s2.prompt.split(token).join(value);
  };

  const runSection = async (i) => {
    const sec = sections[i];
    // Ⅱ改：定型文のセクションは AI を呼ばず、そのまま出す（点検もしない）
    if (sec.static !== undefined) {
      if (onSectionComplete) onSectionComplete(i, sec.title, sec.static, "定型文", true);
      return;
    }
    if (onSectionStart) onSectionStart(i, sec.title, "generating");

    try {
      // キャッチ(idx=0)は毎回ぶれないよう揺らぎを抑える
      const temp = i === 0 ? 0.1 : 0.5;
      // ver3.4：最初から Sonnet 5.5 で作る（ver3.3 の公開版では、Haiku 5.5 の結果がすべて Sonnet に作り直されていたため）
      let text = await callProxy(sec.prompt, "strong", 550, temp);
      let usedModel = modelLabel("strong");

      // 本文が空で返ったときだけ、もう一度作る
      if (!text.trim()) {
        if (onSectionStart) onSectionStart(i, sec.title, "retry-sonnet");
        text = await callProxy(sec.prompt, "strong", 550, temp);
        usedModel = modelLabel("strong") + "↑";
      }

      if (onSectionStart) onSectionStart(i, sec.title, "checking");
      const checkResult = await selfCheck(text);
      // ver3.2：答えに「NG」が入っているときだけ不合格にする（「OK。」「OKです」などを不合格にしない）
      //   ver3.4：点検も Sonnet で行う。点検の答えが空のときは合格扱いにせず、そのまま通したことを記録する
      if (!checkResult) console.warn("[KOTONE] 点検の答えが空でした（セクション", i, "）");
      const checkOk = !/NG/i.test(checkResult);

      if (!checkOk) {
        if (onSectionStart) onSectionStart(i, sec.title, "fixing");
        text = await callProxy(
          sec.prompt + `\n\n【前回の問題点】\n${checkResult}\n上記を修正して再生成してください。`,
          "strong",
          550,
        );
        usedModel = modelLabel("strong") + "修";
      }

      // 構造指示の番号（①②③）が本文に漏れたら取り除く
      if (text) text = text.replace(/^[ \t\u3000]*[①②③④⑤][ \t\u3000]*/gm, '');

      if (FILL[i]) fill(FILL[i], (text || "（未取得）").trim());

      if (onSectionComplete) onSectionComplete(i, sec.title, text, usedModel, checkOk);
    } catch (e) {
      // 失敗時も差し込み先を埋めてから継続
      if (FILL[i]) fill(FILL[i], "（未取得）");
      if (onSectionComplete) onSectionComplete(i, sec.title, null, null, false, String(e.message || e));
    }
  };

  const wakeLock = await requestWakeLock();
  try {
    for (const step of GENERATION_STEPS) {
      await Promise.all(step.map(runSection));
    }
  } finally {
    try { if (wakeLock) await wakeLock.release(); } catch { /* 何もしない */ }
  }
}
