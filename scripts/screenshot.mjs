// 시안 보드를 브라우저로 열어 PNG 로 저장한다.
// 사용: npm run shot  → shots/room.png, shots/sheet.png
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("/opt/node-tools/node_modules/playwright"));
}

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: "error" });
await server.listen();
mkdirSync("shots", { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.goto("http://localhost:5199/preview.html");
try {
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
} catch {
  console.error("페이지가 준비되지 않았습니다.", errors.join("\n"));
}
for (const id of ["room", "sheet", "sky"]) {
  await page.locator(`#${id}`).screenshot({ path: `shots/${id}.png` });
  console.log(`shots/${id}.png`);
}
if (errors.length) console.error("오류:\n" + errors.join("\n"));
await browser.close();
await server.close();
