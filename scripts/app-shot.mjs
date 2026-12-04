// 실제 앱을 브라우저로 열어 바로 입장(이용 안내) → 걷기 → 앉기 → 상태 고르기 → 타이머 → 서가 → 음악
// → 필사 → 사진 → 후원함(QR 읽기) → 라운지(소파) → 바 → 소품 → 지도(신간 매대로 걸어가기) → 나의 기록 → 내 열람증(이름·머리 바꾸기) → 의견 보내기 → 열람실 목록 → (데스크톱) 함께 읽는 시간 을 눌러 보고 화면을 저장한다.
// 사용: npm run shot:app                 → 내 컴퓨터의 개발 서버를 점검, shots/app-*.png
//      npm run shot:live                → 배포된 실제 사이트를 점검, shots/live-*.png
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
const jsQR = require("jsqr");
const DONATE_URL = "https://qr.kakaopay.com/Ej7p1ZjML";
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const { chromium, devices } = pw;

const SITE = process.env.SITE_URL;
// 개발 서버용 시험 목록 (실제 책이 아님)
const SAMPLE_STAND = {
  stand: {
    at: Date.now(),
    lists: ["new", "best", "steady"].map((tab, t) => ({
      tab,
      note: `시험용 ${tab} 목록`,
      books: Array.from({ length: 10 }, (_, i) => ({ title: `시험 책 ${t + 1}-${i + 1}`, author: "시험 지은이", publisher: "시험 출판사", year: "2026" })),
    })),
  },
}; // 주어지면 개발 서버 대신 그 주소를 점검
const PREFIX = SITE ? "live" : "app";
const server = SITE ? null : await createServer({ server: { port: 5198, strictPort: true }, logLevel: "error" });
await server?.listen();
const URL_TO_TEST = SITE ?? "http://localhost:5198/";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const problems = [];

async function run(name, contextOptions, query = "") {
  const ctx = await browser.newContext({ ...contextOptions, acceptDownloads: true });
  // 도장판을 보려고 지난 며칠을 "10분 넘게 머문 날" 로 넣어 둔다 (이 시험 브라우저에만)
  await ctx.addInitScript(() => {
    if (localStorage.getItem("hyu.days.v1")) return;
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const days = {};
    for (const back of [0, 1, 2, 3, 5]) {
      const d = new Date();
      d.setDate(d.getDate() - back);
      days[key(d)] = 900;
    }
    localStorage.setItem("hyu.days.v1", JSON.stringify(days));
  });
  // 시험 브라우저에는 공유 창이 없으니, 휴대폰에서는 공유 창을 흉내 내서 무엇이 넘어가는지 기록한다
  if (contextOptions.isMobile)
    await ctx.addInitScript(() => {
      navigator.canShare = (d) => !!d?.files?.length;
      navigator.share = async (d) => {
        window.__shared = (d.files ?? []).map((f) => `${f.name}:${f.type}:${f.size}`);
      };
    });
  const page = await ctx.newPage();
  // 휴대폰은 아이폰 홈 화면 앱처럼 노치(위 47px)·홈 바(아래 34px)가 있는 화면으로 본다:
  // 입장·이용 안내·읽기·필사 화면이 그 밑으로 들어가 잘리면 안 된다
  const SAFE = contextOptions.isMobile ? { top: 47, bottom: 34 } : null;
  if (SAFE) await (await ctx.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: { ...SAFE, left: 0, right: 0 } });
  const inSafe = async (what, sel) => {
    if (!SAFE) return;
    const r = await page.evaluate((sel) => {
      const b = document.querySelector(sel)?.getBoundingClientRect();
      return b && { top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight };
    }, sel);
    if (!r || r.top < SAFE.top || r.bottom > r.h - SAFE.bottom) problems.push(`[${name}] ${what}이(가) 노치·홈 바 밑으로 들어감: ${JSON.stringify(r)}`);
  };
  page.on("pageerror", (e) => problems.push(`[${name}] ${e}`));
  // 개발 서버에는 /api/ 가 없으니(혼자 모드) 그 404 만 빼고, 나머지 못 불러온 파일은 문제로 본다
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && problems.push(`[${name}] ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && !(!SITE && new URL(r.url()).pathname.startsWith("/api/")) && problems.push(`[${name}] ${r.status()} ${r.url()}`));
  await page.goto(URL_TO_TEST + query);
  await page.evaluate(() => document.fonts.ready);
  // 입장 화면(열람증) 없이 바로 열람실 (2026-12-05): 열자마자 내 미니미가 있고, 처음 온 사람에게는 이용 안내가 뜬다
  await page.waitForFunction(() => window.__hyu, null, { timeout: 8000 });
  const noEntry = await page.evaluate(() => ({ entry: !!document.getElementById("entry"), hud: !document.getElementById("hud").hidden, me: window.__hyu.me.name }));
  if (noEntry.entry || !noEntry.hud || !noEntry.me) problems.push(`[${name}] 바로 입장: ${JSON.stringify(noEntry)}`);
  // 홈 화면 앱 윗부분이 희미해지지 않게: iOS 26.1+ 는 black-translucent 상태 막대 위에 흐림을 덮는다 (docs/PLAN.md 20단계)
  const barStyle = await page.evaluate(() => document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.getAttribute("content") ?? null);
  if (barStyle === "black-translucent") problems.push(`[${name}] 상태 막대가 black-translucent: 홈 화면 앱 위쪽이 희미해짐`);

  // 처음 들어오면 이용 안내가 뜬다 (왜 휴앤서관인지 + 쓰는 법). 첫 장에 "이용하면 개인정보 처리방침에 동의한 것으로" 안내
  await page.waitForSelector('#sheet[data-kind="guide"]:not([hidden])', { timeout: 3000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-1-entry.png` });
  const guide = await page.evaluate(() => {
    const t = document.getElementById("sheet-body").textContent;
    const need = ["왜 휴앤서관인가요", "함께라서 집중돼요", "채팅도 알림도 없어요", "무료", "도장", "이렇게 써요", "빈 의자", "라운지", "함께 읽는 시간", "이용 안내", "내 열람증", "동의한 것으로"].filter((w) => !t.includes(w));
    if (!document.querySelector(".guide-page.on #guide-privacy")) need.push("첫 장 개인정보 처리방침 버튼");
    const s = document.getElementById("sheet");
    return { need, title: document.getElementById("sheet-title").textContent, fits: s.getBoundingClientRect().top >= 0 };
  });
  if (guide.title !== "휴앤서관 이용 안내" || guide.need.length || !guide.fits) problems.push(`[${name}] 이용 안내: ${JSON.stringify(guide)}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-1b-guide.png` });
  await inSafe("이용 안내 창", "#sheet");
  await inSafe("위쪽 줄", "#hud");
  await inSafe("아래 독", "#dock");
  // 맨 위부터 보이고, 한 장씩 넘기며 본다: 어느 장도 스크롤이 생기지 않아야 한다
  for (let i = 0; i < 8; i++) {
    const pg = await page.evaluate(() => {
      const s = document.getElementById("sheet");
      return { at: [...document.querySelectorAll(".guide-page")].findIndex((x) => x.classList.contains("on")), top: s.scrollTop, over: s.scrollHeight - s.clientHeight, last: document.getElementById("guide-next").hidden };
    });
    if (pg.top !== 0 || pg.over > 1) problems.push(`[${name}] 이용 안내 ${pg.at + 1}장: 스크롤 ${JSON.stringify(pg)}`);
    if (pg.last) break;
    await page.click("#guide-next");
  }
  await page.screenshot({ path: `shots/${PREFIX}-${name}-1c-guide-last.png` });
  await page.click("#guide-go");
  await page.waitForFunction(() => document.getElementById("sheet").hidden);

  // 보이는 화면 안의 방 좌표를 눌러 주는 도우미
  const tapWorld = async (x, y) => {
    const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
    // 그 자리가 창(시트 등)에 가려 있으면 화면 대신 창의 버튼을 누르게 된다 → 바로 알린다
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id ?? "", [p.x, p.y]);
    if (top !== "stage") throw new Error(`누르려는 곳(${x}, ${y})이 #${top || "?"} 에 가려 있음`);
    await page.mouse.click(p.x, p.y);
  };

  // (x, y) 가 화면에 들어올 때까지 그쪽 화면 가장자리로 걸어간다 (앉아 있으면 먼저 일어나기 버튼)
  const walkToSee = async (x, y) => {
    for (let i = 0; i < 6; i++) {
      const vp = page.viewportSize();
      const p = await page.evaluate(([x, y]) => window.__hyu.view.toClient(x, y), [x, y]);
      if (p.x > 40 && p.x < vp.width - 40 && p.y > 80 && p.y < vp.height - 140) return;
      const cx = Math.min(vp.width - 40, Math.max(40, p.x));
      const cy = Math.min(vp.height - 140, Math.max(80, p.y));
      if (await page.evaluate(() => !!window.__hyu.me.seat)) await page.click("#stand-up");
      // 걷기만 하는 단계: 화면을 누르면 그 자리의 물건(바 카운터 등)이 열리거나 내 미니미에 맞아 손을 흔들 수 있어
      // (넓게 보는 화면에서 실제로 그랬다) 바닥 누르기와 같은 걷기를 바로 시킨다. 물건 누르기는 tapWorld 로 따로 시험.
      await page.evaluate(([cx, cy, x]) => {
        const me = window.__hyu.me;
        const w = window.__hyu.view.toWorld(cx, cy);
        // 누를 곳 바로 앞에 서면 내 미니미가 그곳을 가린다(겹치면 앞에 있는 것이 눌림) → 한 걸음 떨어져 선다
        // (캐릭터를 크게 보여 화면 가장자리가 누를 곳과 가까워졌다)
        const gx = Math.abs(w.x - x) < 24 ? x + (me.x < x ? -24 : 24) : w.x;
        me.goTo({ x: gx, y: Math.max(84, w.y) });
      }, [cx, cy, x]);
      await page.waitForTimeout(100);
      await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 8000 });
      await page.waitForTimeout(500); // 카메라
    }
  };

  // 0) 휴대폰: 두 번 눌러도 확대되지 않는지, 화면 꺼짐 방지
  let mobile = null;
  if (contextOptions.isMobile) {
    const box = await page.locator("#stage").boundingBox();
    for (let i = 0; i < 2; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + 30);
    await page.waitForTimeout(400);
    mobile = await page.evaluate(() => ({
      zoom: visualViewport.scale,
      viewport: document.querySelector('meta[name="viewport"]').content.includes("maximum-scale=1"),
      touch: getComputedStyle(document.documentElement).touchAction,
      awake: { supported: window.__hyu.awake.supported, on: window.__hyu.awake.on, active: window.__hyu.awake.active },
    }));
    if (mobile.zoom !== 1) problems.push(`[${name}] 두 번 누르기로 확대됨 (${mobile.zoom})`);
  }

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

  // 5) 일어나서 신간 매대 누르기 → 신간·베스트·스테디 (개발 서버엔 /api/stand 가 없으니 시험용 목록을 끼워 넣음)
  if (!SITE) await page.route("**/api/stand", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(SAMPLE_STAND) }));
  await page.click("#stand-up");
  await tapWorld(36, 150);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "신간 매대", null, { timeout: 10000 });
  await page.waitForFunction(() => !document.getElementById("sheet-body").textContent.includes("불러오는 중"), null, { timeout: 10000 });
  const standInfo = await page.evaluate(() => {
    const b = document.getElementById("sheet-body");
    const ad = b.querySelector(".ad:not(.ad-example)");
    const ex = b.querySelector(".ad-example");
    return {
      example: ex ? { tag: ex.querySelector(".ad-tag")?.textContent, link: !!ex.querySelector("a") } : null,
      tabs: [...b.querySelectorAll(".seg button")].map((x) => x.textContent).join("·"),
      tabsShown: !!b.querySelector(".seg:not([hidden])"),
      rows: b.querySelectorAll(".stand-list li").length,
      source: b.querySelector(".stand-source")?.textContent ?? "",
      fallback: b.textContent.includes("받아 오지 못했어요"),
      ad: ad ? { first: ad.firstElementChild.firstElementChild.textContent, rel: ad.querySelector("a")?.rel, href: ad.querySelector("a")?.href } : null,
      invite: !!b.querySelector(".ad-invite button"),
      images: b.querySelectorAll("img").length,
    };
  });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-4-stand.png` });
  // 목록이 있을 때만 신간·베스트·스테디 탭 (목록을 못 받았을 때 탭이 보이면 눌러도 그대로라 고장처럼 보임)
  if (standInfo.tabs !== "신간·베스트·스테디" || standInfo.tabsShown === standInfo.fallback) problems.push(`[${name}] 신간 매대 탭: ${standInfo.tabs} 보임=${standInfo.tabsShown}`);
  if (!standInfo.invite) problems.push(`[${name}] 신간 매대에 광고 문의가 없음`);
  if (!standInfo.fallback) {
    if (!standInfo.rows || !standInfo.source.includes("도서관 정보나루")) problems.push(`[${name}] 신간 매대 목록·출처: ${JSON.stringify(standInfo)}`);
    if (standInfo.images) problems.push(`[${name}] 신간 매대에 그림(표지)이 들어감`);
    for (const t of ["베스트", "스테디"]) {
      await page.click(`#sheet-body .seg button:has-text("${t}")`);
      const n = await page.locator("#sheet-body .stand-list li").count();
      if (!n) problems.push(`[${name}] ${t} 목록이 비었음`);
    }
    await page.screenshot({ path: `shots/${PREFIX}-${name}-4b-steady.png` });
  }
  if (query.includes("ads=sample") && (standInfo.ad?.first !== "광고" || !standInfo.ad.rel.includes("sponsored"))) {
    problems.push(`[${name}] 광고 표시·rel: ${JSON.stringify(standInfo.ad)}`);
  }
  // 광고가 없는 자리에만 '광고 예시' 한 칸 (링크 없음)
  const exampleOk = (hasAd, ex) => (hasAd ? !ex : ex?.tag === "광고 예시" && !ex.link);
  if (!exampleOk(!!standInfo.ad, standInfo.example)) problems.push(`[${name}] 신간 매대 광고 예시: ${JSON.stringify(standInfo)}`);

  // 개발 서버에는 열람실 서버가 없으니, 연결을 포기하고 "혼자"(혼자 보는 중)로 바뀌어야 한다
  if (!SITE) {
    await page.waitForFunction(() => document.getElementById("people").textContent === "혼자", null, { timeout: 12000 });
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
  await inSafe("읽기 화면 위쪽(닫기)", "#reader-close");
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
  await walkToSee(250, 172); // 휴대폰은 캐릭터를 크게 보여 방이 다 안 보일 수 있다
  await tapWorld(250, 172);
  await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-7-music.png` });
  const musicOk = await page.evaluate(() => document.getElementById("music-chip").getAttribute("aria-label"));
  // 음악 코너(턴테이블) → 지금 곡 이름 → '다른 곡' 으로 넘기면 다른 곡 이름 (방금 곡은 다시 안 나옴)
  await walkToSee(286, 150);
  await page.waitForFunction(() => !window.__hyu.me.moving, null, { timeout: 10000 });
  await tapWorld(286, 150);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "음악 코너", null, { timeout: 10000 }).catch(async (e) => {
    await page.screenshot({ path: `shots/${PREFIX}-${name}-7b-music-fail.png` });
    throw e;
  });
  const song1 = await page.textContent("#m-song");
  await page.click("#m-next");
  await page.waitForFunction((s) => document.getElementById("m-song").textContent !== s, song1, { timeout: 12000 });
  const song2 = await page.textContent("#m-song");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-7b-music-sheet.png` });
  if (!/^지금 흐르는 곡 · 「.+」$/.test(song1) || !/^지금 흐르는 곡 · 「.+」$/.test(song2)) problems.push(`[${name}] 음악 곡 이름: ${song1} → ${song2}`);
  await page.click("#m-toggle");
  await page.waitForFunction(() => !window.__hyu.music.playing, null, { timeout: 5000 });
  await page.click("#sheet-close");
  reading.music = `${musicOk} · ${song1.replace("지금 흐르는 곡 · ", "")} → 다른 곡 ${song2.replace("지금 흐르는 곡 · ", "")}`;

  // 8) 필사: 오늘의 시 두 줄 따라 쓰기 → 짧은 시 한 편을 끝까지 → 필사 노트
  await page.click("#copy-btn");
  await page.waitForFunction(() => window.__hyu.copy.currentText(), null, { timeout: 8000 });
  await inSafe("필사 화면 위쪽", ".copy-head");
  for (let i = 0; i < 2; i++) {
    const line = await page.evaluate(() => window.__hyu.copy.currentText());
    await page.keyboard.type(line, { delay: 5 });
    await page.waitForFunction((l) => window.__hyu.copy.currentText() !== l, line, { timeout: 3000 });
  }
  const copyCount = await page.textContent("#copy-count");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-8-copy.png` });
  // 남은 줄도 끝까지 (진달래꽃 12줄)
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
  const copied = `${copyCount} → 진달래꽃 끝까지, 노트 ${note}`;

  // 9) 사진 남기기
  await page.click("#photo-btn");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "사진 남기기", null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById("ph-img")?.naturalWidth > 0, null, { timeout: 5000 });
  const photo = await page.evaluate(() => {
    const img = document.getElementById("ph-img");
    return `${img.naturalWidth}x${img.naturalHeight}`;
  });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-9-photo.png` });
  // 저장: 아이폰은 공유 창(→ 이미지 저장 → 사진첩), 그 밖에는 파일 내려받기
  const saveLabel = await page.textContent("#ph-save");
  let saved;
  if (contextOptions.isMobile && /iPhone/.test(contextOptions.userAgent ?? "")) {
    await page.click("#ph-save");
    await page.waitForFunction(() => window.__shared, null, { timeout: 3000 });
    saved = await page.evaluate(() => window.__shared.join(","));
    if (!/\.png:image\/png:\d+/.test(saved)) problems.push(`[${name}] 사진첩 저장(공유 창)에 그림이 안 넘어감: ${saved}`);
  } else {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }), page.click("#ph-save")]);
    saved = dl.suggestedFilename();
    if (!saved.endsWith(".png")) problems.push(`[${name}] 내려받은 파일 이름이 이상함: ${saved}`);
  }
  const photoSave = `${saveLabel} → ${saved}`;
  await page.keyboard.press("Escape");

  // 10) 후원함 누르기 (휴대폰은 화면이 좁으니 보일 때까지 그쪽으로 걸어간다)
  //     컴퓨터: QR 을 읽어서 카카오페이 주소가 맞는지 / 휴대폰: 바로 여는 버튼의 주소
  await walkToSee(195, 178);
  await tapWorld(195, 178);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "휴앤서관 후원", null, { timeout: 10000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10-donate.png` });
  const donate = await page.evaluate(() => {
    const qr = document.getElementById("donate-qr");
    const a = document.getElementById("donate-link");
    let px = null;
    if (qr) {
      const c = document.createElement("canvas");
      c.width = qr.width + 40;
      c.height = qr.height + 40;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(qr, 20, 20);
      px = { w: c.width, h: c.height, d: [...ctx.getImageData(0, 0, c.width, c.height).data] };
    }
    return { href: a?.href, button: a?.className, target: a?.target, px };
  });
  const decoded = donate.px ? jsQR(Uint8ClampedArray.from(donate.px.d), donate.px.w, donate.px.h)?.data : null;
  if (donate.href !== DONATE_URL) problems.push(`[${name}] 후원 링크가 다름: ${donate.href}`);
  if (donate.px && decoded !== DONATE_URL) problems.push(`[${name}] QR 을 읽은 주소가 다름: ${decoded}`);
  const donateInfo = donate.px ? `컴퓨터 QR → ${decoded}` : `휴대폰 버튼(${donate.button}) → ${donate.href}`;
  await page.keyboard.press("Escape");

  // 10-2) 문을 지나 라운지로 → 소파에 앉기 → 벽난로
  await walkToSee(314, 128);
  await tapWorld(314, 128); // 열람실 오른쪽 문 → 걸어가 문을 지나면 화면이 라운지로 바뀜
  await page.waitForFunction(() => document.getElementById("room-name").textContent.includes("라운지"), null, { timeout: 10000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10a-fade.png` }); // 전환 중 (어두워짐)
  await page.waitForTimeout(600);
  await walkToSee(488, 140);
  await tapWorld(488, 140); // 가운데 소파 자리
  await page.waitForFunction(() => window.__hyu.me.seat?.id === "ls2", null, { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b-lounge.png` });
  const lounge = await page.textContent("#room-name");
  await page.click("#stand-up");

  // 10-2-1) 라운지 바 → 차 한 잔 (광고가 있으면 '이달의 차'). 사람들이 가장 많이 누르는 카운터 앞판(의자 사이)을 누른다
  await walkToSee(615, 70);
  await tapWorld(613, 100);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "라운지 바", null, { timeout: 10000 });
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b2-bar.png` });
  const barAd = await page.evaluate(() => document.querySelector("#sheet-body .ad:not(.ad-example) .ad-tag")?.textContent ?? null);
  const barEx = await page.evaluate(() => {
    const ex = document.querySelector("#sheet-body .ad-example");
    return ex ? { tag: ex.querySelector(".ad-tag")?.textContent, link: !!ex.querySelector("a") } : null;
  });
  if (!exampleOk(!!barAd, barEx)) problems.push(`[${name}] 라운지 바 광고 예시: ${JSON.stringify({ barAd, barEx })}`);
  await page.click("#bar-tea");
  await page.waitForFunction(() => /한 잔을 받았어요/.test(document.getElementById("toast").textContent), null, { timeout: 3000 });
  const bar = `${barAd ? "광고 칸 + " : barEx ? "광고 예시 + " : ""}${await page.textContent("#toast")}`;
  if (query.includes("ads=sample") && !bar.startsWith("광고 칸 + 광고 ·")) problems.push(`[${name}] 바 광고 표시: ${bar}`);
  // 바 의자를 누르면 앉고, 앉으면 바가 열린다 (차 마시는 중)
  await tapWorld(602, 100);
  await page.waitForFunction(() => window.__hyu.me.seat?.id === "lb1" && document.getElementById("sheet-title").textContent === "라운지 바" && !document.getElementById("sheet").hidden, null, { timeout: 10000 });
  const barSeatStatus = await page.evaluate(() => window.__hyu.me.status);
  if (barSeatStatus !== "tea") problems.push(`[${name}] 바 의자에 앉은 상태: ${barSeatStatus}`);
  await page.keyboard.press("Escape");
  await page.click("#stand-up");

  // 10-2-2) 독서 소품 진열대 → 광고 문의 (빈칸 검사 → 보내기) → 개인정보 처리방침
  await walkToSee(368, 150);
  await tapWorld(368, 150);
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "독서 소품 진열대", null, { timeout: 10000 });
  const goodsInfo = await page.evaluate(() => {
    const ex = document.querySelector("#sheet-body .ad-example");
    return { n: document.querySelectorAll("#sheet-body .ad:not(.ad-example)").length, ex: ex ? { tag: ex.querySelector(".ad-tag")?.textContent, link: !!ex.querySelector("a") } : null };
  });
  if (!exampleOk(goodsInfo.n > 0, goodsInfo.ex)) problems.push(`[${name}] 소품 진열대 광고 예시: ${JSON.stringify(goodsInfo)}`);
  const goods = `광고 ${goodsInfo.n}칸${goodsInfo.ex ? " · 예시 1칸" : ""}`;
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b3-goods.png` });
  // 광고 예시 칸을 누르면 (아무 일 없는 대신) 이 자리의 광고 문의로. 광고가 있으면 아래 '광고 문의' 글자
  await page.click(goodsInfo.ex ? "#sheet-body .ad-example" : "#sheet-body .ad-invite button");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "광고 문의");
  const askSlot = await page.textContent('#sheet [data-slot][aria-pressed="true"]');
  if (askSlot !== "독서 소품") problems.push(`[${name}] 광고 문의 자리: ${askSlot}`);
  await page.click("#ai-send");
  await page.waitForFunction(() => document.getElementById("toast").textContent.includes("업체·브랜드 이름"), null, { timeout: 3000 });
  await page.fill("#ai-brand", "시험 공방");
  await page.fill("#ai-contact", "test@example.com");
  await page.fill("#ai-text", "책갈피를 한 달 소개하고 싶어요.");
  // 연락처를 받으니 동의 체크가 있어야 보낼 수 있다
  await page.click("#ai-send");
  await page.waitForFunction(() => document.getElementById("toast").textContent.includes("동의해 주세요"), null, { timeout: 3000 });
  await page.check("#ai-agree");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b4-adask.png` });
  let adask = "실제 사이트: 보내기는 건너뜀";
  if (!SITE) {
    await page.click("#ai-send");
    await page.waitForFunction(() => /보낼 수 없어요|받았어요/.test(document.getElementById("toast").textContent), null, { timeout: 8000 });
    adask = await page.textContent("#toast");
  }
  await page.click("#ai-privacy");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "개인정보 처리방침");
  const privacy = await page.evaluate(() => document.querySelectorAll("#sheet-body .policy li").length);
  if (privacy < 5) problems.push(`[${name}] 개인정보 처리방침 항목 ${privacy}개`);
  // 법에서 정한 항목(보호책임자·국외 이전·권리·구제)과 오픈소스 라이선스 안내(글꼴 OFL·uqr MIT)
  const policy = await page.evaluate(async () => {
    const body = document.getElementById("sheet-body");
    const need = ["보관 기간", "국외 이전", "이용자의 권리", "개인정보 보호책임자", "도움받을 곳", "동의한 것으로"].filter((w) => !body.textContent.includes(w));
    const a = body.querySelector('a[href="/licenses.txt"]');
    if (!a) return `오픈소스 라이선스 링크 없음 ${need.join(",")}`;
    const r = await fetch(a.href);
    const t = await r.text();
    const lic = r.ok && t.includes("SIL Open Font License") && t.includes("MIT License") && t.includes("갈무리") ? "" : `라이선스 파일 이상(${r.status})`;
    return [need.length ? `빠진 항목 ${need.join(",")}` : "", lic].filter(Boolean).join(" ") || "ok";
  });
  if (policy !== "ok") problems.push(`[${name}] 개인정보 처리방침: ${policy}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b5-privacy.png` });
  await page.keyboard.press("Escape");

  // 10-2-3) 왼쪽 위 미니맵 → 큰 지도 → '신간 매대' 이름표: 라운지에서 문을 지나 열람실 매대까지 걸어가 매대가 열린다
  await page.click("#minimap");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent.includes("지도") && !document.getElementById("sheet").hidden, null, { timeout: 5000 });
  const mapInfo = await page.evaluate(() => {
    const sheet = document.getElementById("sheet");
    const pins = [...document.querySelectorAll("#sheet-body .pin")];
    const box = (el) => el.getBoundingClientRect();
    // 이름표가 지도 상자 밖으로 나가지 않는지, 시트가 넘치지 않는지
    const out = pins.filter((p) => {
      const b = box(p.closest(".map-box"));
      const r = box(p);
      return r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1;
    }).map((p) => p.textContent);
    return { n: pins.length, names: pins.map((p) => p.textContent), out, over: sheet.scrollHeight - sheet.clientHeight };
  });
  if (mapInfo.n < 10 || !mapInfo.names.includes("신간 매대") || !mapInfo.names.includes("라운지 바")) problems.push(`[${name}] 큰 지도 이름표: ${mapInfo.names.join(",")}`);
  if (mapInfo.out.length) problems.push(`[${name}] 지도 밖으로 나간 이름표: ${mapInfo.out.join(",")}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10b6-map.png` });
  await page.click('#sheet-body .pin[data-spot="stand"]');
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "신간 매대" && !document.getElementById("sheet").hidden, null, { timeout: 15000 });
  const mapGo = `${mapInfo.n}곳 → ${await page.textContent("#room-name")} 신간 매대`;
  await page.keyboard.press("Escape");

  // 10-3) 메뉴 → 나의 열람 기록, 의견 보내기 (개발 서버엔 받을 곳이 없으니 "보낼 수 없어요")
  // 아래 독의 '기록' 버튼 → 도장판 → 기록 카드 이미지
  // 휴대폰은 위쪽 '오늘 N분' 칩이 숨으니, 독 버튼 글자에 오늘 기록이 늘 보여야 한다 ("7/10분" 또는 도장 뒤 "43분")
  const recLabel = await page.textContent("#record-btn span");
  if (!/^\d+(\/10)?분$/.test(recLabel.trim())) throw new Error(`기록 버튼에 오늘 기록이 안 보임: "${recLabel}"`);
  // 컴퓨터·휴대폰 화면이 같아야 한다: 기록은 위쪽 줄에, 위쪽 줄은 한 줄에 다 보이고(관 이름 안 잘림) 숨긴 칩이 없다
  const hud = await page.evaluate(() => {
    const h = document.getElementById("hud");
    const room = document.getElementById("room-name");
    const hidden = [...h.querySelectorAll(".chip, .room")].filter((e) => e.getBoundingClientRect().width === 0).map((e) => e.id);
    return { inHud: !!document.getElementById("record-btn").closest("#hud"), over: h.scrollWidth - h.clientWidth, roomCut: room.scrollWidth > room.clientWidth, hidden };
  });
  if (!hud.inHud || hud.over > 0 || hud.roomCut || hud.hidden.length) throw new Error(`위쪽 줄 문제: ${JSON.stringify(hud)}`);
  await page.click("#record-btn");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "나의 열람 기록");
  await page.waitForFunction(() => [...document.querySelectorAll(".stamp-mark")].every((i) => i.complete) && document.querySelectorAll(".stamp-mark").length > 0, null, { timeout: 3000 }).catch(() => {});
  const stampsShown = await page.evaluate(() => document.querySelectorAll(".stamp-mark").length);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10c-record.png` });
  await page.click("#rec-save");
  await page.waitForFunction(() => document.getElementById("ph-img")?.naturalWidth > 0, null, { timeout: 5000 });
  const card = await page.evaluate(() => `${document.getElementById("ph-img").naturalWidth}x${document.getElementById("ph-img").naturalHeight}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10c2-card.png` });
  await page.keyboard.press("Escape");
  const record = `위쪽 기록 "${recLabel.trim()}" → 도장 ${stampsShown}개 보임 → 카드 ${card}`;
  // 메뉴 '내 열람증': 다른 이름·머리를 고르고 닫으면 내 미니미와 이 기기 저장에 바로 반영
  await page.click("#menu-chip");
  await page.click("#mn-card");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "내 열람증" && !document.getElementById("sheet").hidden, null, { timeout: 3000 });
  const oldName = await page.textContent("#nickname");
  for (let i = 0; i < 5 && (await page.textContent("#nickname")) === oldName; i++) await page.click("#reroll");
  await page.click('#sheet-body .picker[data-key="style"] .arrow[data-dir="1"]');
  const picked = { name: await page.textContent("#nickname"), style: await page.textContent('#sheet-body .picker[data-key="style"] .field-value') };
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10c3-mycard.png` });
  await inSafe("내 열람증", "#sheet");
  await page.keyboard.press("Escape");
  await page.waitForFunction((n) => window.__hyu.me.name === n && document.getElementById("toast").textContent.includes("바꿨어요"), picked.name, { timeout: 3000 });
  const savedName = await page.evaluate(() => JSON.parse(localStorage.getItem("hyu.profile.v1") ?? "{}").nickname);
  if (picked.name === oldName || savedName !== picked.name) problems.push(`[${name}] 내 열람증: ${JSON.stringify({ oldName, picked, savedName })}`);
  const myCard = `${oldName} → ${picked.name} · 머리 ${picked.style}`;
  // 이용 안내는 메뉴에서 언제든 다시 (다시 들어와도 저절로 뜨지 않음: 이미 봤음)
  await page.click("#menu-chip");
  await page.click("#mn-guide");
  await page.waitForSelector('#sheet[data-kind="guide"]:not([hidden])', { timeout: 3000 });
  const guideAgain = await page.evaluate(() => localStorage.getItem("hyu.guide.v1"));
  if (guideAgain !== "1") problems.push(`[${name}] 이용 안내를 본 기록이 없음: ${guideAgain}`);
  await page.keyboard.press("Escape");
  // 홈 화면에 추가: 지금 기기의 순서가 먼저 보이고, 다른 기기 순서도 고를 수 있다
  await page.click("#menu-chip");
  await page.click("#mn-home");
  await page.waitForSelector('#sheet[data-kind="home"]:not([hidden])', { timeout: 3000 });
  const home = await page.evaluate(() => ({
    picked: document.querySelector('#sheet-body .seg [aria-pressed="true"]')?.textContent,
    steps: document.querySelectorAll("#sheet-body .steps li").length,
  }));
  const wantPick = contextOptions.isMobile ? "아이폰" : "컴퓨터";
  if (home.picked !== wantPick || home.steps < 2) problems.push(`[${name}] 홈 화면에 추가: ${JSON.stringify(home)}`);
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10e-home.png` });
  await page.click('#sheet-body .seg button:has-text("안드로이드")');
  const androidStep = await page.textContent("#sheet-body .steps li");
  if (!androidStep.includes("︙")) problems.push(`[${name}] 안드로이드 순서: ${androidStep}`);
  await page.keyboard.press("Escape");
  await page.click("#menu-chip");
  await page.click("#mn-fb");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "의견 보내기");
  await page.click('#sheet [data-kind="바라요"]');
  await page.fill("#fb-text", "라운지에 창문도 있으면 좋겠어요.");
  await page.screenshot({ path: `shots/${PREFIX}-${name}-10d-feedback.png` });
  // 실제 사이트에서는 보내지 않는다 (운영자 의견함에 시험 글이 쌓이지 않게)
  let fbToast = "실제 사이트: 보내기는 건너뜀";
  if (!SITE) {
    await page.click("#fb-send");
    await page.waitForFunction(() => /보낼 수 없어요|고마워요|조금 전에/.test(document.getElementById("toast").textContent), null, { timeout: 8000 });
    fbToast = await page.textContent("#toast");
  }
  await page.keyboard.press("Escape");

  // 11) 관 목록
  await page.click("#room-name");
  await page.waitForFunction(() => document.getElementById("sheet-title").textContent === "휴앤서관");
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
    await page.waitForFunction(() => document.getElementById("reader-text").innerText.trim().length > 10, null, { timeout: 10000 });
    together += ` → ${await page.textContent("#reader-title")}`;
    await page.click("#reader-close");
  }
  Object.assign(reading, {
    copied, photo, photoSave, record, donate: donateInfo, lounge, feedback: fbToast, rooms: rooms.slice(0, 40), together,
    stand: standInfo.fallback ? "대출 순위 없음 → 서가 추천" : `${standInfo.rows}권 · 광고 ${standInfo.ad ? 1 : 0}${standInfo.example ? " · 예시 1" : ""}`,
    bar, goods, adask, map: mapGo, myCard,
  });
  console.log(name, JSON.stringify({ walking, ...state, reading, mobile }));
  await ctx.close();
}

await run("desktop", { viewport: { width: 1280, height: 860 } }, "?together=1&ads=sample");
await run("phone", { ...devices["iPhone 13"] });

await browser.close();
await server?.close();
if (problems.length) {
  console.error("문제:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("모든 단계 통과");
