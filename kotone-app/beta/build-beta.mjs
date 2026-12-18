// KOTONE β比較版を1枚の HTML にまとめる（リポジトリ直下の beta/index.html に書き出す）
//   使い方：kotone-app で `npm run build:beta`
//   辞書は src/data/ の正本どおりのデータから毎回作り直す（β の中で辞書を手で直さない）
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import { PROXY_URL, CONFIDENTIAL_RULE, HYPOTHESIS_RULE, STYLE_RULE, GENDER_RULE, LEAD_TEXT } from "../src/data/prompts.js";
import { SOUND_MATERIAL, DAKUON_MAP, HANDAKUON, GLIDE_MAP } from "../src/data/L1_dictionary.js";
import { SOUND_TALENTS } from "../src/data/soundTalents.js";
import { SOUND_SHADOW } from "../src/data/soundShadow.js";
import { SOUND_TRAIT_TEXT, TRAIT_NOTE } from "../src/data/traitText.js";
import { NUMEROLOGY_V1 } from "../src/data/numerologyV1.js";

const here = dirname(fileURLToPath(import.meta.url));
const APP_VERSION = "0.1";

const sounds = {};
for (const s of Object.keys(SOUND_MATERIAL)) {
  const t = SOUND_TALENTS[s], sh = SOUND_SHADOW[s], tt = SOUND_TRAIT_TEXT[s];
  if (!t || !sh || !tt) throw new Error(`辞書がそろっていない音: ${s}`);
  if (t.一言 !== SOUND_MATERIAL[s]) throw new Error(`一言が正本と合わない: ${s}`);
  sounds[s] = {
    label: SOUND_MATERIAL[s], talents: t.才能, duality: t.二面性,
    scene: sh.活きる場面, overuse: sh.歪む行動, blind: sh.気づかぬ構造,
    light: tt.活きるとき, shadow: tt.裏目に出るとき,
  };
}
if (Object.keys(sounds).length !== 44) throw new Error("44音そろっていない");
for (let n = 0; n <= 9; n++) if (!NUMEROLOGY_V1[n]) throw new Error(`数秘辞書に ${n} がない`);

const data = {
  appVersion: APP_VERSION,
  builtAt: new Date().toISOString(),
  versions: {
    kotodama: "正本 v3.2（言霊辞書パック v0.2。注記の欄は渡さない）",
    soundShadow: "3.1（層1）",
    traitText: "0.2",
    numerology: "KOTONE 数秘辞書 V1.0 / 20261213（追記版）",
    promptA: "レイ型（β外装 2026-12-16 の指示）＋KOTONE 共通の安全の決まり",
    promptS: "Ⅱ改 ver0.1 の構成と決まり・数秘 V1.0 対応（β0.1）",
  },
  proxyUrl: PROXY_URL,
  sounds,
  numbers: NUMEROLOGY_V1,
  kana: { dakuon: DAKUON_MAP, handakuon: [...HANDAKUON], glide: GLIDE_MAP },
  notes: TRAIT_NOTE,
  lead: LEAD_TEXT,
  rules: {
    confidential: CONFIDENTIAL_RULE, hypothesis: HYPOTHESIS_RULE, style: STYLE_RULE, gender: GENDER_RULE,
    spiritualBan: "宗教的・スピリチュアルな語（魂・宇宙・天命・導き・運命・波動・エネルギー）",
  },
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
