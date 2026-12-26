/* KOTONE β比較版（A モード＝レイ型・解析風／S モード＝ルミナ型・物語風、Ⅱ改の構成）
 * 1回の入力から2種類の診断文を作り、読み比べてアンケートに答えてもらう。
 * 診断文は中継サーバー（Cloudflare Worker: kotone-proxy）の /diagnose で作る。辞書・指示文・機械チェックはこのページに置かない。
 * アンケートは /survey に送り、非公開リポジトリに保存する（送れないときだけ端末に保存）。
 * このファイルは build-beta.mjs で template.html に差し込み、リポジトリ直下の beta/index.html を作る。
 */
'use strict';
(() => {
const get = id => document.getElementById(id);
const DATA = JSON.parse(get('kotone-data').textContent);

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

// 生年月日の候補（直接入力もでき、欄を押すと一覧からも選べる）
function fillOptions(id, values) {
  const list = document.getElementById(id);
  for (const v of values) { const o = document.createElement('option'); o.value = String(v); list.append(o); }
}
fillOptions('birth-year-list', Array.from({ length: now.getFullYear() - 1900 + 1 }, (_, i) => now.getFullYear() - i));
fillOptions('birth-month-list', Array.from({ length: 12 }, (_, i) => i + 1));
fillOptions('birth-day-list', Array.from({ length: 31 }, (_, i) => i + 1));

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

/* ───────── 診断は中継サーバー（Worker）で作る ─────────
 * 辞書・指示文・機械チェックはページに置かない（非公開の kotone-worker の中だけにある）。
 * ページは名前・生年月日・性別とモードを /diagnose に送り、返ってきた診断文と定型文を表示する。 */
const toHiragana = s => String(s || '').normalize('NFC').replace(/[\s\u3000]/g, '')
  .replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const CLIENT_TIMEOUT_MS = 180000;

async function requestDiagnosis(mode, input) {
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
    let failure;
    try {
      const resp = await fetch(new URL('/diagnose', DATA.proxyUrl), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, input }), signal: ctrl.signal,
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) return data;
      failure = Object.assign(Error(data.message || data.error || `HTTP ${resp.status}`), { retryable: resp.status >= 500 && resp.status !== 502 });
    } catch (e) {
      failure = e.name === 'AbortError' ? Object.assign(Error('時間切れ'), { retryable: false })
        : Object.assign(e, { retryable: e instanceof TypeError });
    } finally {
      clearTimeout(timer);
    }
    if (!failure.retryable || attempt >= 1) throw failure;
    await new Promise(r => setTimeout(r, 2000));
  }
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
function traitTextChapter(container, fixed, title, subA, subB) {
  if (!fixed) return;
  const ch = chapter(container, title);
  ch.append(node('p', subA, 'sub'));
  paragraphs(ch, fixed.light);
  ch.append(node('p', subB, 'sub'));
  paragraphs(ch, fixed.shadow);
  if (fixed.note) ch.append(node('p', fixed.note));
}

function renderA(container, d, { report: r, fixed }) {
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
  traitTextChapter(container, fixed, 'あなたの光と影', '持ち味が活きるとき', '裏目に出るとき');
  paragraphs(chapter(container, '今のあなたと本来の可能性'), r.reflection);
  paragraphs(chapter(container, 'あなたへの道しるべ'), r.guidance);
}

function renderS(container, d, { report: r, fixed }) {
  container.replaceChildren();
  container.append(node('p', DATA.lead, 'lead'));
  const catchSec = chapter(container, 'あなたはこんな人');
  catchSec.classList.add('catch');
  catchSec.append(node('p', r.catch, 'catch-line'));
  paragraphs(chapter(container, '持って生まれた使命'), r.mission);
  paragraphs(chapter(container, '使命を生きているとき'), r.living);
  paragraphs(chapter(container, '名前に宿る持ち味'), r.trait);
  traitTextChapter(container, fixed, '持ち味が活きるとき・裏目に出るとき', '■ 持ち味が活きるとき', '■ 裏目に出るとき');
  const g = chapter(container, '迷ったときの道しるべ');
  g.append(node('p', `${d.input.given}さんへ。`));
  g.append(node('p', r.guide.choice), node('p', r.guide.caution), node('p', `「${r.guide.motto}」`, 'motto'));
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
}

async function runMode(d, mode) {
  d.status[mode] = 'loading';
  setPanelState(mode, 'loading', `${modeLabels[mode]}の診断文を作成しています…`);
  updateStatus(d);
  try {
    const res = await requestDiagnosis(mode, d.input);
    if (d !== diagnosis) return;
    d.reports[mode] = res.report;
    d.logs[mode] = res.log;
    d.status[mode] = 'done';
    renderers[mode](panels[modes.indexOf(mode)], d, res);
    showUnresolved(res.unresolved);
  } catch (e) {
    if (d !== diagnosis) return;
    console.warn('[KOTONE β]', mode, e);
    d.status[mode] = 'error';
    d.logs[mode] = { error: String(e.message || e) };
    setPanelState(mode, 'error', `${modeLabels[mode]}の診断文を作成できませんでした（${e.message || e}）。`);
  }
  updateStatus(d);
}

function showUnresolved(list) {
  const note = get('unresolved-sounds');
  note.hidden = !list?.length;
  note.textContent = list?.length ? `いまの辞書で読みを確定できない文字（${list.join('・')}）があります。読める音だけで診断しています。` : '';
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
  if (/^[んーっゃゅょぁぃぅぇぉゎゐゑ]/u.test(input.given)) {
    get('given').setCustomValidity('名の最初の文字を確認してください。');
    get('given').reportValidity();
    return;
  }
  const same = diagnosis && Object.keys(input).every(k => input[k] === diagnosis.input[k]);
  if (!same) {
    diagnosis = { input, reports: {}, logs: {}, status: {}, startedAt: new Date().toISOString() };
    showUnresolved([]);
    feedback.reset();
    validateInterests();
    get('open-survey').hidden = true;
    selectMode(0);
    const d = diagnosis;
    // A モードを先に表示する。呼び出しは同時に始める（待ち時間を短くするため）
    for (const mode of modes) runMode(d, mode);
  }
  const [y, mo, da] = input.birth.split('-').map(Number);
  get('result-who').textContent = `${input.family} ${input.given} さん\u3000${y}年${mo}月${da}日生まれ`;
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
  const record = {
    schema: 'kotone-beta-compare-1',
    app: { name: 'KOTONE β比較版', version: DATA.appVersion, builtAt: DATA.builtAt },
    input: diagnosis.input,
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

})();
