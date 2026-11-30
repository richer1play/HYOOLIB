// 그래픽 대안 시안(styles.html)을 shots/style-a.png, style-b.png, style-c.png 로 저장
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
const server = await createServer({ server: { port: 5193, strictPort: true }, logLevel: "error" });
await server.listen();
mkdirSync("shots", { recursive: true });
const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://localhost:5193/styles.html");
await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).catch(() => {});
for (const id of ["style-a", "style-b", "style-c"]) {
  const el = page.locator(`#${id}`);
  if ((await el.evaluate((c) => c.width)) > 300) {
    await el.screenshot({ path: `shots/${id}.png` });
    console.log(`shots/${id}.png`);
  }
}
if (errors.length) console.error(errors.join("\n"));
await browser.close();
await server.close();
