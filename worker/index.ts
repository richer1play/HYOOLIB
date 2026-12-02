// 휴앤서관 Worker: 여기서 처리하는 주소만 있고, 나머지는 정적 파일(dist/).
//   /ws            열람실 연결 (WebSocket)
//   /api/rooms     관 목록과 오늘의 숫자
//   /api/feedback  의견 보내기·광고 문의 (POST)
//   /api/stand     신간 매대 목록 (신간·베스트·스테디, 정보나루 공공데이터. 비밀값 LIBRARY_KEY 가 있어야 채워짐)
//   /feedback      운영자만 보는 의견 목록 (?key=비밀값, 비밀값 FEEDBACK_KEY 는 Cloudflare 대시보드에서 설정)
//   /feedback/stats  운영자 통계 (같은 쿠키): 날짜별 숫자 + 핵심 가설 판정 + 후원 기록. /feedback/stats.csv 내려받기
//   /feedback/backup 백업 내려받기(JSON, 개인정보 없음) · /feedback/restore 비상 시점 복구(30일) · /feedback/logout 나가기
// 의견이 오면 운영자 메일로 바로 보낸다 (Resend, 비밀값 RESEND_API_KEY · FEEDBACK_TO). 비밀값이 없으면 의견함에만 남는다.

import { MAX_ROOMS, parseFeedback } from "../src/shared/protocol";
import type { Feedback } from "./lobby";
import { statsCsv, statsPage, weekReportText, weekReportsHtml } from "./stats";

export { Room } from "./room";
export { Lobby } from "./lobby";

// /api/rooms 응답을 이 Worker 안에서 잠깐 기억해 둔다 → 입장 화면을 여는 사람이 많아도 안내 데스크는 덜 깨운다
const LOBBY_CACHE_MS = 10_000;
let lobbyCache: { at: number; body: string } | null = null;
// 신간 매대 목록은 하루 한 번 바뀌니 더 오래 기억
const STAND_CACHE_MS = 10 * 60_000;
let standCache: { at: number; body: string; ttl: number } | null = null;

/** 같은 주소(host)에서 연 페이지인지 */
function sameOrigin(request: Request, url: URL): boolean {
  // 브라우저가 알려 주는 "어디서 보낸 요청인지" (요즘 브라우저는 모두 보냄)
  const site = request.headers.get("Sec-Fetch-Site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("Origin");
  if (!origin) return true; // 브라우저가 아닌 곳 (빈도 제한으로 막음)
  if (origin === "null") return false;
  try {
    return new URL(origin).host === url.host;
  } catch {
    return false;
  }
}

/** 보낸 곳 주소를 알아볼 수 없게 줄인 값 (빈도 제한용, 저장하지 않음) */
async function whoHash(request: Request): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hyu:" + ip));
  return [...new Uint8Array(d).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  return crypto.subtle.timingSafeEqual(x, y);
}

interface MailEnv {
  RESEND_API_KEY?: string;
  FEEDBACK_TO?: string; // 받을 메일 주소 (공개 저장소에 적지 않도록 비밀값으로)
  RESEND_URL?: string; // 시험용 (기본: Resend API)
  FEEDBACK_KEY?: string;
}

/** 운영자 메일 (Resend, 비밀값이 있을 때만). 실패해도 의견·보고는 이미 저장돼 있다 */
async function sendMail(env: Env & MailEnv, subject: string, text: string) {
  if (!env.RESEND_API_KEY || !env.FEEDBACK_TO) return;
  try {
    await fetch(env.RESEND_URL ?? "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "휴앤서관 의견함 <onboarding@resend.dev>", to: [env.FEEDBACK_TO], subject, text }),
    });
  } catch {
    /* 메일이 안 가도 의견함·통계에는 남아 있음 */
  }
}

/** 의견을 운영자 메일로 */
async function mailFeedback(env: Env & MailEnv, fb: { kind: string | null; text: string; contact?: string }, host: string) {
  const when = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
  const head = fb.text.replace(/\s+/g, " ").slice(0, 40);
  await sendMail(
    env,
    `[휴앤서관 의견] ${fb.kind ?? "의견"} · ${head}`,
    `${when} (한국 시각)\n종류: ${fb.kind ?? "-"}${fb.contact ? `\n연락처: ${fb.contact}` : ""}\n\n${fb.text}\n\n— 휴앤서관 의견함 · 모아 보기: https://${host}/feedback`,
  );
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ── 보안 헤더 (Worker 가 직접 만드는 응답용. 정적 파일은 public/_headers) ──
const BASE_SEC: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};
const PAGE_SEC: Record<string, string> = {
  ...BASE_SEC,
  // no-referrer 로 두면 양식을 보낼 때 브라우저가 Origin 을 "null" 로 보내 같은 사이트인지 알 수 없다
  "referrer-policy": "same-origin",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
};
const page = (body: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...PAGE_SEC, ...extra } });
const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...BASE_SEC } });

// ── 의견함 들어가기: 비밀값은 한 번만 입력 → 30일 쿠키. 주소에 비밀값이 남지 않게 ──
const FB_COOKIE = "hyu_fb";
const FB_FAIL_MAX = 5; // 이만큼 틀리면
const FB_LOCK_MS = 10 * 60_000; // 이 시간 동안 막음
const fails = new Map<string, { n: number; until: number }>(); // 보낸 곳 요약 → 틀린 횟수 (이 Worker 메모리에만)

async function sessionToken(secret: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hyu-feedback-session:" + secret));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

const PAGE_STYLE = `<style>body{font-family:system-ui,sans-serif;background:#141a30;color:#f6ecd6;margin:0;padding:16px;line-height:1.6}
h1{font-size:20px;color:#ffd98c}ul{list-style:none;padding:0;max-width:720px}li{background:#1a2342;margin:0 0 10px;padding:12px 14px}
.m{color:#aab3cf;font-size:13px;margin:0 0 4px}p{margin:0}b{color:#ffd98c}
form{display:flex;gap:8px;max-width:420px}input{flex:1;font:inherit;padding:8px;background:#0e1224;color:#f6ecd6;border:1px solid #3a4a7a}
button{font:inherit;padding:8px 14px;background:#ffd98c;color:#141a30;border:0}.e{color:#ff9a8a}.ok{color:#8fd19e}code{word-break:break-all;color:#ffd98c}</style>`;

function loginPage(msg = ""): string {
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>휴앤서관 의견함</title>${PAGE_STYLE}
<h1>휴앤서관 의견함</h1>${msg ? `<p class="e">${esc(msg)}</p><br>` : ""}
<form method="post" action="/feedback"><input type="password" name="key" autocomplete="current-password" placeholder="FEEDBACK_KEY" aria-label="비밀값" required><button>열기</button></form>
<br><p class="m">한 번 열면 이 브라우저에서 30일 동안 다시 묻지 않아요.</p></html>`;
}

/** 시점 복구 화면 (운영자 전용). 결과(r)가 있으면 되돌리기 취소용 표를 보여 준다 */
function restorePage(msg = "", r?: { target: string; undo: string }): string {
  const done = r
    ? `<p class="ok">복구를 시작했어요. 몇 초 뒤 <a href="/feedback/stats">통계</a>에서 확인해 주세요.</p><br>
<p>되돌리기를 <b>취소</b>하고 싶으면 아래 표를 '표' 칸에 넣고 다시 실행하세요 (적어 두세요):</p><p><code>${esc(r.undo)}</code></p><br>`
    : "";
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>휴앤서관 시점 복구</title>${PAGE_STYLE}
<h1>비상: 안내 데스크 데이터 시점 복구</h1>${msg ? `<p class="e">${esc(msg)}</p><br>` : ""}${done}
<p class="m">통계·후원 기록·의견함·광고 문의·신간 목록을 고른 시각(30일 안)의 모습으로 되돌려요. 그 뒤에 쌓인 숫자와 의견은 사라져요.
열람실 화면·코드는 바뀌지 않아요 (코드 되돌리기는 docs/OPERATIONS.md). 실행하면 되돌리기 취소용 표가 나와요.</p><br>
<form method="post" action="/feedback/restore" style="flex-direction:column;align-items:stretch;max-width:420px">
<label class="m">되돌릴 시각 (한국 시각)</label><input type="datetime-local" name="when">
<label class="m">또는 표 (되돌리기 취소할 때)</label><input name="bookmark" placeholder="0000007b-0000b26e-…" autocomplete="off">
<label class="m">확인: 되돌리기 라고 적기</label><input name="confirm" autocomplete="off" required>
<button>실행</button></form><br><p class="m"><a href="/feedback/stats" style="color:#ffd98c">통계로</a></p></html>`;
}

function feedbackPage(items: Feedback[], shortKey: boolean): string {
  const rows = items
    .map((f) => {
      const when = new Date(f.at + 9 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
      const contact = f.contact ? `<p class="m">연락처: <b>${esc(f.contact)}</b></p>` : "";
      return `<li><p class="m">${when}${f.kind ? ` · <b>${esc(f.kind)}</b>` : ""}</p>${contact}<p>${esc(f.text).replace(/\n/g, "<br>")}</p></li>`;
    })
    .join("");
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>휴앤서관 의견함</title>${PAGE_STYLE}
<h1>휴앤서관 의견함 (${items.length})</h1><p class="m">의견·광고 문의는 받은 날부터 180일이 지나면 자동으로 지워져요. · <a href="/feedback/stats" style="color:#ffd98c">통계 보기</a> · <a href="/feedback/logout" style="color:#ffd98c">나가기</a></p><br>${
    shortKey ? `<p class="e">비밀값이 짧아요. Cloudflare 에서 16자 이상으로 바꾸는 걸 권해요.</p><br>` : ""
  }<ul>${rows || "<li>아직 들어온 의견이 없어요.</li>"}</ul></html>`;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/rooms") {
      // 열람실 목록과 오늘의 숫자 (안내 데스크)
      if (!lobbyCache || Date.now() - lobbyCache.at > LOBBY_CACHE_MS) {
        lobbyCache = { at: Date.now(), body: JSON.stringify(await env.LOBBY.getByName("lobby").snapshot()) };
      }
      return new Response(lobbyCache.body, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...BASE_SEC },
      });
    }
    if (url.pathname === "/api/stand") {
      if (!standCache || Date.now() - standCache.at > standCache.ttl) {
        const stand = await env.LOBBY.getByName("lobby").getStand();
        // 아직 없으면(처음 받는 중) 금방 다시 물어본다
        standCache = { at: Date.now(), body: JSON.stringify({ stand }), ttl: stand ? STAND_CACHE_MS : 5_000 };
      }
      return new Response(standCache.body, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...BASE_SEC },
      });
    }
    if (url.pathname === "/api/feedback") {
      if (request.method !== "POST") return json({ ok: false, reason: "method" }, 405);
      if (!sameOrigin(request, url)) return json({ ok: false, reason: "origin" }, 403);
      const raw = await request.text();
      if (raw.length > 4096) return json({ ok: false, reason: "long" }, 413);
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ ok: false, reason: "bad" }, 400);
      }
      const fb = parseFeedback(body);
      if (!fb) return json({ ok: false, reason: "bad" }, 400);
      const { r, mail } = await env.LOBBY.getByName("lobby").addFeedback(fb, await whoHash(request));
      if (r === "ok" && mail) ctx.waitUntil(mailFeedback(env, fb, url.host));
      return json({ ok: r === "ok", reason: r }, r === "ok" ? 200 : r === "dup" ? 409 : 429);
    }
    if (url.pathname.startsWith("/feedback/")) {
      // 운영자 전용 (의견함과 같은 쿠키, Path=/feedback): 통계 · CSV · 백업 내려받기 · 시점 복구 · 나가기
      const secret = (env as Env & MailEnv).FEEDBACK_KEY;
      const cookie = readCookie(request, FB_COOKIE);
      if (url.pathname === "/feedback/logout") {
        return new Response(null, {
          status: 303,
          headers: { location: "/feedback", "set-cookie": `${FB_COOKIE}=; Path=/feedback; Max-Age=0; HttpOnly; Secure; SameSite=Strict`, ...PAGE_SEC },
        });
      }
      if (!secret || !cookie || !(await sameSecret(cookie, await sessionToken(secret)))) {
        return new Response(null, { status: 303, headers: { location: "/feedback", ...PAGE_SEC } });
      }
      if (request.method === "POST" && !sameOrigin(request, url)) return page("forbidden", 403);
      const lobby = env.LOBBY.getByName("lobby");
      if (url.pathname === "/feedback/stats" || url.pathname === "/feedback/stats.csv") {
        let msg = "";
        if (request.method === "POST") {
          const f = await request.formData();
          const date = String(f.get("date") ?? "");
          const n = Number(f.get("n"));
          const won = Number(f.get("won"));
          const okNums = Number.isInteger(n) && n >= 0 && n <= 10_000 && Number.isInteger(won) && won >= 0 && won <= 100_000_000;
          msg = okNums && (await lobby.setDonation(date, n, won)) ? `${date} 후원 ${n}건 · ${won.toLocaleString("ko-KR")}원 저장했어요.` : "날짜(지난 400일 안)·건수·금액을 확인해 주세요.";
        }
        const [{ days, today, stand }, weekly] = await Promise.all([lobby.statsDays(400), lobby.weeklyList(12)]);
        if (url.pathname.endsWith(".csv")) {
          return new Response(statsCsv(days), {
            headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="hyoolib-stats-${today}.csv"`, ...PAGE_SEC },
          });
        }
        return page(statsPage(days, today, stand, msg, weekReportsHtml(weekly.reports, weekly.backups)));
      }
      if (url.pathname === "/feedback/weekly" && request.method === "POST") {
        // 운영자가 '지금 만들기' 를 누름 (보통은 매주 월요일 오전 9시 예약 실행이 만든다. 같은 주는 한 번만)
        const { report, fresh } = await lobby.weekly();
        if (fresh) ctx.waitUntil(sendMail(env as Env & MailEnv, `[휴앤서관 주간 보고] ${report.start} ~ ${report.end}`, `${weekReportText(report)}\n\n— 자세히: 통계 페이지 /feedback/stats`));
        return new Response(null, { status: 303, headers: { location: "/feedback/stats", ...PAGE_SEC } });
      }
      if (url.pathname === "/feedback/backup") {
        const week = url.searchParams.get("week");
        if (week) {
          // 매주 자동으로 남긴 백업
          const wb = await lobby.weekBackup(week);
          if (!wb) return page("그 주의 백업이 없어요.", 404);
          return new Response(JSON.stringify(wb, null, 1), {
            headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="hyoolib-backup-week-${week}.json"`, ...PAGE_SEC },
          });
        }
        const b = await lobby.exportBackup();
        const day = new Date(b.at + 9 * 3600_000).toISOString().slice(0, 10);
        return new Response(JSON.stringify(b, null, 1), {
          headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="hyoolib-backup-${day}.json"`, ...PAGE_SEC },
        });
      }
      if (url.pathname === "/feedback/restore") {
        if (request.method !== "POST") return page(restorePage());
        const f = await request.formData();
        if (String(f.get("confirm") ?? "").trim() !== "되돌리기") return page(restorePage("확인 칸에 '되돌리기' 라고 적어야 실행돼요."), 400);
        const when = String(f.get("when") ?? "");
        const mark = String(f.get("bookmark") ?? "").trim();
        let at: number | null = null;
        if (mark) {
          if (!/^[0-9a-f-]{20,120}$/.test(mark)) return page(restorePage("표(bookmark) 모양이 맞지 않아요."), 400);
        } else {
          at = Date.parse(`${when}:00+09:00`);
          if (!Number.isFinite(at) || at > Date.now() - 60_000 || at < Date.now() - 30 * 86_400_000) {
            return page(restorePage("시각은 지금보다 앞이고 30일 안이어야 해요."), 400);
          }
        }
        let r: { target: string; undo: string };
        try {
          r = await lobby.restorePrepare(at, mark || null);
        } catch (e) {
          return page(restorePage(`복구를 시작하지 못했어요 (${String((e as Error)?.message ?? e).slice(0, 120)}). 로컬 개발 서버에서는 지원되지 않아요.`), 500);
        }
        try {
          await lobby.restart(); // 일부러 실패하는 호출 (다시 시작하면서 복구가 적용됨)
        } catch {
          /* 예상된 실패 */
        }
        lobbyCache = null;
        standCache = null;
        return page(restorePage("", r));
      }
      return new Response(null, { status: 303, headers: { location: "/feedback", ...PAGE_SEC } });
    }
    if (url.pathname === "/feedback") {
      const secret = (env as Env & MailEnv).FEEDBACK_KEY;
      if (!secret) return page("의견함 비밀값(FEEDBACK_KEY)이 아직 설정되지 않았어요.", 404);
      // 비밀값은 주소로 받지 않는다 (방문 기록·공유·화면 캡처에 남을 수 있어서). 주소에 붙어 오면 지운 주소로 보낸다
      if (url.searchParams.has("key")) return new Response(null, { status: 303, headers: { location: "/feedback", ...PAGE_SEC } });
      const who = await whoHash(request);
      const f = fails.get(who);
      const token = await sessionToken(secret);
      // 이미 들어온 사람(쿠키)은 그대로 목록을 본다. 잠금은 비밀값을 넣어 보는 쪽에만 (같은 곳의 다른 사람이 틀려도 운영자는 안 막힘)
      const cookie = readCookie(request, FB_COOKIE);
      const session = !!cookie && (await sameSecret(cookie, token));
      if (session && request.method === "GET") {
        const items = await env.LOBBY.getByName("lobby").listFeedback(300);
        return page(feedbackPage(items, secret.length < 16));
      }
      if (request.method !== "POST") return page(loginPage());
      if (f && f.until > Date.now()) return page(loginPage("여러 번 틀려서 잠시 막아 두었어요. 10분 뒤 다시 해 주세요."), 429);
      if (!sameOrigin(request, url)) return page("forbidden", 403);
      // 양식으로 받은 비밀값이 맞으면 쿠키를 준다
      const given = String((await request.formData()).get("key") ?? "");
      if (await sameSecret(given, secret)) {
        fails.delete(who);
        return new Response(null, {
          status: 303,
          headers: {
            location: "/feedback",
            "set-cookie": `${FB_COOKIE}=${token}; Path=/feedback; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict`,
            ...PAGE_SEC,
          },
        });
      }
      const n = (f?.n ?? 0) + 1;
      fails.set(who, { n, until: n >= FB_FAIL_MAX ? Date.now() + FB_LOCK_MS : 0 });
      if (fails.size > 5000) fails.clear();
      return page(loginPage("비밀값이 맞지 않아요."), 403);
    }
    if (url.pathname !== "/ws") return env.ASSETS.fetch(request);

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("열람실 연결 전용 주소예요.", { status: 426 });
    }
    // 다른 사이트에서 몰래 붙는 것을 막는다 (같은 주소에서 연 페이지만)
    const origin = request.headers.get("Origin");
    if (origin) {
      try {
        if (new URL(origin).host !== url.host) return new Response("forbidden", { status: 403 });
      } catch {
        return new Response("forbidden", { status: 403 });
      }
    }

    const n = Math.min(MAX_ROOMS, Math.max(1, Math.floor(Number(url.searchParams.get("room")) || 1)));
    const forward = new URL(request.url);
    forward.searchParams.set("room", String(n));
    // 같은 곳(주소 요약)에서 한 열람실에 너무 많이 붙지 못하게 열람실에 알려 줌. 보낸 사람이 꾸밀 수 없도록 여기서 덮어씀
    const fwd = new Request(forward, request);
    fwd.headers.set("x-hyu-who", await whoHash(request));
    return env.ROOMS.getByName(`room-${n}`).fetch(fwd);
  },
  /** 매주 월요일 오전 9시(한국 시각, wrangler.jsonc triggers): 지난 7일 분석 + 백업 → 통계 페이지 '주간 보고' (메일 설정이 있으면 메일로도) */
  async scheduled(_controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      (async () => {
        const { report, fresh } = await env.LOBBY.getByName("lobby").weekly();
        if (fresh) {
          await sendMail(env as Env & MailEnv, `[휴앤서관 주간 보고] ${report.start} ~ ${report.end}`, `${weekReportText(report)}\n\n— 자세히: 통계 페이지 /feedback/stats`);
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
