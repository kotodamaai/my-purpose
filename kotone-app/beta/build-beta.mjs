// KOTONE β比較版を1枚の HTML にまとめる（リポジトリ直下の beta/index.html に書き出す）
//   使い方：kotone-app で `npm run build:beta`
//   辞書・指示文・機械チェックはページに入れない。診断文は中継サーバー（非公開の kotone-worker）の /diagnose で作る
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { PROXY_URL, LEAD_TEXT } from "../src/data/prompts.js";

const here = dirname(fileURLToPath(import.meta.url));
const APP_VERSION = "0.2";

const data = {
  appVersion: APP_VERSION,
  builtAt: new Date().toISOString(),
  proxyUrl: PROXY_URL,
  lead: LEAD_TEXT,
};

const template = readFileSync(resolve(here, "template.html"), "utf8");
const app = readFileSync(resolve(here, "app.js"), "utf8");
const json = JSON.stringify(data).replace(/</g, "\\u003c");
const html = template
  .replace("__PROXY_ORIGIN__", new URL(PROXY_URL).origin)
  .replace("/*__DATA__*/", () => json)
  .replace("/*__APP__*/", () => app.replace(/<\/script/gi, "<\\/script"));

const outDir = resolve(here, "../../beta");
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, "index.html"), html);
console.log(`beta/index.html を書き出しました（${(html.length / 1024).toFixed(1)} KB, ver${APP_VERSION}）`);
