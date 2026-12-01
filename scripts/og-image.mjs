// 링크 공유 미리보기 이미지(public/og.png, 1200x630): 시안 보드의 열람실 원본(이름표 없음)을 3배로.
// 사용: node scripts/og-image.mjs
import { createServer } from "vite";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const server = await createServer({ server: { port: 5194, strictPort: true }, logLevel: "error" });
await server.listen();
const browser = await pw.chromium.launch();
const page = await browser.newPage();
await page.goto("http://localhost:5194/preview.html?season=none&weather=clear&hour=21");
await page.waitForFunction(() => window.__ready === true);
const dataUrl = await page.evaluate(async () => {
  await document.fonts.load("36px Galmuri11", "휴앤서관");
  const art = window.__roomArt;
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 630;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#141a30";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.drawImage(art, 0, 0, 480, 288, 120, 630 - 576, 960, 576); // 열람실 부분(HD 480x288)을 정확히 2배
  ctx.textBaseline = "top";
  ctx.font = "36px Galmuri11";
  ctx.fillStyle = "#ffd98c";
  ctx.fillText("휴앤서관", 120, 10);
  ctx.font = "24px Galmuri11";
  ctx.fillStyle = "#aab3cf";
  ctx.fillText("조용히 오래 머무는 온라인 도서관", 300, 18);
  return c.toDataURL("image/png");
});
writeFileSync("public/og.png", Buffer.from(dataUrl.split(",")[1], "base64"));
console.log("public/og.png");
await browser.close();
await server.close();
