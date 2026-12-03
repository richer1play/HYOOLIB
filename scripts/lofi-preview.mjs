// lofi 음악 미리듣기: 실제와 같은 엔진으로 N초를 연주해 shots/lofi-preview.wav 로 저장하고 소리 크기를 점검한다.
// 사용: node scripts/lofi-preview.mjs [초=60] [곡 번호 0~7, 없으면 무작위] → 곡 번호를 주면 shots/lofi-preview-<번호>.wav
import { createServer } from "vite";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require("playwright");
} catch {
  pw = require("/opt/node-tools/node_modules/playwright");
}
const seconds = Number(process.argv[2] ?? 60);
const song = process.argv[3] === undefined ? undefined : Number(process.argv[3]);
const file = song === undefined ? "shots/lofi-preview.wav" : `shots/lofi-preview-${song}.wav`;
const server = await createServer({ server: { port: 5195, strictPort: true }, logLevel: "error" });
await server.listen();
const browser = await pw.chromium.launch();
const page = await browser.newPage();
await page.goto("http://localhost:5195/preview.html");
await page.waitForFunction(() => typeof window.renderLofi === "function");
const b64 = await page.evaluate(([s, n]) => window.renderLofi(s, n), [seconds, song]);
mkdirSync("shots", { recursive: true });
const buf = Buffer.from(b64, "base64");
writeFileSync(file, buf);

// 1초 단위 최대·평균 크기
const pcm = new Int16Array(buf.buffer, buf.byteOffset + 44, (buf.length - 44) / 2);
const sr = 44100;
let peakAll = 0;
let clipped = 0;
const rows = [];
for (let s = 0; s * sr < pcm.length; s++) {
  let peak = 0;
  let sum = 0;
  const end = Math.min(pcm.length, (s + 1) * sr);
  for (let i = s * sr; i < end; i++) {
    const v = Math.abs(pcm[i]) / 32768;
    peak = Math.max(peak, v);
    sum += v * v;
    if (v > 0.99) clipped++;
  }
  peakAll = Math.max(peakAll, peak);
  rows.push(Math.sqrt(sum / (end - s * sr)));
}
const db = (x) => (20 * Math.log10(Math.max(x, 1e-6))).toFixed(1);
console.log(`${file}  ${seconds}초, ${(buf.length / 1e6).toFixed(1)}MB`);
console.log(`최대 ${db(peakAll)} dBFS, 잘린 샘플 ${clipped}개`);
console.log("초별 평균(dB): " + rows.map((r) => db(r)).join(" "));
await browser.close();
await server.close();
