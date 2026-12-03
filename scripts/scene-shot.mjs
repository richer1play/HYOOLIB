// 열람실 장면을 계절·날씨·시각별로 찍는다 (혼자 모드, 개발 서버).
// 사용: node scripts/scene-shot.mjs "season=christmas&weather=snow&hour=21" "weather=clear&hour=13" ...
//       → shots/scene-<번호>.png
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
const queries = process.argv.slice(2);
if (!queries.length) queries.push("season=christmas&weather=snow&hour=21");

const server = await createServer({ server: { port: 5196, strictPort: true }, logLevel: "error" });
await server.listen();
mkdirSync("shots", { recursive: true });
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
await page.addInitScript(() => localStorage.setItem("hyu.guide.v1", "1")); // 이용 안내는 이미 본 것으로
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

for (const [i, q] of queries.entries()) {
  await page.goto(`http://localhost:5196/?${q}`);
  await page.evaluate(() => document.fonts.ready);
  await page.click("#enter");
  await page.waitForFunction(() => window.__hyu && document.getElementById("entry").hidden);
  await page.waitForTimeout(1200);
  await page.locator("#stage").screenshot({ path: `shots/scene-${i + 1}.png` });
  console.log(`shots/scene-${i + 1}.png  ← ?${q}`);
}
await browser.close();
await server.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
