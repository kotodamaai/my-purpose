// KOTONE 中継サーバー（Cloudflare Worker: kotone-proxy）
//   POST /        … 受け取った中身を Anthropic Messages API にそのまま渡す（これまでどおり）
//   POST /survey  … β比較版のアンケート回答を、非公開の GitHub リポジトリに1件1ファイルで保存する
// シークレット・変数（Cloudflare の Settings → Variables and Secrets）
//   API_KEY       … Anthropic の API キー（シークレット。登録済み）
//   GITHUB_TOKEN  … 保存先リポジトリだけに書き込める GitHub のトークン（シークレット）
//   SURVEY_REPO   … 保存先リポジトリ。例 kotodamaai/kotone-survey（テキスト）
// このファイルは控え。実際に動くのは Cloudflare の画面に貼ったコード。
const SURVEY_ORIGIN = "https://kotodamaai.github.io";
const SURVEY_MAX_BYTES = 200 * 1024;

export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
      status, headers: { "Content-Type": "application/json", ...corsHeaders },
    });

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname === "/survey") {
      try {
        // 公開ページ（kotodamaai.github.io）から以外の送信は受け付けない
        if (request.headers.get("Origin") !== SURVEY_ORIGIN) return json({ error: "origin not allowed" }, 403);
        if (!env.GITHUB_TOKEN || !env.SURVEY_REPO) return json({ error: "survey storage is not configured" }, 503);
        const text = await request.text();
        if (new TextEncoder().encode(text).length > SURVEY_MAX_BYTES) return json({ error: "too large" }, 413);
        const record = JSON.parse(text);
        if (!record || record.schema !== "kotone-beta-compare-1") return json({ error: "unexpected schema" }, 400);
        record.receivedAt = new Date().toISOString();

        // 保存先：responses/2026-12/2026-12-26T02-13-00-000Z_ab12cd.json
        const now = new Date();
        const stamp = now.toISOString().replace(/[:.]/g, "-");
        const rand = crypto.getRandomValues(new Uint8Array(3)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "");
        const path = `responses/${stamp.slice(0, 7)}/${stamp}_${rand}.json`;

        const bytes = new TextEncoder().encode(JSON.stringify(record, null, 2));
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));

        const gh = await fetch(`https://api.github.com/repos/${env.SURVEY_REPO}/contents/${path}`, {
          method: "PUT",
          headers: {
            "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "kotone-proxy",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ message: `survey: ${stamp}`, content: btoa(binary) }),
        });
        if (!gh.ok) return json({ error: `github ${gh.status}` }, 502);
        return json({ ok: true, path });
      } catch (e) {
        return json({ error: e.message }, 500);
      }
    }

    // これまでの中継（変更なし）
    try {
      const body = await request.json();
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": env.API_KEY,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify(body)
      });
      const data = await resp.json();
      return new Response(JSON.stringify(data), {
        status: resp.status,
        headers: { "Content-Type": "application/json", ...corsHeaders }
      });
    } catch (e) {
      return json({ error: e.message }, 500);
    }
  }
};
