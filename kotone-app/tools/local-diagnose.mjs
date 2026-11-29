#!/usr/bin/env node
// KOTONE ローカル診断（開発用）
//
// アプリ本体の生成処理（作る順番・先に書いた本文の差し込み・点検・作り直し）をそのまま動かし、
// API の代わりに、手元の Claude Code（claude -p）に文章を書かせる。
// Claude Code に Pro などのサブスクでログインしていれば、API の残高は使わない。
//
// 使い方（kotone-app フォルダで）：
//   node tools/local-diagnose.mjs --ln おおの --fn あきお --date 1967-11-19 --gender male
//
// オプション：
//   --ln      姓（ひらがな・カタカナ。省略可）
//   --fn      名（ひらがな・カタカナ。必須）
//   --date    生年月日 YYYY-MM-DD（必須）
//   --gender  male / female / other（必須）
//   --app     診断に使う kotone-app フォルダ（省略時はこのスクリプトのある kotone-app）
//             Ⅰ ver3.5 で試すときは、release/v3.5-I を別フォルダに取り出してそこを指定する
//   --model   claude -p に渡すモデル（既定 sonnet。本番は Sonnet 5.5）
//   --effort  claude -p に渡す考える量（既定 low。本番と同じ）
//   --out     結果の保存先フォルダ（既定 experiments/local-runs）
//
// 結果は Markdown（読む用）と JSONL（全呼び出しのプロンプトと答え）で保存する。

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) continue;
    const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    a[k.slice(2)] = v;
  }
  return a;
}

const args = parseArgs(process.argv.slice(2));
const appDir = resolve(args.app || join(here, ".."));
const model = args.model || "sonnet";
const effort = args.effort || "low";
const outDir = resolve(args.out || join(here, "..", "experiments", "local-runs"));

const firstName = (args.fn || "").trim();
const lastName = (args.ln || "").trim();
const gender = args.gender || "";
const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(args.date || "");
if (!firstName || !m || !["male", "female", "other"].includes(gender)) {
  console.error("使い方: node tools/local-diagnose.mjs --fn あきお --ln おおの --date 1967-11-19 --gender male [--app <kotone-app>]");
  process.exit(1);
}
const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];

// ---- Claude Code（claude -p）を呼ぶ ----
// ANTHROPIC_API_KEY が環境にあると、Claude Code はサブスクではなく API の課金で動く。必ず外す。
const childEnv = { ...process.env };
delete childEnv.ANTHROPIC_API_KEY;
delete childEnv.ANTHROPIC_AUTH_TOKEN;

const SYSTEM_PROMPT = "あなたは日本語の文章を書くライターです。ユーザーの指示に厳密に従い、指示された出力だけを返してください。前置き・説明・コードブロックは付けないでください。";
const CLAUDE_BIN = process.env.CLAUDE_BIN || "claude";
// 日本語のシステムプロンプトはファイルで渡す（Windows のコマンド行で文字化け・分割しないように）
const workDir = mkdtempSync(join(tmpdir(), "kotone-local-"));
const systemPromptFile = join(workDir, "system-prompt.txt");
writeFileSync(systemPromptFile, SYSTEM_PROMPT);
const winQuote = (a) => (a === "" ? '""' : /[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);

function runClaude(prompt) {
  return new Promise((resolveP, reject) => {
    const cliArgs = ["-p", "--model", model, "--effort", effort, "--tools", "", "--system-prompt-file", systemPromptFile, "--no-session-persistence", "--output-format", "text"];
    // リポジトリの CLAUDE.md などを読ませないよう、作業フォルダは一時フォルダにする
    // Windows の npm 版（claude.cmd）はシェル経由でないと起動できないので、引数を引用符で守る
    const win = process.platform === "win32";
    const child = spawn(CLAUDE_BIN, win ? cliArgs.map(winQuote) : cliArgs, { cwd: workDir, env: childEnv, shell: win });
    let out = "", err = "";
    child.stdout.on("data", (b) => (out += b));
    child.stderr.on("data", (b) => (err += b));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`claude -p が失敗しました（終了コード ${code}）: ${err.trim() || out.trim()}`));
      resolveP(out.trim());
    });
    child.stdin.end(prompt);
  });
}

// ---- アプリが中継サーバーに送る通信を、claude -p への呼び出しに差し替える ----
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
mkdirSync(outDir, { recursive: true });
const base = `${stamp}_${lastName}${firstName}`;
const logPath = join(outDir, `${base}.jsonl`);
let callNo = 0;

globalThis.fetch = async (_url, init) => {
  const body = JSON.parse(init.body);
  const prompt = body.messages?.[0]?.content ?? "";
  const no = ++callNo;
  const kind = prompt.startsWith("以下の文章を") ? "check" : prompt.includes("【前回の問題点】") ? "fix" : "generate";
  process.stderr.write(`  [${no}] ${kind} …\n`);
  const t0 = Date.now();
  const text = await runClaude(prompt);
  appendFileSync(logPath, JSON.stringify({ no, kind, ms: Date.now() - t0, prompt, text }) + "\n");
  return new Response(JSON.stringify({ content: [{ type: "text", text }], stop_reason: "end_turn" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

// ---- アプリと同じ手順で入力を作る（InputForm.jsx の handleSubmit と同じ） ----
const imp = (p) => import(pathToFileURL(join(appDir, "src", p)).href);
const E = await imp("utils/kotodamaEngine.js");
const N = await imp("utils/numerologyEngine.js");
const G = await imp("utils/gogyoEngine.js");
const { generateAllSections } = await imp("utils/aiGenerator.js");
const { VERSIONS } = await imp("data/version.js");

const fn_L1 = E.getKotodamaL1(firstName);
const fn_L2 = E.buildL2WithTags(fn_L1);
const ln_interface = lastName ? E.getSurnameInterface(lastName) : null;
const n_L1 = N.getNumerologyL1(y, mo, d);
const n_adj = N.getNumerologyAdjustment(n_L1);
const overlap = G.judgeNameBirthdayGogyo(firstName, y, mo, d);
const adjustedState = E.adjustWithNumerology(fn_L2, n_adj);
const output = E.transformWithSurname(adjustedState, ln_interface);

const params = { firstName, lastName, year: y, month: mo, day: d, gender, birthdayEstimated: false, fn_L1, fn_L2, ln_interface, n_L1, n_adj, overlap, adjustedState, output };

const label = `MY PURPOSE ${VERSIONS.series || "Ⅰ"} ver${VERSIONS.app}（prompt ${VERSIONS.prompt}）`;
console.error(`${label} で診断します：${lastName} ${firstName}／${y}-${mo}-${d}／${gender}／model ${model}・effort ${effort}`);

const results = [];
await generateAllSections(
  params,
  (idx, title, text, usedModel, checkOk, err) => {
    results[idx] = { title, text, checkOk, err };
    console.error(`  ✓ ${title}${err ? `（エラー: ${err}）` : checkOk ? "" : "（点検で作り直し）"}`);
  },
  () => {},
);

// ---- 保存 ----
const md = [
  `# ${lastName} ${firstName}（${y}年${mo}月${d}日生まれ）`,
  "",
  `- 版：${label}`,
  `- 生成：claude -p --model ${model} --effort ${effort}（Claude Code・サブスク）`,
  `- 呼び出し回数：${callNo}`,
  "",
  ...results.flatMap((r) => [`## ${r.title}`, "", r.err ? `（エラー：${r.err}）` : r.text || "（空）", "", r.checkOk === false ? "_※ 点検で指摘があり、作り直した本文です_\n" : ""]),
].join("\n");
const mdPath = join(outDir, `${base}.md`);
writeFileSync(mdPath, md);
console.error(`\n保存しました：\n  ${mdPath}\n  ${logPath}`);
console.log(md);
