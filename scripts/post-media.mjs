// 스레드 글에 붙일 이미지(4:5, 1080x1350)와 세로 영상(1080x1920, 30fps, 앱의 lofi)을 만든다.
// 글 내용·사실 확인은 docs/posts/NN.md, 여기에는 그림·영상만. 글마다 POSTS 에 하나씩 덧붙인다.
// 사용: npm run build && node scripts/post-media.mjs 1   → shots/posts/01/ (card-1~4.png, video.mp4)  (뒤에 --cards: 카드만)
// 실제 앱 장면은 로컬 서버(wrangler dev)에 손님 몇 명을 앉히고, 브라우저 시계를 멈춰 1/30초씩 찍는다 (promo-video.mjs 와 같은 방식).

import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const { chromium } = pw;

const N = Number(process.argv[2] ?? 1);
const ONLY_CARDS = process.argv.includes("--cards"); // 카드만 다시 (영상은 그대로)
const ID = String(N).padStart(2, "0");
const OUT = resolve(`shots/posts/${ID}`);
const BUILD = join(OUT, ".build");
mkdirSync(BUILD, { recursive: true });
const FONT = pathToFileURL(resolve("node_modules/galmuri/dist/Galmuri11.ttf")).href;
const file = (p) => pathToFileURL(resolve(p)).href;
const FPS = 30;

// ── 공통 모양 (앱과 같은 색) ──
const BASE_CSS = `
@font-face { font-family: G; src: url("${FONT}"); }
* { box-sizing: border-box; }
html, body { margin: 0; background: #141a30; color: #f6ecd6; font: 12px/1.6 G; -webkit-font-smoothing: none; }
.lamp { color: #ffd98c; } .moon { color: #aab3cf; } .paper { color: #f6ecd6; }
.tag { display: inline-block; padding: 2px 8px; background: #26335c; color: #ffd98c; }
.px { image-rendering: pixelated; }
.bubble { padding: 10px 12px; line-height: 1.6; word-break: keep-all; }
.me { background: #ffd98c; color: #3a2b2f; margin-left: 28px; }
.ai { background: #26335c; color: #f6ecd6; margin-right: 28px; }
.time { font-size: 12px; color: #aab3cf; margin: 4px 2px 0; }
.right { text-align: right; }
.center { text-align: center; }
/* 카드 본문은 아래 쪽 번호(44px) 위까지만. 그림(.fill)이 남은 높이를 채우고 넘치면 잘라 낸다 */
.card { position: absolute; left: 0; right: 0; top: 0; bottom: 44px; display: flex; flex-direction: column; overflow: hidden; }
.tight .bubble { padding: 8px 10px; line-height: 1.5; } .tight .me { margin-left: 12px; } .tight .ai { margin-right: 12px; } .tight .time { margin-top: 2px; }
.fill { flex: 1 1 0; min-height: 0; width: auto; object-fit: cover; display: block; }
.foot { position: absolute; left: 20px; right: 20px; bottom: 16px; display: flex; justify-content: space-between; color: #aab3cf; }
`;

// ── 글별 내용 ──
const POSTS = {
  1: {
    // 실제 대화 (2026-11-30 KST): 07:39 첫 요청, 07:41 Claude 의 설계 제안, 07:49 "클로드코드로만"
    cards: [
      // 1) 표지
      `<div class="card" style="padding:28px 24px 0;gap:14px">
        <span class="tag" style="align-self:flex-start">개발 일지 #1</span>
        <div class="lamp" style="font-size:36px;line-height:1.4;margin-top:8px">AI 세 개를<br>엮으려다<br>10분 만에 하나로</div>
        <div class="moon">작곡가 출신 바이브코더의 휴앤서관 만들기</div>
        <img class="px fill" src="${file("shots/posts/01/.build/now-phone.png")}" style="margin:0 -24px;object-position:50% 62%">
      </div>`,
      // 2) 실제로 보낸 메시지 (그대로 옮김, 줄인 곳은 …)
      `<div class="card tight" style="padding:16px 20px 0;gap:2px">
        <div class="moon center">11월 30일 (월) · 실제로 보낸 메시지</div>
        <div class="bubble me" style="margin-top:8px">클로드코드가 메인, chatgpt, gemini(구글 안티그래비티)를 서브로 활용할 방법 찾아. 이 3가지를 연결해보자. … 클로드코드가 chatgpt를 시켜서 필요한 이미지를 생성하는거지. (ex:mcp)</div>
        <div class="time right">나 · 오전 7:39 (첫 요청 중에서)</div>
        <div class="bubble ai">ChatGPT(Codex)는 이미지, Gemini 는 조사를 맡기는 설계… 다만 이미지 API 는 유료, 구독도 한도가 있고, PC 에서 따로 로그인해야 해요.</div>
        <div class="time">Claude Code · 오전 7:41 (요약)</div>
        <div class="center lamp" style="margin:2px 0">10분 뒤</div>
        <div class="bubble me">Claude Code + ChatGPT + Gemini 연결 구조는 안할게. 클로드코드로만 할게. 나머지는 무료 모델로 참고만 할게. 개발 방식이 복잡하지 않고 단순해야 함.</div>
        <div class="time right">나 · 오전 7:49</div>
      </div>`,
      // 3) 그날 2시간 뒤 첫 그림 → 사흘 뒤 공개
      `<div class="card" style="padding:20px 20px 0;gap:8px">
        <div><span class="tag">2시간 뒤</span> <span class="paper">첫 그림 (이름도 '쉿서관'이었어요)</span></div>
        <img class="px fill" src="${file("shots/posts/01/.build/v01-room.png")}" style="object-position:50% 40%">
        <div style="margin-top:6px"><span class="tag">사흘 뒤</span> <span class="paper">12월 3일 공개, 지금의 휴앤서관</span></div>
        <img class="px fill" src="${file("shots/posts/01/.build/now-desk.png")}" style="object-position:50% 55%">
        <div class="moon">화면 그림도 음악도 파일 없이, 코드로</div>
      </div>`,
      // 4) 그날 정한 원칙
      `<div class="card" style="padding:28px 24px 0;gap:12px">
        <div class="moon">그날 적어 둔 원칙 (지금도 모든 결정의 기준)</div>
        ${[
          ["단순함", "개발 도구는 Claude Code 하나"],
          ["무료", "만들기·운영·이용 모두"],
          ["조용함", "채팅 없이 손 인사·차 한 잔만"],
          ["가벼움", "위치 대신 '앉았다' 같은 일만 주고받기"],
          ["저작권", "살아 있는 책 본문은 싣지 않기"],
        ]
          .map(([h, d], i) => `<div style="display:grid;grid-template-columns:36px 1fr;gap:8px;align-items:start">
            <span class="lamp" style="font-size:24px;line-height:1">${i + 1}</span>
            <div><div class="paper" style="font-size:16px">${h}</div><div class="moon">${d}</div></div></div>`)
          .join("")}
        <div class="lamp" style="margin-top:8px">코드를 몰라도, 도구는 하나로.</div>
      </div>`,
    ],
    video: async (v) => {
      await v.title("개발 일지 #1", "AI 세 개를\n엮으려다\n10분 만에 하나로", 2.2);
      await v.chat(
        [
          { who: "me", t: "클로드코드가 메인, chatgpt, gemini(구글 안티그래비티)를 서브로 활용할 방법 찾아. 이 3가지를 연결해보자.", time: "나 · 11월 30일 오전 7:39" },
          { who: "ai", t: "ChatGPT(Codex)는 이미지, Gemini 는 조사… 다만 이미지 API 는 유료, 구독도 한도가 있어요.", time: "Claude Code · 오전 7:41 (요약)" },
          { gap: "10분 뒤" },
          { who: "me", t: "Claude Code + ChatGPT + Gemini 연결 구조는 안할게. 클로드코드로만 할게. … 개발 방식이 복잡하지 않고 단순해야 함.", time: "나 · 오전 7:49" },
        ],
        1.8,
      );
      await v.image("2시간 뒤, 첫 그림", "이름도 '쉿서관'이었어요", file("shots/posts/01/.build/v01-room.png"), 2.8);
      await v.app("사흘 뒤, 공개\n지금도 도구는 Claude Code 하나", 6);
      await v.end("도구는 하나로, 단순하게.", "링크는 첫 댓글에", 2.6);
    },
  },
};

const post = POSTS[N];
if (!post) throw new Error(`POSTS 에 ${N} 번 글이 없어요`);

// ── 로컬 서버 + 먼저 와 앉아 있는 손님 ──
const PORT = 8793;
const BASE = `http://localhost:${PORT}`;
const persist = mkdtempSync(join(tmpdir(), "hyoolib-post-"));
const server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), "--persist-to", persist, "--var", "PER_WHO:100"], {
  env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  stdio: "ignore",
  detached: true,
});
const stopServer = () => {
  try {
    process.kill(-server.pid);
  } catch {
    /* 이미 끝남 */
  }
};
process.on("exit", stopServer);
for (let i = 0; i < 90; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    /* 아직 */
  }
  await new Promise((r) => setTimeout(r, 1000));
}
const bots = [];
function bot(name, look, seat, s) {
  return new Promise((ok) => {
    const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws?room=1`, { headers: { Origin: BASE } });
    const b = { ws, send: (m) => ws.send(JSON.stringify(m)) };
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
await bot("포근한 연필", [1, 1, 1], "t1n4", "studying");
await bot("다정한 찻잔", [2, 1, 4], "t1s2", "tea");
await bot("졸린 부엉이", [2, 2, 2], "t2n1", "music");
await bot("작은 책벌레", [0, 3, 3], "t2n3", "reading");
await bot("수줍은 별빛", [0, 4, 4], "t2s2", "writing");

const browser = await chromium.launch();
const APP_Q = "?season=christmas&weather=snow&hour=21";
const PROFILE = () => {
  localStorage.setItem("hyu.guide.v1", "1");
  localStorage.setItem("hyu.profile.v1", JSON.stringify({ look: { style: 0, hair: 2, cloth: 6 }, nickname: "몽글몽글한 책갈피" }));
};

// ── 카드에 쓸 실제 화면 ──
{
  // 지금 (컴퓨터): 방 전체
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: 2, timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  await page.addInitScript(PROFILE);
  await page.goto(BASE + "/" + APP_Q);
  await page.evaluate(() => document.fonts.ready);
  await page.click("#enter");
  await page.waitForFunction(() => window.__hyu?.net?.state === "online");
  await page.waitForTimeout(4500); // 첫 알림이 사라지게
  await page.locator("#stage").screenshot({ path: join(BUILD, "now-desk.png") });
  await ctx.close();
  // 지금 (휴대폰): 표지 아래 띠
  const ctx2 = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul" });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(PROFILE);
  await p2.goto(BASE + "/" + APP_Q);
  await p2.evaluate(() => document.fonts.ready);
  await p2.click("#enter");
  await p2.waitForFunction(() => window.__hyu?.net?.state === "online");
  await p2.waitForTimeout(4500);
  await p2.locator("#stage").screenshot({ path: join(BUILD, "now-phone.png") });
  await ctx2.close();
}
// 11/30 첫 시안 (쉿서관 v0.1) 그림: 첫 커밋을 그대로 띄워 찍은 것 (shots/posts/01/v01-board.png 가 있으면 방 부분만 잘라 씀)
if (N === 1) {
  const board = join(OUT, "v01-board.png");
  if (!existsSync(board)) throw new Error("shots/posts/01/v01-board.png (첫 커밋 15a59c9 의 시안 보드 화면) 가 필요해요");
  execFileSync("python3", ["-c", `from PIL import Image; Image.open(${JSON.stringify(board)}).crop((48, 276, 2148, 1536)).save(${JSON.stringify(join(BUILD, "v01-room.png"))})`]);
}

// ── 1) 카드 이미지 ──
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 450 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  for (const [i, html] of post.cards.entries()) {
    const f = join(BUILD, `card-${i + 1}.html`);
    writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>${BASE_CSS} body{width:360px;height:450px;position:relative;overflow:hidden}</style>${html}
      <div class="foot"><span>휴앤서관</span><span>${i + 1} / ${post.cards.length}</span></div>`);
    await page.goto(pathToFileURL(f).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    // 글이 길어 쪽 번호 자리까지 넘치면 멈춘다 (그림은 줄어들지만 글은 잘리면 안 됨)
    const over = await page.evaluate(() => {
      const c = document.querySelector(".card");
      return c ? c.scrollHeight - c.clientHeight : 0;
    });
    if (over > 0) throw new Error(`카드 ${i + 1}: 글이 ${over}px 넘침`);
    await page.screenshot({ path: join(OUT, `card-${i + 1}.png`) });
  }
  await ctx.close();
  copyFileSync(join(OUT, "card-1.png"), join(OUT, "cover.png"));
  console.log(`카드 ${post.cards.length}장`);
}
if (ONLY_CARDS) {
  await browser.close();
  bots.forEach((b) => b.ws.close());
  stopServer();
  process.exit(0);
}

// ── 2) 세로 영상 ──
const raw = join(persist, "video.mp4");
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), raw], { stdio: ["pipe", "inherit", "inherit"] });
let frameCount = 0;
async function push(page) {
  const buf = await page.screenshot({ type: "jpeg", quality: 95 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  frameCount++;
}

const vctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
const card = await vctx.newPage();
const sceneFile = join(BUILD, "scene.html");
writeFileSync(sceneFile, `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}
  body{width:360px;height:640px;position:relative;overflow:hidden}
  #s{position:absolute;inset:0;padding:40px 22px;display:flex;flex-direction:column;justify-content:center;gap:8px}
  .big{font-size:36px;line-height:1.4;white-space:pre-line}
  .bubble{font-size:16px}
  .cap{font-size:24px;line-height:1.45;white-space:pre-line}
</style><div id="s"></div>`);
await card.goto(pathToFileURL(sceneFile).href);
await card.evaluate(() => document.fonts.ready);
const setScene = (html) => card.evaluate((h) => (document.getElementById("s").innerHTML = h), html);
const hold = async (page, s) => {
  for (let i = 0; i < Math.round(s * FPS); i++) await push(page);
};
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

const v = {
  async title(tag, text, s) {
    await setScene(`<span class="tag" style="align-self:flex-start">${esc(tag)}</span><div class="lamp big">${esc(text)}</div>
      <div class="moon">작곡가 출신 바이브코더의 휴앤서관 만들기</div>`);
    await hold(card, s);
  },
  /** 말풍선이 한 글자씩 (한 줄에 약 3초) */
  async chat(items, after) {
    const shown = [];
    const render = (typing) =>
      setScene(
        shown
          .map((m, k) => {
            if (m.gap) return `<div class="center lamp" style="margin:8px 0">${esc(m.gap)}</div>`;
            const t = k === shown.length - 1 && typing != null ? m.t.slice(0, typing) : m.t;
            return `<div class="bubble ${m.who}">${esc(t)}</div><div class="time ${m.who === "me" ? "right" : ""}">${esc(m.time)}</div>`;
          })
          .join(""),
      );
    for (const m of items) {
      shown.push(m);
      if (m.gap) {
        await render(null);
        await hold(card, 0.9);
        continue;
      }
      const per = m.who === "me" ? 2 : 3; // 한 프레임에 몇 글자
      for (let n = 0; n <= m.t.length; n += per) {
        await render(n);
        await push(card);
      }
      await render(null);
      await hold(card, 0.7);
    }
    await hold(card, after);
  },
  async image(tag, text, src, s) {
    const n = Math.round(s * FPS);
    for (let i = 0; i < n; i++) {
      const z = 1 + (i / n) * 0.06; // 천천히 다가가기
      await setScene(`<div><span class="tag">${esc(tag)}</span></div><div class="paper" style="font-size:16px">${esc(text)}</div>
        <div style="overflow:hidden;margin-top:8px"><img class="px" src="${src}" style="width:100%;display:block;transform:scale(${z.toFixed(4)})"></div>`);
      await push(card);
    }
  },
  /** 실제 앱 (휴대폰 화면): 들어가서 빈 자리에 앉는다 */
  async app(caption, s) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: "Asia/Seoul", locale: "ko-KR", bypassCSP: true });
    const page = await ctx.newPage();
    await page.addInitScript(PROFILE);
    await page.clock.install({ time: new Date("2026-12-04T21:00:00+09:00") });
    await page.goto(BASE + "/" + APP_Q);
    await page.evaluate(() => document.fonts.ready);
    await page.clock.pauseAt(new Date("2026-12-04T21:00:05+09:00"));
    const frames = async (k) => {
      for (let i = 0; i < k; i++) {
        await page.clock.runFor(1000 / FPS);
        await push(page);
      }
    };
    const tap = async (x, y) => {
      const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
      await page.touchscreen.tap(p.x, p.y);
    };
    await page.touchscreen.tap(180, 400).catch(() => {});
    const enter = await page.evaluate(() => {
      const r = document.getElementById("enter").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await frames(15);
    await page.touchscreen.tap(enter.x, enter.y);
    for (let i = 0; i < 6 * FPS; i++) {
      if (await page.evaluate(() => window.__hyu?.net?.state === "online")) break;
      await frames(1);
    }
    await page.addStyleTag({
      content: `#post-cap{position:fixed;left:16px;right:16px;top:96px;z-index:99;text-align:center;font:24px/1.45 G, Galmuri11;color:#ffd98c;
        background:rgba(14,18,36,.9);padding:10px 12px;box-shadow:0 0 0 2px #26335c;white-space:pre-line;word-break:keep-all}`,
    });
    await page.evaluate((t) => {
      const el = document.createElement("div");
      el.id = "post-cap";
      el.textContent = t;
      document.body.append(el);
    }, caption);
    await frames(Math.round(FPS * 1.2));
    await tap(110, 94); // 빈 자리 (t1n3)
    const n = Math.round(s * FPS) - Math.round(FPS * 1.2);
    await frames(n);
    await ctx.close();
  },
  async end(line, small, s) {
    await setScene(`<div class="center" style="display:flex;flex-direction:column;align-items:center;gap:14px">
      <img class="px" src="${file("public/icon-192.png")}" style="width:96px;height:96px">
      <div class="lamp" style="font-size:36px">휴앤서관</div>
      <div class="paper cap">${esc(line)}</div>
      <div class="moon cap">${esc(small)}</div></div>`);
    await hold(card, s);
  },
};

await post.video(v);
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
bots.forEach((b) => b.ws.close());
stopServer();

// ── 음악 (앱의 lofi) ──
const dur = frameCount / FPS;
execFileSync("node", ["scripts/lofi-preview.mjs", String(Math.ceil(dur) + 1), "2"], { stdio: "ignore" });
const wav = existsSync("shots/lofi-preview-2.wav") ? "shots/lofi-preview-2.wav" : "shots/lofi-preview.wav";
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-i", wav,
  "-filter:a", `afade=t=in:d=1,afade=t=out:st=${(dur - 2).toFixed(2)}:d=2,volume=1.4`,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", join(OUT, "video.mp4")]);
console.log(`shots/posts/${ID}/video.mp4 (${frameCount}장, ${dur.toFixed(1)}초)`);
process.exit(0);
