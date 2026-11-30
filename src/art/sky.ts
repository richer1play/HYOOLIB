// 창밖 하늘: 시간대(내 기기 시각) × 날씨(맑음·흐림·비·눈).
// 날씨는 20분 단위 시각으로 정해서, 같은 시각에 들어온 사람은 모두 같은 날씨를 본다.
// 창문 크기(52x46) 캔버스에 그리고, scene 이 아치 모양으로 잘라 붙인다.

import { Painter } from "./pixel";

export type Weather = "clear" | "cloudy" | "rain" | "snow";
export type TimeOfDay = "dawn" | "day" | "sunset" | "night";

export const SKY_W = 52;
export const SKY_H = 46;

const BLOCK_MS = 20 * 60 * 1000; // 날씨가 바뀌는 간격
const FADE_MS = 90 * 1000; // 이전 날씨에서 넘어가는 시간

export interface SkyState {
  hour: number; // 0~24 (소수)
  weather: Weather;
  prev: Weather;
  mix: number; // 지금 날씨의 비중 0~1
  whiteChristmas: boolean;
}

function hash(n: number): number {
  let t = (n * 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 달마다 날씨가 나올 비율 [맑음, 흐림, 비, 눈] */
function odds(month: number): [number, number, number, number] {
  if (month === 11 || month <= 1) return [0.35, 0.25, 0.05, 0.35]; // 12~2월
  if (month === 10) return [0.45, 0.3, 0.15, 0.1]; // 11월
  if (month >= 5 && month <= 7) return [0.35, 0.3, 0.35, 0]; // 6~8월
  return [0.5, 0.3, 0.2, 0]; // 봄·가을
}

function weatherOfBlock(block: number, month: number): Weather {
  const r = hash(block);
  const [c, cl, ra] = odds(month);
  if (r < c) return "clear";
  if (r < c + cl) return "cloudy";
  if (r < c + cl + ra) return "rain";
  return "snow";
}

/** 시험용: 주소에 ?weather=snow&hour=13 처럼 주면 고정 */
function override(): { weather?: Weather; hour?: number } {
  try {
    const q = new URLSearchParams(location.search);
    const w = q.get("weather") as Weather | null;
    const h = q.get("hour");
    return {
      weather: w && ["clear", "cloudy", "rain", "snow"].includes(w) ? w : undefined,
      hour: h !== null && !Number.isNaN(Number(h)) ? Number(h) % 24 : undefined,
    };
  } catch {
    return {};
  }
}
const OVERRIDE = override();

export function skyState(now = new Date()): SkyState {
  const ms = now.getTime();
  const block = Math.floor(ms / BLOCK_MS);
  const month = now.getMonth();
  const whiteChristmas = month === 11 && (now.getDate() === 24 || now.getDate() === 25);
  const pick = (b: number) => (whiteChristmas ? "snow" : weatherOfBlock(b, month));
  const hour = OVERRIDE.hour ?? now.getHours() + now.getMinutes() / 60;
  if (OVERRIDE.weather) return { hour, weather: OVERRIDE.weather, prev: OVERRIDE.weather, mix: 1, whiteChristmas };
  return {
    hour,
    weather: pick(block),
    prev: pick(block - 1),
    mix: Math.min(1, (ms - block * BLOCK_MS) / FADE_MS),
    whiteChristmas,
  };
}

export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5.5 && hour < 7.5) return "dawn";
  if (hour >= 7.5 && hour < 16.75) return "day";
  if (hour >= 16.75 && hour < 19) return "sunset";
  return "night";
}

// ── 색 ──────────────────────────────────────────────

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const lerp = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

/** 하늘 4단 (위 → 아래) */
const SKY: Record<TimeOfDay, RGB[]> = {
  night: ["#141b36", "#1a2342", "#212d52", "#2a3863"].map(hex),
  dawn: ["#3a4a7a", "#7a6a9a", "#d8968a", "#f4c09a"].map(hex),
  day: ["#5f9fd8", "#7db3e2", "#9dc8ec", "#c0ddf2"].map(hex),
  sunset: ["#3c4886", "#865a96", "#dc7e6a", "#f4ae6a"].map(hex),
};
/** 시각 → 하늘색 (구간 사이는 섞음) */
const KEYS: [number, TimeOfDay][] = [
  [0, "night"], [5, "night"], [6.25, "dawn"], [7.75, "day"], [16.5, "day"], [17.75, "sunset"], [19.25, "night"], [24, "night"],
];

function skyBands(hour: number): RGB[] {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [h0, a] = KEYS[i];
    const [h1, b] = KEYS[i + 1];
    if (hour >= h0 && hour <= h1) {
      const t = h1 === h0 ? 0 : (hour - h0) / (h1 - h0);
      return SKY[a].map((c, j) => lerp(c, SKY[b][j], t));
    }
  }
  return SKY.night;
}

const GLOOM: Record<Weather, { to: RGB; amount: number }> = {
  clear: { to: hex("#000000"), amount: 0 },
  cloudy: { to: hex("#6e7888"), amount: 0.35 },
  rain: { to: hex("#4a5262"), amount: 0.5 },
  snow: { to: hex("#9aa4b8"), amount: 0.3 },
};

// ── 그리기 ──────────────────────────────────────────

const STARS = Array.from({ length: 16 }, (_, i) => ({ x: Math.floor(hash(i + 11) * SKY_W), y: Math.floor(hash(i + 51) * 26) + 3 }));
const FLAKES = Array.from({ length: 46 }, (_, i) => ({
  x: hash(i + 101) * SKY_W,
  y: hash(i + 201) * SKY_H,
  speed: 5 + hash(i + 301) * 7,
  sway: 0.6 + hash(i + 401) * 1.4,
  phase: hash(i + 501) * 6.28,
  big: hash(i + 601) < 0.18,
}));
const DROPS = Array.from({ length: 48 }, (_, i) => ({
  x: hash(i + 701) * (SKY_W + 10),
  y: hash(i + 801) * SKY_H,
  speed: 60 + hash(i + 901) * 25,
}));
const CLOUDS = Array.from({ length: 7 }, (_, i) => ({
  x: hash(i + 1001) * (SKY_W + 30),
  y: 3 + Math.floor(hash(i + 1101) * 22),
  w: 10 + Math.floor(hash(i + 1201) * 10),
  speed: 0.5 + hash(i + 1301) * 0.9,
}));
/** 지평선 지붕 실루엣 높이 (x 마다) */
const ROOF = Array.from({ length: SKY_W }, (_, x) => {
  const house = Math.floor(x / 7);
  const top = 3 + Math.floor(hash(house + 1401) * 4);
  const peak = x % 7 === 3 ? 1 : 0;
  return top + peak;
});

function cloudCount(w: Weather) {
  return { clear: 1, cloudy: 5, rain: 7, snow: 5 }[w];
}

/** W·H 를 주면 그 크기 창에 맞춰 그린다 (HD 창문 78x69) */
export function drawSky(p: Painter, s: SkyState, tMs: number, W = SKY_W, H = SKY_H) {
  const kx = W / SKY_W;
  const ky = H / SKY_H;
  const R = Math.round;
  const tod = timeOfDay(s.hour);
  const t = tMs / 1000;
  const gloomOf = (w: Weather) => GLOOM[w];
  const g0 = gloomOf(s.prev);
  const g1 = gloomOf(s.weather);
  const gloomAmt = g0.amount * (1 - s.mix) + g1.amount * s.mix;
  const gloomTo = lerp(g0.to, g1.to, s.mix);
  const dark = tod === "night" ? 0.65 : tod === "day" ? 0 : 0.3; // 밤에는 흐림을 어둡게

  // 하늘 4단
  const bands = skyBands(s.hour).map((c) => lerp(c, lerp(gloomTo, c, dark), gloomAmt));
  const bandH = Math.ceil(H / 4);
  bands.forEach((c, i) => p.rect(0, i * bandH, W, bandH, css(c)));

  const clearness = (w: Weather) => (w === "clear" ? 1 : w === "cloudy" ? 0.35 : 0);
  const visible = clearness(s.prev) * (1 - s.mix) + clearness(s.weather) * s.mix;

  // 해·달·별
  if (tod === "night") {
    for (const [i, st] of STARS.entries()) {
      const tw = (Math.floor(t * 1.5) + i) % 7 === 0 ? 0.4 : 1;
      if (visible * tw > 0.3) p.px(R(st.x * kx), R(st.y * ky), css(hex("#fff6c8"), visible * tw));
    }
    if (visible > 0.2) {
      p.disc(R(36 * kx), R(9 * ky), R(5 * kx), css(hex("#fff2b0"), visible));
      p.disc(R(38 * kx), R(7 * ky), R(4 * kx), css(bands[0]));
    }
  } else if (visible > 0.1) {
    const sunY = tod === "day" ? 9 : 30; // 새벽·노을은 낮게
    const sunC = tod === "day" ? hex("#fff4c0") : hex("#ffb070");
    p.disc(R(14 * kx), R(sunY * ky), R((tod === "day" ? 3 : 4) * kx), css(sunC, visible));
  }

  // 구름 (흘러감)
  const plainCloud = tod === "night" ? hex("#3a4466") : tod === "day" ? hex("#f4f6fa") : hex("#e8b0a8");
  // 비구름은 잿빛, 눈구름은 희끄무레하게
  const rainy = (s.prev === "rain" ? 1 - s.mix : 0) + (s.weather === "rain" ? s.mix : 0);
  const snowy = (s.prev === "snow" ? 1 - s.mix : 0) + (s.weather === "snow" ? s.mix : 0);
  const grey = tod === "night" ? hex("#2a3044") : hex("#7a8292");
  const pale = tod === "night" ? hex("#4a5470") : hex("#d4dae4");
  const cloudBase = lerp(lerp(plainCloud, grey, rainy * 0.7), pale, snowy * 0.5);
  const cloudShade = lerp(cloudBase, gloomTo, 0.4);
  const nClouds = Math.round(cloudCount(s.prev) * (1 - s.mix) + cloudCount(s.weather) * s.mix);
  for (let i = 0; i < nClouds; i++) {
    const c = CLOUDS[i];
    const cw = R(c.w * kx);
    const cy = R(c.y * ky);
    const span = W + cw + 10;
    const x = R(((c.x * kx + t * c.speed * kx) % span) - cw);
    p.rect(x + 2, cy, cw - 4, 2, css(cloudBase));
    p.rect(x, cy + 2, cw, R(3 * ky), css(cloudBase));
    p.rect(x + 1, cy + 2 + R(3 * ky) - 1, cw - 2, 1, css(cloudShade));
    p.rect(x + Math.floor(cw / 3), cy - 1, Math.floor(cw / 3), 1, css(cloudBase));
  }

  // 지평선 지붕 (눈이 오면 하얗게 쌓임, 밤에는 창문 불빛)
  const roofC = tod === "night" ? hex("#10162a") : tod === "day" ? hex("#4e6a78") : hex("#3a3550");
  const snowAmt = (s.prev === "snow" ? 1 - s.mix : 0) + (s.weather === "snow" ? s.mix : 0);
  for (let x = 0; x < W; x++) {
    const rh = R(ROOF[Math.min(SKY_W - 1, Math.floor(x / kx))] * ky);
    const top = H - rh;
    p.rect(x, top, 1, rh, css(roofC));
    if (snowAmt > 0.3) p.px(x, top, css(hex("#f4f8ff"), Math.min(1, snowAmt)));
  }
  if (tod === "night" || tod === "sunset") {
    for (let h = 0; h < SKY_W / 7; h++) {
      if (hash(h + 1501) < 0.6) p.rect(R((h * 7 + 2) * kx), H - R(2 * ky), kx > 1 ? 2 : 1, 1, css(hex("#ffd27a"), 0.9));
    }
  }

  // 비·눈
  const drawSnow = (share: number) => {
    const n = Math.floor(FLAKES.length * share);
    for (let i = 0; i < n; i++) {
      const f = FLAKES[i];
      const y = (f.y * ky + t * f.speed * ky) % (H + 2);
      const x = (f.x * kx + Math.sin(t * 1.3 + f.phase) * f.sway * kx + W) % W;
      p.rect(Math.round(x), Math.round(y), f.big ? 2 : 1, f.big ? 2 : 1, "#ffffff");
    }
  };
  const drawRain = (share: number) => {
    const n = Math.floor(DROPS.length * share);
    const c = tod === "night" ? "rgba(140,164,210,0.75)" : "rgba(214,230,250,0.8)";
    for (let i = 0; i < n; i++) {
      const d = DROPS[i];
      const y = (d.y * ky + t * d.speed * ky) % (H + 4);
      const x = (((d.x * kx - y * 0.25) % (W + 10)) + W + 10) % (W + 10);
      p.rect(Math.round(x), Math.round(y), 1, R(3 * ky), c);
    }
  };
  const fx = (w: Weather, share: number) => {
    if (w === "snow") drawSnow(share);
    if (w === "rain") drawRain(share);
  };
  fx(s.prev, 1 - s.mix);
  fx(s.weather, s.mix);
}

/** 창문을 눌렀을 때 문구 */
export function describeSky(s: SkyState): string {
  const w = s.mix < 0.5 ? s.prev : s.weather;
  if (s.whiteChristmas) return "화이트 크리스마스예요. 창밖에 눈이 내려요.";
  if (w === "snow") return "창밖에 눈이 내려요.";
  if (w === "rain") return "창밖에 비가 와요.";
  if (w === "cloudy") return "창밖에 구름이 잔뜩 끼었어요.";
  return { night: "창밖에 달과 별이 떴어요.", day: "창밖이 맑아요.", dawn: "창밖이 밝아 오고 있어요.", sunset: "창밖에 노을이 져요." }[
    timeOfDay(s.hour)
  ];
}

/** 낮에 창으로 들어와 바닥에 비치는 빛 색 (밤이면 null) */
export function windowLight(s: SkyState): string | null {
  const tod = timeOfDay(s.hour);
  if (tod === "night") return null;
  const w = s.mix < 0.5 ? s.prev : s.weather;
  const a = w === "clear" ? 0.13 : w === "cloudy" ? 0.07 : 0.05;
  return tod === "day" ? `rgba(255,248,220,${a})` : tod === "sunset" ? `rgba(255,170,110,${a})` : `rgba(255,190,170,${a})`;
}
