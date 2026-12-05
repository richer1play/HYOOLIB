// 실시간 점검: 브라우저 두 개(데스크톱 A, 휴대폰 B)가 같은 열람실에 들어와 서로 보이는지,
// 앉기·상태·차 건네기가 전달되는지, 정원이 차면 다음 열람실로 가는지 확인하고 화면을 저장한다.
// 사용: npm run shot:multi                → 로컬 서버(wrangler dev)를 직접 띄워서 점검
//      SITE_URL=https://... node scripts/multi-shot.mjs → 배포된 사이트 점검 (정원 시험은 건너뜀)
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const { chromium, devices } = pw;

const SITE = process.env.SITE_URL?.replace(/\/$/, "");
const PORT = 8788;
const BASE = SITE ?? `http://localhost:${PORT}`;
const PREFIX = SITE ? "live-multi" : "multi";
mkdirSync("shots", { recursive: true });

// 메일 보내기(Resend) 대신 받아 보는 가짜 서버: Worker 가 무엇을 보냈는지 확인
const mails = [];
const MAIL_PORT = 8799;
const mailServer = SITE
  ? null
  : createHttpServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", () => {
        mails.push({ auth: req.headers.authorization, body: JSON.parse(body || "{}") });
        res.writeHead(200, { "content-type": "application/json" }).end('{"id":"test"}');
      });
    }).listen(MAIL_PORT);

// 도서관 정보나루 인기대출도서 API 대신 받아 보는 가짜 서버 (실제 책이 아닌 시험용 목록)
const libQueries = [];
const LIB_PORT = 8797;
const libDoc = (name, year, extra = {}) => ({ doc: { bookname: name, authors: "시험 지은이", publisher: "시험 출판사", publication_year: year, bookImageURL: "https://example.com/cover.jpg", ...extra } });
const libServer = SITE
  ? null
  : createHttpServer((req, res) => {
      const u = new URL(req.url, "http://x");
      libQueries.push(Object.fromEntries(u.searchParams));
      const days = (new Date(u.searchParams.get("endDt")) - new Date(u.searchParams.get("startDt"))) / 86_400_000;
      const docs =
        days > 400
          ? Array.from({ length: 12 }, (_, i) => libDoc(`오래 빌린 시험 책 ${i + 1}`, "2019"))
          : [
              libDoc("요즘 시험 책 1", "2026"),
              libDoc("요즘 시험 책 1", "2026"), // 같은 책이 두 번 (판만 다름) → 한 번만
              libDoc("작년 시험 책", "2025"),
              libDoc("<b>태그</b> 시험 책", "2026"),
              ...Array.from({ length: 12 }, (_, i) => libDoc(`예전 시험 책 ${i + 1}`, "2018")),
            ];
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ response: { resultNum: docs.length, docs } }));
    }).listen(LIB_PORT);

let server = null;
if (!SITE) {
  // 지난 시험의 열람실 기록이 섞이지 않게 매번 빈 저장소로
  const persist = mkdtempSync(join(tmpdir(), "hyoolib-multi-"));
  server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), "--persist-to", persist, "--var", "FEEDBACK_KEY:test-key", "--var", "PER_WHO:100",
    "--var", "RESEND_API_KEY:test-resend", "--var", "FEEDBACK_TO:owner@example.test", "--var", `RESEND_URL:http://127.0.0.1:${MAIL_PORT}/emails`,
    "--var", "LIBRARY_KEY:test-lib-key", "--var", `LIBRARY_API:http://127.0.0.1:${LIB_PORT}`,
    // 의견함 빈도 제한을 시험에서 빨리 보려고: 다시 보내기 2초, 한 곳에서 하루 3건 (실제: 30초, 5건)
    "--var", "FEEDBACK_GAP_SEC:2", "--var", "FEEDBACK_PER_WHO:3"], {
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: "ignore",
    detached: true,
  });
  // 시험이 중간에 멈춰도 로컬 서버를 남기지 않는다 (남으면 다음 시험이 그 서버·기록에 붙어 엉뚱하게 실패)
  process.on("exit", () => {
    try {
      process.kill(-server.pid);
    } catch {
      /* 이미 꺼짐 */
    }
  });
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(BASE)).ok) break;
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

let failed = 0;
const ok = (cond, label) => {
  console.log(`${cond ? "통과" : "실패"}  ${label}`);
  if (!cond) failed++;
};
const problems = [];

const browser = await chromium.launch();
/** 자동 점검 브라우저(navigator.webdriver)는 통계에서 빠진다. 로컬 시험은 세는 쪽을 확인해야 하니 보통 브라우저처럼 */
const asPerson = (ctx) => (SITE ? Promise.resolve() : ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false })));
async function enter(name, options, query = "") {
  const ctx = await browser.newContext(options);
  await asPerson(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => !String(e).includes("시험 오류") && problems.push(`[${name}] ${e}`));
  // 의견 보내기 빈도 제한 시험의 429 는 일부러 낸 것이라 빼고 본다
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && problems.push(`[${name}] ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && !([409, 429].includes(r.status()) && r.url().endsWith("/api/feedback")) && problems.push(`[${name}] ${r.status()} ${r.url()}`));
  await page.goto(BASE + "/" + query);
  await page.evaluate(() => document.fonts.ready);
  // 입장 화면 없이 바로 열람실: 처음 들어오면 뜨는 이용 안내를 닫는다
  await page.waitForSelector('#sheet[data-kind="guide"]:not([hidden])', { timeout: 5000 });
  await page.click("#guide-prev"); // 첫 장의 "건너뛰기"
  await page.waitForFunction(() => window.__hyu?.net.state === "online", null, { timeout: 15000 });
  const tapWorld = async (x, y) => {
    const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
    await page.mouse.click(p.x, p.y);
  };
  return { ctx, page, tapWorld };
}
const people = (page) => page.evaluate(() => document.getElementById("people").textContent);

const A = await enter("A", { viewport: { width: 1280, height: 860 } });
const roomA = await A.page.evaluate(() => window.__hyu.net.room);
// B 는 스레드 연재 1편의 링크(?from=threads&p=1)로 들어온 휴대폰 (측정: 유입·글 번호·기기)
const B = await enter("B", { ...devices["iPhone 13"] }, "?from=threads&p=1");
const bSearch = await B.page.evaluate(() => location.search);
ok(!bSearch.includes("from=") && !bSearch.includes("p="), "유입 표시(?from=·p=)는 읽은 뒤 주소에서 지움 (공유할 때 따라가지 않게)");
const roomB = await B.page.evaluate(() => window.__hyu.net.room);
ok(roomA === roomB, `두 사람이 같은 열람실 (제${roomA}열람실)`);
await A.page.waitForFunction(() => window.__hyu.peers.size >= 1, null, { timeout: 5000 });
ok(/^\d+명$/.test(await people(A.page)), `A 화면 인원 표시: ${await people(A.page)}`);

// A 가 t1n2 에 앉고 '공부'
await A.tapWorld(36 + 34, 104 - 10);
const aId = await A.page.evaluate(() => window.__hyu.net.myId);
await B.page.waitForFunction((id) => window.__hyu.peers.get(id)?.seat?.id === "t1n2", aId, { timeout: 15000 });
ok(true, "B 화면에서 A 가 걸어가 t1n2 에 앉음");
await A.page.waitForFunction(() => window.__hyu.me.seat?.id === "t1n2", null, { timeout: 15000 });
await A.page.click("#status-chip");
await A.page.click('#sheet [data-status="studying"]');
await B.page.waitForFunction((id) => window.__hyu.peers.get(id)?.status === "studying", aId, { timeout: 5000 });
ok(true, "B 화면에서 A 의 말풍선이 '공부'로 바뀜");

// A 가 '읽기' → 서가에서 「진달래꽃」 → B 화면에 A 가 읽는 작품이 전달됨
await A.page.click("#status-chip");
await A.page.click('#sheet [data-status="reading"]');
await A.page.locator("#sheet .shelf-list button", { hasText: "진달래꽃" }).first().click();
await A.page.waitForFunction(() => document.querySelectorAll("#reader-text p").length > 2, null, { timeout: 10000 });
await B.page.waitForFunction((id) => window.__hyu.peers.get(id)?.book === "jindallae", aId, { timeout: 5000 });
ok(true, "A 가 서가에서 고른 작품이 B 에게 전달됨");
await A.page.click("#reader-close");

// B 가 앉아 있는 A 를 눌러 차 건네기 (휴대폰은 화면이 좁으니 A 쪽으로 먼저 걸어간다)
await B.tapWorld(100, 140);
await B.page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 15000 });
await B.page.waitForTimeout(800); // 카메라가 따라올 시간
const aHead = await B.page.evaluate((id) => window.__hyu.peers.get(id).headTop(), aId);
await B.tapWorld(aHead.x, aHead.y + 8);
await B.page.waitForSelector("#p-tea", { timeout: 5000 });
ok((await B.page.textContent("#sheet-title")) === (await A.page.evaluate(() => window.__hyu.me.name)), "A 를 누르면 A 의 이름이 뜬 시트");
ok((await B.page.textContent(".person-status")).includes("「진달래꽃」 읽는 중"), "시트에 'OOO 「진달래꽃」 읽는 중'");
await B.page.screenshot({ path: `shots/${PREFIX}-B-person.png` });
await B.page.click("#p-tea");
await A.page.waitForFunction(() => document.getElementById("toast").textContent.includes("차 한 잔을 건넸어요"), null, { timeout: 5000 });
ok(true, "A 에게 '차 한 잔을 건넸어요' 알림");
await A.page.waitForTimeout(300);
await A.page.screenshot({ path: `shots/${PREFIX}-A-tea.png` });

// B 가 A 의 자리(t1n2)를 누르면 걸어가지 않고 A 의 시트가 뜸
await B.page.keyboard.press("Escape");
await B.tapWorld(36 + 34, 104 - 4);
await B.page.waitForTimeout(300);
const bClaim = await B.page.evaluate(() => window.__hyu.me.seatClaim);
ok(bClaim !== "t1n2", "남이 앉은 자리를 눌러도 그리로 가지 않음");

// B 는 맞은편 t1s2 에 앉기
await B.page.keyboard.press("Escape");
await B.tapWorld(36 + 34, 104 + 16);
await B.page.waitForFunction(() => window.__hyu.me.seat?.id === "t1s2", null, { timeout: 15000 });
let bId = await B.page.evaluate(() => window.__hyu.net.myId);
await A.page.waitForFunction((id) => window.__hyu.peers.get(id)?.seat?.id === "t1s2", bId, { timeout: 15000 });
await A.page.waitForTimeout(500);
await A.page.screenshot({ path: `shots/${PREFIX}-A-together.png` });
await B.page.screenshot({ path: `shots/${PREFIX}-B-together.png` });
ok(true, "B 가 맞은편에 앉은 모습이 A 화면에 보임");

// 안내 데스크: 열람실 목록에 두 사람, 오늘 발걸음, 함께 옮겨 적은 줄
// /api/rooms 는 10초 동안 같은 답을 돌려주므로 매번 10초 넘게 기다렸다가 읽는다
const lobby = async () => {
  await A.page.waitForTimeout(10_500);
  return A.page.evaluate(() => fetch("/api/rooms").then((r) => r.json()));
};
const lob1 = await lobby();
ok(lob1.rooms.some((r) => r.n === roomA && r.count >= 2), `열람실 목록: 제${roomA}열람실 ${lob1.rooms.find((r) => r.n === roomA)?.count}명`);
// 실제 사이트 점검(자동 점검 브라우저)은 발걸음에 안 셈 → 로컬에서만 확인
if (!SITE) ok(lob1.today.visits >= 2, `오늘 발걸음 ${lob1.today.visits}`);
// A(앉아 있음)가 필사를 열면 B 화면에 '필사' 말풍선과 시 제목이 전달됨
await A.page.click("#copy-btn");
await A.page.waitForFunction(() => window.__hyu.copy.currentText(), null, { timeout: 8000 });
const poemId = await A.page.evaluate(() => document.getElementById("copy-poem").value);
await B.page.waitForFunction(([id, poem]) => window.__hyu.peers.get(id)?.status === "writing" && window.__hyu.peers.get(id)?.book === poem, [aId, poemId], { timeout: 5000 });
ok(true, `B 화면에서 A 가 '필사' 중 (${poemId})`);
for (let i = 0; i < 2; i++) {
  const line = await A.page.evaluate(() => window.__hyu.copy.currentText());
  await A.page.keyboard.type(line, { delay: 5 });
  await A.page.waitForFunction((l) => window.__hyu.copy.currentText() !== l, line, { timeout: 3000 });
}
await A.page.keyboard.press("Escape");
await B.page.waitForFunction((id) => window.__hyu.peers.get(id)?.status === "reading", aId, { timeout: 5000 });
ok(true, "필사를 닫으면 A 가 원래 상태(읽기)로 돌아감");
const lob2 = await lobby();
ok(lob2.today.lines - lob1.today.lines === 2, `함께 옮겨 적은 줄이 2줄 늘어남 (${lob1.today.lines} → ${lob2.today.lines})`);
await A.page.click("#room-name");
await A.page.waitForFunction(() => document.querySelectorAll("#room-list button").length >= 2, null, { timeout: 8000 });
const roomList = await A.page.textContent("#room-list");
ok(roomList.includes("지금 여기") && roomList.includes("비어 있어요"), `열람실 시트: ${roomList.replace(/\s+/g, " ").slice(0, 60)}`);
await A.page.screenshot({ path: `shots/${PREFIX}-A-rooms.png` });
await A.page.keyboard.press("Escape");

// 의견 보내기: 저장 → 30초 안에 또 보내면 "slow" → 운영자 페이지(비밀값)에서 보임
// 신간 매대: 정보나루에서 하루 한 번 받아 둔 목록 (제목·저자·출판사·연도만, 표지 주소는 버림)
if (!SITE) {
  let stand = null;
  for (let i = 0; i < 30 && !stand; i++) {
    stand = (await (await fetch(`${BASE}/api/stand`)).json()).stand;
    if (!stand) await new Promise((r) => setTimeout(r, 1000));
  }
  const list = (t) => stand?.lists.find((l) => l.tab === t)?.books ?? [];
  const q = libQueries[0] ?? {};
  ok(q.authKey === "test-lib-key" && q.addCode === "0" && q.format === "json" && libQueries.length === 2, `신간 매대: 정보나루를 두 번 부름 (교양 도서, json) ${JSON.stringify(q).slice(0, 80)}`);
  ok(list("best").length === 10 && list("best").filter((b) => b.title === "요즘 시험 책 1").length === 1, `베스트: 10권, 같은 책은 한 번만 (${list("best").length}권)`);
  ok(list("new").length > 0 && list("new").every((b) => Number(b.year) >= 2026 - 1) && !list("new").some((b) => b.year === "2018"), `신간: 요즘 나온 책만 (${list("new").map((b) => b.year).join(",")})`);
  ok(list("steady").length === 10, `스테디: 최근 3년 대출 순위 (${list("steady").length}권)`);
  ok(!JSON.stringify(stand).includes("cover.jpg") && Object.keys(list("best")[0] ?? {}).sort().join() === "author,publisher,title,year", "표지 주소 등은 버리고 제목·저자·출판사·연도만 남김");
}

const fbPost = (page, text) =>
  page.evaluate(
    (t) => fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "바라요", text: t }) }).then((r) => r.json()),
    text,
  );
// 실제 사이트에서는 의견을 보내지 않는다 (운영자 의견함에 시험 글이 쌓이지 않게)
if (!SITE) {
  const fb1 = await fbPost(A.page, "시험 의견: 라운지 좋아요 <b>굵게</b>");
  globalThis.fb1At = Date.now();
  const fb2 = await fbPost(A.page, "두 번째");
  ok(fb1.ok && fb2.reason === "slow", `의견 저장, 바로 또 보내면 잠깐 기다리게 함 (${fb1.reason}, ${fb2.reason})`);
  const fbDup = await fbPost(A.page, "  시험 의견: 라운지 좋아요   <B>굵게</b> ");
  ok(fbDup.reason === "dup", `같은 글(공백·대소문자만 다름)을 또 보내면 거절 (${fbDup.reason})`);
  // 의견함: 비밀값은 양식으로만 → 쿠키. 주소(?key=)로 온 비밀값은 받지 않고 지운 주소로 보냄 (기록에 남지 않게)
  const form = (key) =>
    fetch(`${BASE}/feedback`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ key }) });
  const bad = await form("wrong");
  const ask = await fetch(`${BASE}/feedback`);
  const urlKey = await fetch(`${BASE}/feedback?key=test-key`, { redirect: "manual" });
  ok(urlKey.status === 303 && urlKey.headers.get("location") === "/feedback" && !urlKey.headers.get("set-cookie"), "의견함: 주소에 넣은 비밀값은 받지 않고 주소에서 지움");
  const login = await form("test-key");
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  globalThis.fbCookie = cookie; // 아래에서 비밀값을 일부러 여러 번 틀려 잠기므로, 광고 문의 확인은 이 쿠키로
  const viaForm = await fetch(`${BASE}/feedback`, {
    method: "POST",
    redirect: "manual",
    headers: { Origin: BASE, "content-type": "application/x-www-form-urlencoded" },
    body: "key=test-key",
  });
  const page = await (await fetch(`${BASE}/feedback`, { headers: { Cookie: cookie } })).text();
  ok(
    bad.status === 403 && ask.status === 200 && (await ask.text()).includes('type="password"') &&
      login.status === 303 && login.headers.get("location") === "/feedback" && /HttpOnly/.test(login.headers.get("set-cookie") ?? "") &&
      viaForm.status === 303,
    "의견함: 틀린 비밀값은 거절, 맞으면 쿠키를 주고 주소에서 비밀값을 지움 (양식으로도 들어감)",
  );
  ok(page.includes("시험 의견") && page.includes("&#60;b&#62;"), "의견함 목록: 적은 글자는 그대로(태그 무력화) 보임");
  // 진짜 브라우저로 의견함 양식에 비밀값을 넣어 들어가기 (Origin: null 문제로 forbidden 이 났던 곳)
  const fbPage = await A.ctx.newPage();
  await fbPage.goto(`${BASE}/feedback`);
  await fbPage.fill('input[name="key"]', "test-key");
  await fbPage.click("button");
  await fbPage.waitForLoadState();
  const fbText = await fbPage.textContent("body");
  ok(fbPage.url() === `${BASE}/feedback` && fbText.includes("시험 의견") && !fbText.includes("forbidden"), "브라우저에서 의견함 양식에 비밀값을 넣으면 열림 (주소에 비밀값 없음)");
  await fbPage.close();
  const forged = await fetch(`${BASE}/feedback`, { headers: { Cookie: "hyu_fb=aaaa" } });
  ok(!(await forged.text()).includes("시험 의견"), "가짜 쿠키로는 의견함이 열리지 않음");
  // 보안 헤더
  const home = await fetch(`${BASE}/`);
  const csp = home.headers.get("content-security-policy") ?? "";
  ok(csp.includes("frame-ancestors 'none'") && home.headers.get("x-content-type-options") === "nosniff", "화면에 보안 헤더(CSP·nosniff) 붙음");
  for (let i = 0; i < 20 && !mails.length; i++) await new Promise((r) => setTimeout(r, 250));
  const m = mails[0];
  ok(
    mails.length === 1 && m.auth === "Bearer test-resend" && m.body.to?.[0] === "owner@example.test" &&
      m.body.subject.includes("바라요") && m.body.text.includes("시험 의견") && m.body.from.includes("onboarding@resend.dev"),
    `의견이 오면 운영자 메일로 바로 보냄 (제목: ${m?.body.subject})`,
  );
  // 비밀값을 여러 번 틀리면 잠시 막힘
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await form(`nope${i}`)).status;
  ok(last === 429, `비밀값을 여러 번 틀리면 잠시 막힘 (${last})`);
}

// B 가 문을 지나 라운지로 가면 A 화면에서도 라운지에 있음
await B.page.keyboard.press("Escape");
await B.page.click("#stand-up");
for (const [x, y] of [[200, 160], [300, 128], [380, 130]]) {
  await B.page.evaluate(([x, y]) => { window.__hyu.me.goTo({ x, y }); window.__hyu.net.send({ t: "move", x, y }); }, [x, y]);
  await B.page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 15000 });
}
await A.page.waitForFunction((id) => (window.__hyu.peers.get(id)?.x ?? 0) > 330 && !window.__hyu.peers.get(id).moving, bId, { timeout: 15000 });
ok((await B.page.textContent("#room-name")).includes("라운지"), "B 가 문을 지나 라운지로 감 (B 화면 위쪽에 '라운지')");
await B.page.screenshot({ path: `shots/${PREFIX}-B-lounge.png` });

// 휴대폰이 잠들었다 깨어난 것처럼: 화면은 "연결됨"인데 서버 답이 없으면(끊긴 연결) 10초 안에 새로 붙고, 앉은 자리도 되살림.
// 진짜 끊긴 연결처럼 예전 연결의 닫기 인사도 서버에 안 가게 막는다 → 서버엔 예전 연결(내 '유령')이 자리를 쥔 채 남아 있음.
{
  await B.page.evaluate(() => { window.__hyu.me.goTo({ x: 560, y: 130 }); window.__hyu.net.send({ t: "move", x: 560, y: 130 }); });
  await B.page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 15000 });
  await B.page.waitForTimeout(800); // 카메라가 따라올 시간 (휴대폰 화면엔 라운지 절반만 보임)
  await B.tapWorld(602, 100); // 라운지 바 의자
  await B.page.waitForFunction(() => window.__hyu.me.seat?.id === "lb1", null, { timeout: 15000 });
  await B.page.keyboard.press("Escape");
  await A.page.waitForFunction((id) => window.__hyu.peers.get(id)?.seat?.id === "lb1", bId, { timeout: 15000 });
  const before = bId;
  await B.page.evaluate(() => {
    const old = window.__hyu.net.ws;
    old.send = () => {}; // 이 연결로는 아무것도 안 나감 → ping 에 답(pong)이 안 옴
    old.close = () => {}; // 닫기 인사도 안 감 → 서버는 예전 연결이 살아 있는 줄 앎
    document.dispatchEvent(new Event("visibilitychange")); // 돌아옴
  });
  await B.page.waitForFunction((b) => window.__hyu.net.state === "online" && window.__hyu.net.myId && window.__hyu.net.myId !== b, before, { timeout: 25000 });
  bId = await B.page.evaluate(() => window.__hyu.net.myId);
  await A.page.waitForFunction(([o, n]) => !window.__hyu.peers.has(o) && window.__hyu.peers.get(n)?.seat?.id === "lb1", [before, bId], { timeout: 15000 });
  await B.page.waitForTimeout(500);
  const bSeat = await B.page.evaluate(() => [window.__hyu.me.seat?.id, document.getElementById("toast").textContent]);
  ok(bSeat[0] === "lb1" && !bSeat[1].includes("먼저 앉았어요"), `끊긴 연결: 답이 없으면 스스로 다시 붙고, 예전 연결(유령)은 바로 정리, 내 자리(${bSeat[0]})에 그대로`);

  // 메뉴 '내 열람증'에서 이름·머리를 바꾸고 닫으면: A 화면의 B 도 새 이름·모습, 앉은 자리 그대로, 예전 모습(유령)은 없음
  const oldName = await B.page.evaluate(() => window.__hyu.me.name);
  await B.page.click("#menu-chip");
  await B.page.click("#mn-card");
  await B.page.waitForFunction(() => document.getElementById("sheet-title").textContent === "내 열람증");
  for (let i = 0; i < 5 && (await B.page.textContent("#nickname")) === oldName; i++) await B.page.click("#reroll");
  await B.page.click('#sheet-body .picker[data-key="style"] .arrow[data-dir="1"]');
  const newName = await B.page.textContent("#nickname");
  const newLook = await B.page.evaluate(() => JSON.parse(localStorage.getItem("hyu.profile.v1")).look); // 닫기 전: 아직 예전 모습
  await B.page.keyboard.press("Escape");
  await B.page.waitForFunction((b) => window.__hyu.net.state === "online" && window.__hyu.net.myId !== b, bId, { timeout: 15000 });
  const renamedFrom = bId;
  bId = await B.page.evaluate(() => window.__hyu.net.myId);
  await A.page.waitForFunction(([o, n, name]) => !window.__hyu.peers.has(o) && window.__hyu.peers.get(n)?.name === name && window.__hyu.peers.get(n)?.seat?.id === "lb1" && window.__hyu.peers.size === 1, [renamedFrom, bId, newName], { timeout: 15000 });
  const lookChanged = await B.page.evaluate((old) => JSON.stringify(JSON.parse(localStorage.getItem("hyu.profile.v1")).look) !== JSON.stringify(old), newLook);
  ok(newName !== oldName && lookChanged, `내 열람증: 이름(${oldName} → ${newName})·머리를 바꾸면 A 화면에도 바로, 자리(lb1) 그대로, 유령 없음`);
  await B.page.click("#stand-up");
}

// 측정: B 가 후원 화면을 열어 봄 → 나갈 때 머문 시간과 함께 안내 데스크로
await B.page.click("#menu-chip");
await B.page.click("#mn-donate");
await B.page.waitForFunction(() => document.getElementById("sheet-title").textContent === "휴앤서관 후원");
await B.page.keyboard.press("Escape");
// 측정: 화면 오류 (오류 내용 없이 '있었다' 만, 페이지마다 한 번)
await B.page.evaluate(() => {
  Promise.reject(new Error("시험 오류"));
  Promise.reject(new Error("시험 오류"));
});
await B.page.waitForTimeout(300);

// B 가 나가면 A 에서 사라짐
await B.ctx.close();
await A.page.waitForFunction((id) => !window.__hyu.peers.has(id), bId, { timeout: 10000 });
ok(true, "B 가 나가면 A 화면에서 사라짐");

// 정원: A + 15명 = 16명이면, 다음 사람은 제(N+1)열람실로
if (!SITE) {
  const wsBase = BASE.replace(/^http/, "ws");
  const fillers = [];
  const others = await A.page.evaluate(() => window.__hyu.peers.size);
  let satOfA = null;
  const aIdNow = await A.page.evaluate(() => window.__hyu.net.myId);
  for (let i = 0; i < 15 - others; i++) {
    const ws = new WebSocket(`${wsBase}/ws?room=${roomA}`, { headers: { Origin: BASE } });
    await new Promise((r) => (ws.onopen = r));
    if (i === 0)
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === "welcome") satOfA = m.peers.find((p) => p.id === aIdNow)?.sat ?? null;
      };
    ws.send(JSON.stringify({ t: "hello", name: "작은 구름", look: [0, 0, 0] }));
    fillers.push(ws);
  }
  await new Promise((r) => setTimeout(r, 300));
  ok(typeof satOfA === "number" && satOfA > 5, `나중에 들어온 사람은 A 가 몇 초째 앉아 있는지 받음 (책탑용, ${satOfA}초)`);
  await A.page.waitForFunction(() => document.getElementById("people").textContent === "16명", null, { timeout: 10000 });
  ok(true, "A 화면: 지금 16명");
  const C = await enter("C", { viewport: { width: 1280, height: 860 } });
  const roomC = await C.page.evaluate(() => window.__hyu.net.room);
  ok(roomC === roomA + 1, `17번째 사람은 제${roomC}열람실로 안내됨`);
  ok((await C.page.textContent("#room-name")) === `${roomA + 1}관 열람실`, "화면 위쪽 관 이름도 바뀜");
  await C.page.screenshot({ path: `shots/${PREFIX}-C-room2.png` });
  fillers.forEach((ws) => ws.close());
  await C.ctx.close();
}

// A 가 열람실 목록에서 다른 열람실로 옮겨 감
await A.page.click("#room-name");
await A.page.waitForFunction(() => [...document.querySelectorAll("#room-list button")].some((b) => !b.disabled), null, { timeout: 8000 });
const target = await A.page.evaluate(() => {
  const b = [...document.querySelectorAll("#room-list button")].find((b) => !b.disabled);
  const n = Number(b.textContent.match(/(\d+)관/)[1]);
  b.click();
  return n;
});
await A.page.waitForFunction((n) => window.__hyu.net.room === n && window.__hyu.net.state === "online", target, { timeout: 10000 });
ok((await A.page.textContent("#room-name")) === `${target}관 열람실`, `A 가 관 목록에서 ${target}관으로 옮겨 감`);

// 광고 문의: 연락처가 있어야 받음 → 의견함에 연락처와 함께 보이고 운영자 메일로도 감 (빈도 제한 30초가 지난 뒤)
if (!SITE) {
  const post = (body) =>
    A.page.evaluate((b) => fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
  // 연락처 없는 광고 문의는 400 (일부러 내는 오류라 브라우저 밖에서 보냄)
  const noContact = (
    await fetch(`${BASE}/api/feedback`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "광고 문의", text: "[독서 소품] 시험 공방\n\n연락처 없이" }) })
  ).status;
  const wait = 2_100 - (Date.now() - globalThis.fb1At);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const okStatus = await post({ kind: "광고 문의", text: "[독서 소품] 시험 공방\n\n책갈피를 한 달 소개하고 싶어요.", contact: "ad@example.test" });
  const box = await (await fetch(`${BASE}/feedback`, { headers: { Cookie: globalThis.fbCookie } })).text();
  ok(noContact === 400 && okStatus === 200, `광고 문의: 연락처가 없으면 거절, 있으면 받음 (${noContact}, ${okStatus})`);
  ok(box.includes("광고 문의") && box.includes("ad@example.test") && box.includes("180일"), "의견함에 광고 문의가 연락처와 함께 보임 (180일 뒤 지움 안내, 비밀값 잠금 중에도 쿠키로 열림)");
  for (let i = 0; i < 20 && mails.length < 2; i++) await new Promise((r) => setTimeout(r, 250));
  ok(mails[1]?.body.subject.includes("광고 문의") && mails[1]?.body.text.includes("연락처: ad@example.test"), `광고 문의도 운영자 메일로 (제목: ${mails[1]?.body.subject})`);
  // 한 곳에서 하루 N건까지 (시험: 3건 = 의견 1 + 광고 문의 1 + 의견 1 → 4번째는 거절)
  await new Promise((r) => setTimeout(r, 2_100));
  const third = await fbPost(A.page, "세 번째 의견");
  await new Promise((r) => setTimeout(r, 2_100));
  const fourth = await fbPost(A.page, "네 번째 의견");
  ok(third.ok && fourth.reason === "mine", `한 곳에서 하루 한도를 넘기면 거절 (${third.reason}, ${fourth.reason})`);
}

// 운영자 통계: 쿠키 없으면 의견함(로그인)으로, 있으면 가설 판정·날짜별 숫자·후원 기록·CSV
if (!SITE) {
  const noCookie = await fetch(`${BASE}/feedback/stats`, { redirect: "manual" });
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const statsPost = (body) =>
    fetch(`${BASE}/feedback/stats`, { method: "POST", headers: { Cookie: globalThis.fbCookie, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  // 통계 시작일 (그 전은 시험 기간). 기본값은 운영 날짜라, 시험은 오늘로 맞추고 시작
  const fromToday = await (await statsPost({ what: "from", from: today })).text();
  const fromBad = await (await statsPost({ what: "from", from: "어제" })).text();
  ok(fromToday.includes(`통계 시작일을 ${today} 로 바꿨어요`) && fromBad.includes("시작일은 YYYY-MM-DD"), "통계 시작일 바꾸기 (모양이 틀리면 거절)");
  const saved = await statsPost({ date: today, n: "2", won: "8000" });
  const statsHtml = await saved.text();
  const statsCsp = saved.headers.get("content-security-policy") ?? "";
  const nonce = statsCsp.match(/script-src 'nonce-([0-9a-f]{32})'/)?.[1];
  const csv = await (await fetch(`${BASE}/feedback/stats.csv`, { headers: { Cookie: globalThis.fbCookie } })).text();
  const [head, row] = csv.replace(/^\ufeff/, "").split("\r\n");
  const cell = (name) => row.split(",")[head.split(",").indexOf(`"${name}"`)];
  const col = (name) => Number(cell(name));
  ok(noCookie.status === 303 && noCookie.headers.get("location") === "/feedback", "통계: 쿠키 없으면 의견함 로그인으로");
  ok(statsHtml.includes("핵심 가설") && statsHtml.includes("2건 · 8,000원 저장했어요"), "통계: 가설 판정이 보이고 후원 기록(2건·8,000원)이 저장됨");
  ok((statsHtml.match(/class="kpi"/g) ?? []).length === 5 && ["날마다 발걸음", "얼마나 머무나", "어디서 왔나", "들어온 시각", "누른 것"].every((t) => statsHtml.includes(`<h2>${t}</h2>`)),
    "통계 화면: 핵심 가설 카드 5장 + 발걸음·머문 단계·유입·시각·누른 것 그래프");
  ok(!!nonce && statsHtml.includes(`<script nonce="${nonce}">`) && (statsHtml.match(/<script/g) ?? []).length === 1 && !/script-src[^;]*unsafe/.test(statsCsp),
    "통계 화면 스크립트는 이 응답의 nonce 가 붙은 하나만 허락 ('이 기기 빼기')");
  ok(col("발걸음") >= 2 && col("스레드") >= 1 && col("휴대폰") >= 1 && col("컴퓨터") >= 1, `통계: 발걸음 ${col("발걸음")}, 스레드 ${col("스레드")}, 휴대폰 ${col("휴대폰")}·컴퓨터 ${col("컴퓨터")}`);
  ok(cell("글별") === '"1편 1"' && col("앉음") >= 1 && cell("구분") === '""', `통계: 글별 ${cell("글별")} (?p=1), 앉음 ${col("앉음")}, 시작일부터라 시험 표시 없음`);
  ok(col("화면 오류") === 1, `통계: 화면 오류는 페이지마다 한 번만 (${col("화면 오류")})`);
  // 운영자 기기: 통계 화면을 연 기기는 저절로 '운영자 기기' → 그 기기로 열람실에 들어가도 발걸음에 안 셈
  const todayOf = async () => (await (await fetch(`${BASE}/feedback/backup`, { headers: { Cookie: globalThis.fbCookie } })).json()).days.find((d) => d.date === today);
  const opCtx = await browser.newContext({ viewport: { width: 430, height: 900 } });
  await asPerson(opCtx);
  await opCtx.addCookies([{ name: "hyu_fb", value: globalThis.fbCookie.split("=")[1], url: BASE }]);
  const opPage = await opCtx.newPage();
  opPage.on("pageerror", (e) => problems.push(`[운영자] ${e}`));
  await opPage.goto(`${BASE}/feedback/stats`);
  await opPage.waitForFunction(() => document.getElementById("op")?.textContent.includes("운영자 기기"), null, { timeout: 5000 });
  await opPage.screenshot({ path: `shots/${PREFIX}-stats.png`, fullPage: true });
  const opFlag = await opPage.evaluate(() => localStorage.getItem("hyu.op.v1"));
  const before = await todayOf();
  await opPage.goto(`${BASE}/`);
  await opPage.waitForSelector('#sheet[data-kind="guide"]:not([hidden])', { timeout: 5000 });
  await opPage.click("#guide-prev");
  await opPage.waitForFunction(() => window.__hyu?.net.state === "online", null, { timeout: 15000 });
  await opPage.waitForTimeout(1000);
  const opIn = await todayOf();
  await opPage.click("#menu-chip");
  const opNote = await opPage.locator("#sheet .op-note").textContent().catch(() => "");
  for (let i = 0; i < 5; i++) await opPage.click("#sheet-title");
  await opPage.waitForURL(`${BASE}/feedback`, { timeout: 5000 });
  const opBack = await opPage.textContent("body");
  ok(opFlag === "1" && opIn.visits === before.visits && (opIn.hours ?? []).reduce((a, n) => a + n, 0) === opIn.visits,
    `운영자 기기: 통계 화면을 열면 저절로 표시 → 열람실에 들어가도 발걸음 그대로 (${before.visits} → ${opIn.visits}), 시간대 합 = 발걸음`);
  ok(opNote.includes("운영자 기기") && opBack.includes("의견함") && opBack.includes("운영자 기기"), "메뉴에 '운영자 기기' 표시, 메뉴 제목을 5번 누르면 의견함으로 (홈 화면 앱용 숨은 길)");
  await opCtx.close();
  // 계속 누적: 오래된 날(100일 전, 화면의 60일 밖)도 CSV·월별·처음부터 누적에 남는다
  // (시작일을 그날 전으로 당기면 누적에 들어감)
  const oldDay = new Date(Date.now() + 9 * 3600_000 - 100 * 86_400_000).toISOString().slice(0, 10);
  await statsPost({ what: "from", from: oldDay });
  const oldSaved = await (await statsPost({ date: oldDay, n: "1", won: "3000" })).text();
  const csvAll = (await (await fetch(`${BASE}/feedback/stats.csv`, { headers: { Cookie: globalThis.fbCookie } })).text()).replace(/^\ufeff/, "").split("\r\n");
  const statsShot = await A.ctx.newPage();
  await statsShot.setViewportSize({ width: 430, height: 900 });
  await statsShot.setContent(oldSaved);
  await statsShot.screenshot({ path: `shots/${PREFIX}-stats-all.png`, fullPage: true });
  const cIdx = (name) => csvAll[0].split(",").indexOf(`"${name}"`);
  const todayRow = csvAll[1].split(",");
  const oldRow = csvAll.find((r) => r.startsWith(`"${oldDay}"`))?.split(",");
  ok(oldSaved.includes(`시작일부터 누적 (${oldDay} ~`) && oldSaved.includes(`<td>${oldDay.slice(0, 7)}</td>`) && oldSaved.includes("후원 3건 · 11,000원") &&
    !!oldRow && Number(todayRow[cIdx("누적 후원 금액")]) === 11000 && Number(oldRow[cIdx("누적 후원 금액")]) === 3000 && Number(todayRow[cIdx("누적 발걸음")]) >= Number(todayRow[cIdx("발걸음")]),
    `통계 계속 누적: 100일 전(${oldDay})도 CSV·월별·처음부터 누적에 남음 (누적 후원 ${todayRow[cIdx("누적 후원 금액")]}원, 누적 발걸음 ${todayRow[cIdx("누적 발걸음")]})`);
  // 시작일을 다시 오늘로 → 100일 전은 '시험 기간': 누적·월별에서 빠지고 CSV 에는 '시험'으로 남음
  const testHtml = await (await statsPost({ what: "from", from: today })).text();
  const csvT = (await (await fetch(`${BASE}/feedback/stats.csv`, { headers: { Cookie: globalThis.fbCookie } })).text()).replace(/^\ufeff/, "").split("\r\n");
  const oldT = csvT.find((r) => r.startsWith(`"${oldDay}"`))?.split(",");
  const todayT = csvT[1].split(",");
  ok(!testHtml.includes(`<td>${oldDay.slice(0, 7)}</td>`) && testHtml.includes("후원 2건 · 8,000원") && oldT?.[cIdx("구분")] === '"시험"' &&
    Number(oldT?.[cIdx("누적 후원 금액")]) === 0 && Number(todayT[cIdx("누적 후원 금액")]) === 8000,
    "시작일 전 날은 시험 기간: 누적·월별에서 빠지고 CSV 에는 '시험'으로 남음 (지우지 않음)");
  // 백업 내려받기: 날짜별 통계만, 의견 글·연락처(개인정보)는 없음
  const backup = await fetch(`${BASE}/feedback/backup`, { headers: { Cookie: globalThis.fbCookie } });
  const backupText = await backup.text();
  const bj = JSON.parse(backupText);
  ok(bj.kind === "hyoolib-backup" && bj.days.some((d) => d.date === today && d.visits >= 2) && !backupText.includes("ad@example.test") && !backupText.includes("시험 의견"),
    `백업 내려받기: 날짜별 통계 ${bj.days.length}일치, 의견 글·연락처는 넣지 않음`);
  // 비상 시점 복구: 확인 문구 없으면 거절, 로컬(시점 기록 없음)에서는 안전하게 실패하고 안내 데스크는 그대로
  const restore = (body) =>
    fetch(`${BASE}/feedback/restore`, { method: "POST", headers: { Cookie: globalThis.fbCookie, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const noConfirm = await restore({ when: "2026-12-01T10:00", confirm: "" });
  const tooNew = await restore({ when: new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16), confirm: "되돌리기" });
  const localTry = await restore({ when: new Date(Date.now() + 9 * 3600_000 - 3600_000).toISOString().slice(0, 16), confirm: "되돌리기" });
  const localText = await localTry.text();
  const after = await fetch(`${BASE}/feedback/stats`, { headers: { Cookie: globalThis.fbCookie } });
  ok(noConfirm.status === 400 && tooNew.status === 400 && (localTry.status === 500 ? localText.includes("로컬 개발 서버") : localTry.status === 200) && after.status === 200,
    `비상 복구: 확인 문구·시각 검사, 로컬에서는 안전하게 실패 (${noConfirm.status}, ${tooNew.status}, ${localTry.status}) 뒤에도 통계 정상`);
  // 주간 자동 보고는 2026-12-03 에 없앰: 통계 페이지에 없고, 만들기 주소도 동작하지 않음 (분석은 운영자가 요청할 때)
  const statsNow = await (await fetch(`${BASE}/feedback/stats`, { headers: { Cookie: globalThis.fbCookie } })).text();
  const weeklyGone = await fetch(`${BASE}/feedback/weekly`, { method: "POST", redirect: "manual", headers: { Cookie: globalThis.fbCookie } });
  // 없는 운영자 주소는 의견함 첫 화면으로 돌려보낸다 (예전에는 보고를 만들고 통계로 갔음)
  const weeklyTo = weeklyGone.headers.get("location");
  ok(!statsNow.includes("주간 보고") && weeklyTo === "/feedback", `주간 자동 보고 없음 (통계·CSV·백업 내려받기만, /feedback/weekly → ${weeklyGone.status} ${weeklyTo})`);
  // 나가기: 쿠키를 지움
  const out = await fetch(`${BASE}/feedback/logout`, { redirect: "manual", headers: { Cookie: globalThis.fbCookie } });
  ok(out.status === 303 && /hyu_fb=;.*Max-Age=0/.test(out.headers.get("set-cookie") ?? ""), "의견함 나가기: 쿠키를 지움");
  ok(col("후원 화면") >= 1 && col("평균 분") > 0 && col("후원 건수") === 2 && col("광고 문의") >= 1 && col("동시 최고") >= 2,
    `통계: 나간 사람의 머문 시간·누른 것 (후원 화면 ${col("후원 화면")}, 평균 ${col("평균 분")}분, 동시 최고 ${col("동시 최고")}, 광고 문의 ${col("광고 문의")})`);
}

await A.ctx.close();
await browser.close();
mailServer?.close();
libServer?.close();
if (problems.length) {
  console.error("브라우저 오류:\n" + problems.join("\n"));
  failed++;
}
console.log(failed ? `\n${failed}개 실패` : "\n실시간 점검 모두 통과");
process.exit(failed ? 1 : 0);
