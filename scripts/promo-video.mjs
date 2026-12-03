// 스레드에 올릴 세로 영상(1080x1920, 30fps, lofi 음악)을 실제 앱 화면으로 만든다.
// 로컬 서버(wrangler dev)를 띄우고 몇 명을 앉혀 둔 뒤, 브라우저 시계를 멈춰 놓고 1/30초씩 넘기며 한 장씩 찍는다
// (컴퓨터가 느려도 영상은 매끄럽게). 책탑은 시계를 10분씩 건너뛰어 쌓이는 모습을 보여 준다.
// 사용: npm run build && node scripts/promo-video.mjs  → shots/hyoolib-threads.mp4

import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const { chromium } = pw;

const PORT = 8791;
const BASE = `http://localhost:${PORT}`;
const FPS = 30;
const OUT = "shots/hyoolib-threads.mp4";
mkdirSync("shots", { recursive: true });

// ── 로컬 서버 ──
const persist = mkdtempSync(join(tmpdir(), "hyoolib-video-"));
const server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), "--persist-to", persist, "--var", "PER_WHO:100"], {
  env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  stdio: "ignore",
  detached: true,
});
for (let i = 0; i < 90; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 1000));
}

// ── 먼저 와서 앉아 있는 사람들 (서버에 바로 붙는 작은 손님) ──
const bots = [];
function bot(name, look, seat, s) {
  return new Promise((ok) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws?room=1`, { headers: { Origin: BASE } });
    const b = { ws, name, send: (m) => ws.send(JSON.stringify(m)) };
    ws.onopen = () => b.send({ t: "hello", name, look });
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t !== "welcome") return;
      b.send({ t: "sit", seat });
      b.send({ t: "status", s, ...(s === "reading" || s === "writing" ? { book: "jindallae" } : {}) });
      bots.push(b);
      ok(b);
    };
  });
}
const neighbor = await bot("포근한 연필", [1, 1, 1], "t1n4", "studying");
const across = await bot("다정한 찻잔", [2, 1, 4], "t1s2", "tea"); // 내 자리(t1n3) 맞은편 옆 (내 책상을 가리지 않게)
await bot("졸린 부엉이", [2, 2, 2], "t2n1", "music");
await bot("작은 책벌레", [0, 3, 3], "t2n3", "reading");
await bot("수줍은 별빛", [0, 4, 4], "t2s2", "writing");
await bot("느긋한 고양이", [1, 4, 2], "la1", "reading");
await bot("따뜻한 찻잔", [0, 2, 1], "ls3", "tea");
await bot("나른한 구름", [2, 0, 5], "lb1", "music");

// ── 촬영 브라우저: 휴대폰 화면 360x640 @3배 = 1080x1920 ──
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 360, height: 640 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  timezoneId: "Asia/Seoul",
  locale: "ko-KR",
  bypassCSP: true, // 영상용 자막을 페이지 안에 넣으려고 (실제 사이트의 보안 정책은 그대로)
});
const page = await ctx.newPage();
page.on("pageerror", (e) => console.error("화면 오류:", e.message));
// 지난 날들의 도장 (도장판에 보이게)
await page.addInitScript(() => {
  const days = {};
  for (const d of [2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17]) days[`2026-12-${String(d).padStart(2, "0")}`] = 1500;
  localStorage.setItem("hyu.days.v1", JSON.stringify(days));
  localStorage.setItem("hyu.guide.v1", "1"); // 이용 안내는 이미 본 것으로
  localStorage.setItem("hyu.profile.v1", JSON.stringify({ look: { style: 0, hair: 2, cloth: 6 }, nickname: "몽글몽글한 책갈피" }));
});
await page.clock.install({ time: new Date("2026-12-18T22:00:00+09:00") });
await page.goto(`${BASE}/?season=christmas&weather=snow&hour=21`);
await page.evaluate(() => document.fonts.ready);
await page.clock.pauseAt(new Date("2026-12-18T22:00:10+09:00"));

// 자막·끝 화면 (영상에만)
await page.addStyleTag({
  content: `#promo-cap{position:fixed;left:16px;right:16px;bottom:104px;z-index:99;text-align:center;font:24px/1.45 Galmuri11;
  color:#ffd98c;background:rgba(14,18,36,.9);padding:10px 12px;box-shadow:0 0 0 2px #26335c;transition:none;word-break:keep-all;white-space:pre-line}
  #promo-cap[hidden]{display:none}
  #promo-end{position:fixed;inset:0;z-index:100;background:#141a30;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}
  #promo-end img{width:96px;height:96px;image-rendering:pixelated}
  #promo-end b{font:48px Galmuri11;color:#ffd98c;font-weight:normal}
  #promo-end p{margin:0;font:24px/1.5 Galmuri11;color:#f6ecd6}
  #promo-end small{font:24px/1.5 Galmuri11;color:#aab3cf;word-break:keep-all}`,
});
const caption = (text) =>
  page.evaluate((t) => {
    let el = document.getElementById("promo-cap");
    if (!el) {
      el = document.createElement("div");
      el.id = "promo-cap";
      document.body.append(el);
    }
    el.hidden = !t;
    el.textContent = t ?? "";
  }, text);

// ── 한 장씩 찍어서 ffmpeg 로 ──
const raw = join(persist, "video.mp4");
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(FPS), raw], { stdio: ["pipe", "inherit", "inherit"] });
let frameCount = 0;
async function frames(n) {
  for (let i = 0; i < n; i++) {
    await page.clock.runFor(1000 / FPS);
    const buf = await page.screenshot({ type: "jpeg", quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    frameCount++;
  }
}
const sec = (s) => frames(Math.round(s * FPS));
const center = (sel) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, sel);
const tapEl = async (sel) => {
  const p = await center(sel);
  await page.touchscreen.tap(p.x, p.y);
};
const tapWorld = async (x, y) => {
  const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
  await page.touchscreen.tap(p.x, p.y);
};
/** (x, y) 가 화면 안쪽에 보일 때까지 그쪽 화면 끝을 눌러 걸어간다 */
async function walkToSee(x, y) {
  for (let i = 0; i < 6; i++) {
    const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
    if (p.x > 30 && p.x < 330) return;
    const w = await page.evaluate(([cx, cy]) => window.__hyu.view.toWorld(cx, cy), [Math.min(320, Math.max(40, p.x)), p.y]);
    await tapWorld(w.x, y);
    await frames(3);
    await waitFor(() => !window.__hyu.me.moving, null, 6);
  }
}
const waitFor = async (fn, arg, maxSec = 6) => {
  for (let i = 0; i < maxSec * FPS; i++) {
    if (await page.evaluate(fn, arg)) return true;
    await frames(1);
  }
  return false;
};

// 1) 열람증 (입장 화면)
await sec(1.6);
await tapEl("#enter");
await sec(1.2);
await waitFor(() => window.__hyu?.net?.state === "online");

// 2) 열람실: 먼저 온 사람들 → 빈자리에 앉기
await caption("링크 하나로 들어오는\n조용한 도서관");
await sec(2);
await caption("빈자리에 앉아\n함께 읽고 공부해요");
await tapWorld(110, 94); // t1n3
await waitFor(() => window.__hyu.me.seat?.id === "t1n3", null, 8);
await sec(0.8);

// 3) 말 대신 손 인사, 차 한 잔
await caption("말 대신 손 인사,\n따뜻한 차 한 잔");
const myId = await page.evaluate(() => window.__hyu.net.myId);
neighbor.send({ t: "emote", k: "wave", to: myId });
await sec(1.4);
across.send({ t: "emote", k: "tea", to: myId });
await sec(1.8);

// 4) 책탑: 10분마다 한 권 (시간 건너뛰기)
await caption("오래 앉아 있을수록\n책상에 책이 쌓여요");
for (let i = 0; i < 6; i++) {
  await page.clock.fastForward(10 * 60 * 1000);
  await sec(0.42);
}
await sec(0.8);

// 5) 문 너머 라운지
await caption("문 너머엔\n벽난로가 타는 라운지");
await tapEl("#stand-up");
await sec(0.3);
// 휴대폰 화면은 좁아서, 문이 화면에 보일 때까지 오른쪽 끝을 눌러 걸어간 뒤 문을 누른다
await walkToSee(314, 128);
await tapWorld(314, 128);
await waitFor(() => document.getElementById("room-name").textContent.includes("라운지"), null, 8);
await sec(1);
await tapWorld(470, 140); // 소파 왼쪽
await waitFor(() => window.__hyu.me.seat?.id === "ls1", null, 8);
await sec(1.4);

// 6) 필사
await caption("오늘의 시를\n한 줄씩 옮겨 적어요");
await tapEl("#copy-btn");
await waitFor(() => window.__hyu.copy.currentText());
await sec(0.5);
for (const line of ["나 보기가 역겨워", "가실 때에는"]) {
  for (const ch of line) {
    await page.keyboard.type(ch);
    await sec(0.12);
  }
  await sec(0.5);
}
await sec(0.6);
await page.keyboard.press("Escape");
await sec(0.2);

// 7) 열람 도장
await caption("하루 10분 머물면\n도장 하나");
await tapEl("#record-btn");
await sec(2.6);
await page.keyboard.press("Escape");

// 8) 끝 화면
await caption(null);
await page.evaluate(() => {
  const end = document.createElement("div");
  end.id = "promo-end";
  end.innerHTML = `<img src="/icon-192.png" alt=""><b>휴앤서관</b><p>조용히 오래 머무는<br>온라인 도서관</p><small>링크 하나로, 로그인 없이<br>무료로 들어와요</small>`;
  document.body.append(end);
});
await sec(3);

ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
bots.forEach((b) => b.ws.close());
try {
  process.kill(-server.pid);
} catch {
  /* 이미 끝남 */
}

// ── 음악 입히기 (앱의 lofi 를 그대로) ──
const dur = frameCount / FPS;
execFileSync("node", ["scripts/lofi-preview.mjs", String(Math.ceil(dur) + 1)], { stdio: "ignore" });
if (!existsSync("shots/lofi-preview.wav")) throw new Error("lofi 미리듣기 파일이 없어요");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-i", "shots/lofi-preview.wav",
  "-filter:a", `afade=t=in:d=1,afade=t=out:st=${(dur - 2).toFixed(2)}:d=2,volume=1.4`,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT]);
console.log(`${OUT} (${frameCount}장, ${dur.toFixed(1)}초)`);
