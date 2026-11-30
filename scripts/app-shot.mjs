// 실제 앱을 브라우저로 열어 입장 → 걷기 → 앉기 → 상태 고르기 → 타이머 → 서가 → 음악
// → 필사 → 사진 → 후원함 → 열람실 목록 → (데스크톱) 함께 읽는 시간 을 눌러 보고 화면을 저장한다.
// 사용: npm run shot:app                 → 내 컴퓨터의 개발 서버를 점검, shots/app-*.png
//      npm run shot:live                → 배포된 실제 사이트를 점검, shots/live-*.png
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const { chromium, devices } = pw;

const SITE = process.env.SITE_URL; // 주어지면 개발 서버 대신 그 주소를 점검
const PREFIX = SITE ? "live" : "app";
const server = SITE ? null : await createServer({ server: { port: 5198, strictPort: true }, logLevel: "error" });
await server?.listen();
const URL_TO_TEST = SITE ?? "http://localhost:5198/";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const problems = [];

async function run(name, contextOptions, query = "") {
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`[${name}] ${e}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`[${name}] ${m.text()}`));
  await page.goto(URL_TO_TEST + query);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-1-entry.png` });

  await page.click("#enter");
  await page.waitForFunction(() => window.__hyu && document.getElementById("entry").hidden);

  // 보이는 화면 안의 방 좌표를 눌러 주는 도우미
  const tapWorld = async (x, y) => {
    const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
    await page.mouse.click(p.x, p.y);
  };

  // (x, y) 가 화면에 들어올 때까지 그쪽 화면 가장자리를 눌러 걸어간다
  const walkToSee = async (x, y) => {
    for (let i = 0; i < 6; i++) {
      const vp = page.viewportSize();
      const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
      if (p.x > 40 && p.x < vp.width - 40 && p.y > 80 && p.y < vp.height - 140) return;
      const cx = Math.min(vp.width - 40, Math.max(40, p.x));
      const cy = Math.min(vp.height - 140, Math.max(80, p.y));
      const w = await page.evaluate(([cx, cy]) => window.__hyu.view.toWorld(cx, cy), [cx, cy]);
      await tapWorld(w.x, Math.max(84, w.y));
      await page.waitForTimeout(100);
      await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 8000 });
      await page.waitForTimeout(500); // 카메라
    }
  };

  // 1) 바닥 누르기 → 걸어감
  await tapWorld(110, 166); // 휴대폰 화면에서도 보이는 곳
  await page.waitForTimeout(150);
  const walking = await page.evaluate(() => window.__hyu.me.moving);
  await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 8000 });

  // 2) 북쪽 좌석(t1n2) 누르기 → 걸어가서 앉음
  await tapWorld(36 + 34, 104 - 10);
  await page.waitForFunction(() => window.__hyu.me.seat?.id === "t1n2", null, { timeout: 10000 });
  await page.waitForTimeout(400);

  // 3) 상태: 공부 (독의 상태 버튼 → 고르는 시트)
  await page.click("#status-chip");
  await page.click('#sheet [data-status="studying"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-2-seated.png` });

  // 4) 타이머 열고 시작
  await page.click("#timer-chip");
  await page.click("#t-toggle");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-3-timer.png` });
  await page.keyboard.press("Escape");

  // 5) 일어나서 신간 진열대 누르기
  await page.click("#stand-up");
  await tapWorld(36, 150);
  await page.waitForFunction(() => !document.getElementById("sheet").hidden, null, { timeout: 10000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-4-stand.png` });

  // 개발 서버에는 열람실 서버가 없으니, 연결을 포기하고 "혼자 보는 중"으로 바뀌어야 한다
  if (!SITE) {
    await page.waitForFunction(() => document.getElementById("people").textContent === "혼자 보는 중", null, { timeout: 12000 });
  }

  const state = await page.evaluate(() => ({
    scale: window.__hyu.view.scale,
    timerRunning: window.__hyu.timer.running,
    sheet: document.getElementById("sheet-title").textContent,
  }));

  // 6) 서가 누르기 → 「진달래꽃」 읽기 → 닫기
  await page.keyboard.press("Escape");
  await tapWorld(60, 40);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "서가", null, { timeout: 10000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-5-shelf.png` });
  await page.locator("#sheet .shelf-list button", { hasText: "진달래꽃" }).first().click();
  await page.waitForFunction(() => document.querySelectorAll("#reader-text p").length > 2, null, { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-6-reader.png` });
  const reading = await page.evaluate(() => ({
    title: document.getElementById("reader-title").textContent,
    lines: document.getElementById("reader-text").innerText.split("\n").filter(Boolean).length,
    source: document.getElementById("reader-source").textContent.includes("위키문헌"),
  }));
  await page.click("#reader-close");
  await page.waitForFunction(() => document.getElementById("reader").hidden);

  // 7) 음악 켜기 → 턴테이블 쪽으로 가서 화면 저장 → 끄기
  await page.click("#music-chip");
  await page.waitForFunction(() => window.__hyu.music.playing, null, { timeout: 5000 });
  await tapWorld(250, 172);
  await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-7-music.png` });
  const musicOk = await page.evaluate(() => document.getElementById("music-chip").getAttribute("aria-label"));
  await page.click("#music-chip");
  reading.music = musicOk;

  // 8) 필사: 오늘의 시 두 줄 따라 쓰기 → 짧은 시 한 편을 끝까지 → 필사 노트
  await page.click("#copy-btn");
  await page.waitForFunction(() => window.__hyu.copy.currentText(), null, { timeout: 8000 });
  for (let i = 0; i < 2; i++) {
    const line = await page.evaluate(() => window.__hyu.copy.currentText());
    await page.keyboard.type(line, { delay: 5 });
    await page.waitForFunction((l) => window.__hyu.copy.currentText() !== l, line, { timeout: 3000 });
  }
  const copyCount = await page.textContent("#copy-count");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-8-copy.png` });
  await page.selectOption("#copy-poem", "eommaya");
  await page.waitForFunction(() => window.__hyu.copy.currentText()?.includes("엄마야"), null, { timeout: 8000 });
  while (await page.evaluate(() => window.__hyu.copy.currentText())) {
    const line = await page.evaluate(() => window.__hyu.copy.currentText());
    await page.keyboard.type(line, { delay: 5 });
    await page.waitForFunction((l) => window.__hyu.copy.currentText() !== l, line, { timeout: 3000 });
  }
  await page.waitForFunction(() => !document.getElementById("copy-done").hidden);
  await page.click("#copy-note");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "필사 노트", null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById("ph-img")?.naturalWidth > 0, null, { timeout: 5000 });
  const note = await page.evaluate(() => `${document.getElementById("ph-img").naturalWidth}x${document.getElementById("ph-img").naturalHeight}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-8b-note.png` });
  await page.keyboard.press("Escape");
  const copied = `${copyCount} → 엄마야 누나야 노트 ${note}`;

  // 9) 사진 남기기
  await page.click("#photo-btn");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "사진 남기기", null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById("ph-img")?.naturalWidth > 0, null, { timeout: 5000 });
  const photo = await page.evaluate(() => {
    const img = document.getElementById("ph-img");
    return `${img.naturalWidth}x${img.naturalHeight}`;
  });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-9-photo.png` });
  await page.keyboard.press("Escape");

  // 10) 기증함 누르기 (휴대폰은 화면이 좁으니 보일 때까지 그쪽으로 걸어간다)
  await walkToSee(195, 178);
  await tapWorld(195, 178);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "휴앤서관 후원", null, { timeout: 10000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10-donate.png` });
  await page.keyboard.press("Escape");

  // 11) 열람실 목록
  await page.click("#room-name");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "열람실");
  await page.waitForFunction(() => !document.getElementById("rooms-today").textContent.includes("둘러보는 중"), null, { timeout: 8000 });
  const rooms = await page.textContent("#sheet-body");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-11-rooms.png` });
  await page.keyboard.press("Escape");

  // 12) 함께 읽는 시간 (?together=1 로 연 경우)
  let together = null;
  if (query.includes("together=1")) {
    await page.waitForFunction(() => !document.getElementById("together").hidden, null, { timeout: 3000 });
    together = await page.textContent("#together-text");
    await page.screenshot({ path: `shots/${PREFIX}-${name}-12-together.png` });
    await page.click("#together-read");
    await page.waitForFunction(() => document.querySelectorAll("#reader-text p").length > 1, null, { timeout: 10000 });
    together += ` → ${await page.textContent("#reader-title")}`;
    await page.click("#reader-close");
  }
  Object.assign(reading, { copied, photo, rooms: rooms.slice(0, 40), together });
  console.log(name, JSON.stringify({ walking, ...state, reading }));
  await ctx.close();
}

await run("desktop", { viewport: { width: 1280, height: 860 } }, "?together=1");
await run("phone", { ...devices["iPhone 13"] });

await browser.close();
await server?.close();
if (problems.length) {
  console.error("문제:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("모든 단계 통과");
