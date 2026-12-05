// 운영자 통계: 날짜별 숫자(이름 없이)와 핵심 가설 판정. 안내 데스크(Lobby)가 날짜마다 한 칸(d:YYYY-MM-DD)씩 영구 보관한다.
//
// 핵심 가설 (docs/PLAN.md "12단계: 측정")
//  H1 수요   하루 발걸음 7일 평균 ≥ 500
//  H2 체류   한 번 올 때 평균 머문 시간 ≥ 15분 (30분 넘게 머문 비율도 봄)
//  재방문    다시 온 사람 비율 ≥ 20%
//  H3 후원   (기록한 후원 건수 ÷ 발걸음) ≥ 0.3%
//  H4·H5 광고 광고 자리 열람 수(광고주에게 말할 숫자), 광고 문의 ≥ 1건(2주)

import { OP_KEY, SOURCES, TALLY_KEYS, type Source, type TallyKey, type VisitInfo } from "../src/shared/protocol";
import type { SessionInfo } from "./room";

export interface DayStats {
  date: string;
  visits: number; // 발걸음 (페이지를 열고 열람실에 들어온 수)
  lines: number; // 함께 옮겨 적은 줄
  peak: number; // 동시 최고 인원 (모든 관 합)
  fresh: number; // 이 기기로 처음 온 사람
  back: number; // 전에도 온 적 있는 사람
  back1: number; // 그중 어제도 왔던 사람
  back7: number; // 그중 2~7일 만에
  loyal: number; // 전에 6일 이상 왔던 사람 (단골)
  phone: number;
  desk: number;
  src: Partial<Record<Source, number>>;
  minutes: number; // 열람실에 머문 시간 합 (나갈 때 더함)
  ev: Partial<Record<TallyKey, number>>; // 누른 것 · 머문 시간 이정표
  fb: number; // 의견 보내기
  adask: number; // 광고 문의 (실제로 보낸 것)
  don?: { n: number; won: number }; // 후원 (운영자가 카카오페이를 보고 적음)
  hours?: number[]; // 들어온 시각 (한국 시각 0~23시, 2026-12-05 부터)
  post?: Record<string, number>; // 어느 글에서 왔나 (주소의 ?p=N → 스레드 연재 N편)
}

/**
 * 통계 시작일 기본값. 이 날 전은 '시험 기간'(운영자·자동 점검 방문이 섞여 있던 때)으로 보고
 * 핵심 지표·누적·월별에서 뺀다 (날짜별 표·CSV 에는 흐리게 남김). 운영자가 통계 화면에서 바꿀 수 있다.
 * 2026-12-05 에 운영자 기기·자동 점검을 통계에서 빼기 시작 → 다음 날부터 깨끗한 숫자.
 */
export const STATS_FROM = "2026-12-06";

export const emptyDay = (date: string): DayStats => ({
  date, visits: 0, lines: 0, peak: 0, fresh: 0, back: 0, back1: 0, back7: 0, loyal: 0, phone: 0, desk: 0, src: {}, minutes: 0, ev: {}, fb: 0, adask: 0,
});

/** 예전 형식({date, visits, lines})도 받아서 빈칸을 채운다 */
export const fillDay = (d: Partial<DayStats> & { date: string }): DayStats => ({ ...emptyDay(d.date), ...d });

export function addVisit(d: DayStats, v?: VisitInfo, hour?: number) {
  d.visits++;
  if (hour !== undefined && hour >= 0 && hour < 24) (d.hours ??= new Array<number>(24).fill(0))[hour]++;
  if (!v) return;
  if (v.p) (d.post ??= {})[v.p] = (d.post[v.p] ?? 0) + 1;
  d.src[v.s] = (d.src[v.s] ?? 0) + 1;
  if (v.d === "p") d.phone++;
  else d.desk++;
  if (v.n === 0) d.fresh++;
  else {
    d.back++;
    if (v.g === 1) d.back1++;
    else if (v.g >= 2 && v.g <= 7) d.back7++;
    if (v.n >= 6) d.loyal++;
  }
}

export function addSession(d: DayStats, s: SessionInfo) {
  d.minutes += s.ms / 60_000;
  for (const k of TALLY_KEYS) if (s.t[k]) d.ev[k] = (d.ev[k] ?? 0) + Math.min(50, s.t[k]!);
}


// ── 화면 ──
// 운영자 전용 페이지라 스크립트 없이 HTML·CSS 만으로 그린다 (막대에 손을 올리면 title 로 숫자, 모든 숫자는 아래 날짜별 표·CSV 에도 있음).
// 막대는 한 가지 색(금색), 통계 시작일 전 '시험 기간'만 회색. 판정은 색 + 글자 + 기호(✓ ✕ …)로.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (a: number, b: number) => (!b ? "–" : !a ? "0%" : `${((a / b) * 100).toFixed(a / b < 0.01 ? 2 : 0)}%`);
const ev = (d: DayStats, k: TallyKey) => d.ev[k] ?? 0;
const sum = (days: DayStats[], f: (d: DayStats) => number) => days.reduce((a, d) => a + f(d), 0);
const num = (x: number) => Math.round(x).toLocaleString("ko-KR");
const md = (date: string) => date.slice(5);

const SRC_NAME: Record<Source, string> = {
  threads: "스레드", instagram: "인스타", kakao: "카카오톡", naver: "네이버", google: "구글", x: "X", direct: "바로·모름", other: "그 밖",
};

/** 핵심 가설 하나 (카드 한 장) */
interface Kpi {
  name: string;
  value: string;
  unit: string;
  target: string;
  ratio: number; // 목표까지 얼마나 왔나 (1 = 목표)
  pass: boolean | null; // null = 판정 보류
  wait: string; // 보류일 때 언제부터 판정하나
  sub: string;
}

function kpis(last7: DayStats[], last14: DayStats[]): Kpi[] {
  const open = last7.filter((d) => d.visits > 0).length || 1;
  const visits7 = sum(last7, (d) => d.visits);
  const visits14 = sum(last14, (d) => d.visits);
  const avgVisits = visits7 / open;
  const avgMin = visits7 ? sum(last7, (d) => d.minutes) / visits7 : 0;
  const back = sum(last7, (d) => d.back);
  const known = sum(last7, (d) => d.fresh + d.back);
  const donN = sum(last14, (d) => d.don?.n ?? 0);
  const donWon = sum(last14, (d) => d.don?.won ?? 0);
  const adask = sum(last14, (d) => d.adask);
  const views = (k: TallyKey) => Math.round(sum(last7, (d) => ev(d, k)) / open);
  const enough = visits7 >= 30; // 너무 적으면 판정 보류
  const donRate = visits14 ? donN / visits14 : 0;
  return [
    {
      name: "H1 수요 · 하루 방문", value: num(avgVisits), unit: "명/일", target: "목표 500명", ratio: avgVisits / 500,
      pass: visits7 ? avgVisits >= 500 : null, wait: "방문이 생기면 판정", sub: `7일 합 ${num(visits7)}명 (사람이 온 날 ${last7.filter((d) => d.visits > 0).length}일 평균)`,
    },
    {
      name: "H2 체류 · 머문 시간", value: avgMin.toFixed(1), unit: "분", target: "목표 15분", ratio: avgMin / 15,
      pass: enough ? avgMin >= 15 : null, wait: "7일 방문 30명부터 판정", sub: `30분 넘게 ${pct(sum(last7, (d) => ev(d, "stay30")), visits7)} · 1분 안에 나감 ${visits7 ? pct(visits7 - Math.min(visits7, sum(last7, (d) => ev(d, "stay1"))), visits7) : "–"}`,
    },
    {
      name: "재방문", value: known ? ((back / known) * 100).toFixed(0) : "–", unit: "%", target: "목표 20%", ratio: known ? back / known / 0.2 : 0,
      pass: enough && known ? back / known >= 0.2 : null, wait: "7일 방문 30명부터 판정", sub: `어제도 온 사람 ${pct(sum(last7, (d) => d.back1), known)} · 단골(6일+) ${num(sum(last7, (d) => d.loyal))}명`,
    },
    {
      name: "H3 후원 (14일)", value: visits14 ? (donRate * 100).toFixed(2) : "–", unit: "%", target: "목표 0.3%", ratio: donRate / 0.003,
      pass: visits14 >= 300 ? donRate >= 0.003 : null, wait: "14일 방문 300명부터 판정",
      sub: `${donN}건 · ${donWon.toLocaleString("ko-KR")}원 / 방문 ${num(visits14)} · 후원함 ${sum(last14, (d) => ev(d, "donate"))}회 → 링크 ${sum(last14, (d) => ev(d, "donatego"))}회`,
    },
    {
      name: "H4·H5 광고 문의 (14일)", value: String(adask), unit: "건", target: "목표 1건", ratio: adask,
      pass: adask >= 1 ? true : visits14 >= 300 ? false : null, wait: "14일 방문 300명부터 판정",
      sub: `하루 열람(광고주에게 말할 노출 수): 신간 매대 ${views("stand")} · 라운지 바 ${views("bar")} · 소품 ${views("goods")} · 광고 클릭 ${sum(last14, (d) => ev(d, "adgo_stand") + ev(d, "adgo_bar") + ev(d, "adgo_goods"))}`,
    },
  ];
}

const pill = (p: boolean | null) =>
  p === null ? `<span class="pill q">… 판정 보류</span>` : p ? `<span class="pill ok">✓ 통과</span>` : `<span class="pill no">✕ 미달</span>`;

function kpiCards(list: Kpi[]): string {
  return list
    .map((k) => {
      const w = Math.max(0, Math.min(1, k.ratio)) * 100;
      return `<li class="kpi"><p class="k-name">${esc(k.name)}</p>
<p class="k-val">${esc(k.value)}<small>${esc(k.unit)}</small></p>
<div class="meter" role="img" aria-label="${esc(k.target)}의 ${Math.round(k.ratio * 100)}%"><i style="width:${w.toFixed(1)}%"></i></div>
<p class="k-row">${pill(k.pass)}<span class="m k-goal">${esc(k.target)}</span></p>
${k.pass === null ? `<p class="m k-wait">${esc(k.wait)}</p>` : ""}<p class="m">${esc(k.sub)}</p></li>`;
    })
    .join("");
}

/** 가로 막대 목록: [이름, 값, 막대 끝에 쓸 글자, 손을 올리면 보일 글자] */
function hbars(rows: [string, number, string, string][], max = Math.max(1, ...rows.map((r) => r[1]))): string {
  return `<div class="hb">${rows
    .map(([name, v, label, tip]) => `<div class="hb-row" title="${esc(tip)}"><span class="hb-name">${esc(name)}</span><span class="hb-track">${v > 0 ? `<i style="width:${Math.max(1, (v / max) * 100).toFixed(1)}%"></i>` : ""}</span><span class="hb-val">${esc(label)}</span></div>`)
    .join("")}</div>`;
}

/** 세로 막대 (날짜·시각): [아래 이름, 값, 손을 올리면 보일 글자, 시험 기간인가] */
function columns(cols: [string, number, string, boolean][], ticks: number[], aria: string): string {
  const max = Math.max(1, ...cols.map((c) => c[1]));
  const bars = cols
    .map(([, v, tip, test]) => `<div class="col" title="${esc(tip)}">${v > 0 ? `<i class="${test ? "t" : ""}" style="height:${Math.max(2, (v / max) * 100).toFixed(1)}%"></i>` : ""}</div>`)
    .join("");
  const axis = cols.map(([name], i) => `<span>${ticks.includes(i) ? esc(name) : ""}</span>`).join("");
  return `<div class="cols-wrap"><p class="ymax m">${num(max)}</p><div class="cols" role="img" aria-label="${esc(aria)}" style="grid-template-columns:repeat(${cols.length},1fr)">${bars}</div>
<div class="cols-x" style="grid-template-columns:repeat(${cols.length},1fr)">${axis}</div></div>`;
}

const tile = (label: string, value: string, sub = "") => `<li class="tile"><p class="m">${esc(label)}</p><p class="t-val">${value}</p>${sub ? `<p class="m">${sub}</p>` : ""}</li>`;

/** 처음부터 기록부터 그날까지의 합 (날짜별 표·CSV 의 '누적' 칸). 통계 시작일부터만 더한다 */
interface Cum {
  visits: number;
  fresh: number;
  minutes: number;
  donN: number;
  donWon: number;
}

const NO_CUM: Cum = { visits: 0, fresh: 0, minutes: 0, donN: 0, donWon: 0 };

/** days(어떤 순서든) → 날짜별 누적. 날짜 순으로 더해 간다 (시작일 전 날은 빼고) */
function cumulative(days: DayStats[], from: string): Map<string, Cum> {
  const out = new Map<string, Cum>();
  const c: Cum = { ...NO_CUM };
  for (const d of [...days].filter((d) => d.date >= from).sort((a, b) => a.date.localeCompare(b.date))) {
    c.visits += d.visits;
    c.fresh += d.fresh;
    c.minutes += d.minutes;
    c.donN += d.don?.n ?? 0;
    c.donWon += d.don?.won ?? 0;
    out.set(d.date, { ...c });
  }
  return out;
}

const postText = (d: DayStats) =>
  Object.entries(d.post ?? {})
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([p, n]) => `${p}편 ${n}`)
    .join(" / ");

const COLS: [string, (d: DayStats, c: Cum, test: boolean) => string | number][] = [
  ["날짜", (d) => d.date],
  ["구분", (_, __, test) => (test ? "시험" : "")],
  ["발걸음", (d) => d.visits],
  ["누적 발걸음", (_, c) => c.visits],
  ["누적 처음", (_, c) => c.fresh],
  ["처음", (d) => d.fresh],
  ["다시", (d) => d.back],
  ["어제도", (d) => d.back1],
  ["동시 최고", (d) => d.peak],
  ["평균 분", (d) => (d.visits ? Math.round((d.minutes / d.visits) * 10) / 10 : 0)],
  ["1분+", (d) => ev(d, "stay1")],
  ["앉음", (d) => ev(d, "sat")],
  ["5분+", (d) => ev(d, "stay5")],
  ["도장", (d) => ev(d, "stamp")],
  ["15분+", (d) => ev(d, "stay15")],
  ["30분+", (d) => ev(d, "stay30")],
  ["60분+", (d) => ev(d, "stay60")],
  ["휴대폰", (d) => d.phone],
  ["컴퓨터", (d) => d.desk],
  ...SOURCES.map((s) => [SRC_NAME[s], (d: DayStats) => d.src[s] ?? 0] as [string, (d: DayStats) => number]),
  ["글별", (d) => postText(d)],
  ["신간 매대", (d) => ev(d, "stand")],
  ["라운지 바", (d) => ev(d, "bar")],
  ["차 받기", (d) => ev(d, "tea")],
  ["소품 진열대", (d) => ev(d, "goods")],
  ["후원 화면", (d) => ev(d, "donate")],
  ["후원 링크", (d) => ev(d, "donatego")],
  ["후원 건수", (d) => d.don?.n ?? 0],
  ["후원 금액", (d) => d.don?.won ?? 0],
  ["광고 문의 화면", (d) => ev(d, "adask")],
  ["광고 문의", (d) => d.adask],
  ["광고 클릭", (d) => ev(d, "adgo_stand") + ev(d, "adgo_bar") + ev(d, "adgo_goods")],
  ["홈 화면 안내", (d) => ev(d, "home")],
  ["홈 화면 설치", (d) => ev(d, "homeok")],
  ["앱으로 옴", (d) => ev(d, "app")],
  ["지도 열기", (d) => ev(d, "map")],
  ["지도로 이동", (d) => ev(d, "mapgo")],
  ["화면 오류", (d) => ev(d, "err")],
  ["의견", (d) => d.fb],
  ["필사 줄", (d) => d.lines],
  ["누적 머문 시간(시간)", (_, c) => Math.round((c.minutes / 60) * 10) / 10],
  ["누적 후원 건수", (_, c) => c.donN],
  ["누적 후원 금액", (_, c) => c.donWon],
];

/** 월별 합 (오래 쌓인 숫자를 한눈에). days: 시작일부터, 아무 순서 → 최근 달부터 */
function monthRows(days: DayStats[], from: string) {
  const by = new Map<string, DayStats[]>();
  for (const d of days) by.set(d.date.slice(0, 7), [...(by.get(d.date.slice(0, 7)) ?? []), d]);
  const cum = cumulative(days, from);
  return [...by.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([m, ds]) => {
      const visits = sum(ds, (d) => d.visits);
      const open = ds.filter((d) => d.visits > 0).length;
      const known = sum(ds, (d) => d.fresh + d.back);
      const last = ds.reduce((a, d) => (d.date > a.date ? d : a));
      return [
        m,
        visits,
        open ? Math.round(visits / open) : 0,
        sum(ds, (d) => d.fresh),
        pct(sum(ds, (d) => d.back), known),
        visits ? (sum(ds, (d) => d.minutes) / visits).toFixed(1) : "0",
        pct(sum(ds, (d) => ev(d, "stay30")), visits),
        pct(sum(ds, (d) => d.phone), sum(ds, (d) => d.phone + d.desk)),
        Math.max(0, ...ds.map((d) => d.peak)),
        sum(ds, (d) => d.don?.n ?? 0),
        sum(ds, (d) => d.don?.won ?? 0).toLocaleString("ko-KR"),
        sum(ds, (d) => d.adask),
        sum(ds, (d) => d.fb),
        sum(ds, (d) => d.lines),
        (cum.get(last.date) ?? NO_CUM).visits,
      ];
    });
}
const MONTH_HEAD = ["달", "발걸음", "하루 평균(연 날)", "처음", "다시 온 비율", "평균 분", "30분+", "휴대폰", "동시 최고", "후원 건수", "후원 금액", "광고 문의", "의견", "필사 줄", "누적 발걸음"];

/** 시작일부터 지금까지 (작은 숫자 칸들 + 한 줄 요약) */
function totals(days: DayStats[], today: string, from: string): string {
  const used = days.filter((d) => d.visits > 0 || d.don);
  const first = used.reduce((a, d) => (d.date < a ? d.date : a), today);
  const span = Math.round((new Date(today + "T00:00:00Z").getTime() - new Date(first + "T00:00:00Z").getTime()) / 86_400_000) + 1;
  const visits = sum(days, (d) => d.visits);
  const known = sum(days, (d) => d.fresh + d.back);
  const mins = sum(days, (d) => d.minutes);
  const top = days.reduce((a, d) => (d.peak > a.peak ? d : a), emptyDay(today));
  const tiles = [
    tile("발걸음", num(visits), `사람이 온 날 하루 평균 ${num(visits / (days.filter((d) => d.visits > 0).length || 1))}`),
    tile("처음 온 기기", num(sum(days, (d) => d.fresh)), `다시 온 비율 ${pct(sum(days, (d) => d.back), known)}`),
    tile("머문 시간 합", `${(mins / 60).toFixed(1)}<small>시간</small>`, `한 번 평균 ${visits ? (mins / visits).toFixed(1) : 0}분`),
    tile("동시 최고", `${top.peak}<small>명</small>`, top.peak ? md(top.date) : ""),
  ].join("");
  const line = `후원 ${sum(days, (d) => d.don?.n ?? 0)}건 · ${sum(days, (d) => d.don?.won ?? 0).toLocaleString("ko-KR")}원 · 광고 문의 ${sum(days, (d) => d.adask)}건 · 의견 ${sum(days, (d) => d.fb)}건 · 필사 ${sum(days, (d) => d.lines).toLocaleString("ko-KR")}줄 · 단골 발걸음 ${sum(days, (d) => d.loyal)}`;
  return `<h2>시작일부터 누적 (${first} ~ ${today}, ${span}일)</h2>${from > today ? `<p class="m">통계 시작일(${from}) 전이라 아직 비어 있어요.</p>` : ""}<ul class="tiles">${tiles}</ul><p class="m sum">${line}</p>`;
}

/** 날짜별 CSV: 처음 기록부터 오늘까지 전부 (최근 날짜부터), 시험 기간 표시·누적 칸 포함 */
export function statsCsv(days: DayStats[], from = STATS_FROM): string {
  const cell = (v: string | number) => (typeof v === "number" ? String(Math.round(v * 10) / 10) : `"${v.replace(/"/g, '""')}"`);
  const cum = cumulative(days, from);
  return "﻿" + [COLS.map(([h]) => cell(h)).join(","), ...days.map((d) => COLS.map(([, f]) => cell(f(d, cum.get(d.date) ?? NO_CUM, d.date < from))).join(","))].join("\r\n");
}

export interface StandStatus {
  at: number;
  ok: boolean;
  note: string;
}

/**
 * '이 기기는 통계에서 빼기' 상자 (의견함·통계 화면 맨 위). 운영자만 여는 화면이라, 열면 이 기기를 저절로 운영자 기기로 표시한다
 * (같은 주소의 열람실 화면이 hello 에 op 를 붙여 보냄 → 발걸음·머문 시간·누른 것·필사·동시 인원에 안 셈).
 * 홈 화면 앱(아이폰)은 저장 공간이 따로라: 앱의 ≡ 메뉴 맨 위 '휴앤서관' 제목을 5번 누르면 이 화면이 열린다.
 * nonce: 이 응답에만 쓰는 스크립트 허락 (CSP)
 */
export function opBox(nonce: string): string {
  return `<div class="opbox" id="op"><p>이 기기 확인 중…</p></div>
<noscript><p class="m">스크립트가 꺼져 있어 이 기기를 통계에서 뺄 수 없어요.</p></noscript>
<script nonce="${nonce}">(() => {
  const K = "${OP_KEY}", box = document.getElementById("op");
  const get = () => { try { return localStorage.getItem(K); } catch { return "x"; } };
  const set = (v) => { try { localStorage.setItem(K, v); } catch {} draw(); };
  const draw = () => {
    const v = get(), p = document.createElement("p"), b = document.createElement("button");
    b.type = "button";
    if (v === "x") { p.textContent = "이 브라우저는 기기 표시를 저장할 수 없어요 (비공개 창 등)."; box.replaceChildren(p); return; }
    if (v === "0") { p.textContent = "이 기기 방문도 통계에 들어가요. "; b.textContent = "이 기기 빼기"; b.onclick = () => set("1"); }
    else { p.textContent = "✓ 운영자 기기 · 이 기기 방문은 통계에서 빠져요"; b.textContent = "이 기기도 세기"; b.onclick = () => set("0"); }
    p.append(b);
    box.replaceChildren(p);
  };
  if (get() === null) set("1"); else draw();
})();</script>`;
}
export interface StatsInput {
  days: DayStats[]; // 최근 것부터
  today: string;
  stand: StandStatus | null;
  from: string; // 통계 시작일
  online: number; // 지금 열람실에 있는 사람 (운영자 기기 뺌)
}

export function statsPage({ days, today, stand, from, online }: StatsInput, msg = "", nonce = ""): string {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const t0 = new Date(today + "T00:00:00Z").getTime();
  const dayAt = (i: number) => new Date(t0 - i * 86_400_000).toISOString().slice(0, 10);
  /** 오늘부터 n일 (최근 것부터). real: 시작일 전 날은 뺌 */
  const back = (n: number, real = true) => {
    const out: DayStats[] = [];
    for (let i = 0; i < n; i++) {
      const k = dayAt(i);
      if (real && k < from) break;
      out.push(byDate.get(k) ?? emptyDay(k));
    }
    return out;
  };
  const real = days.filter((d) => d.date >= from);
  const last7 = back(7);
  const td = byDate.get(today) ?? emptyDay(today);
  const testToday = today < from;

  // 오늘 (지금까지)
  const todayTiles = [
    tile("지금 열람실", `${online}<small>명</small>`, "운영자 기기 뺌"),
    tile("오늘 발걸음", num(td.visits), `처음 ${td.fresh} · 다시 ${td.back}`),
    tile("오늘 평균 머문 시간", `${td.visits ? (td.minutes / td.visits).toFixed(1) : "0"}<small>분</small>`, "나간 사람만 더해져요"),
    tile("오늘 동시 최고", `${td.peak}<small>명</small>`, `필사 ${num(td.lines)}줄`),
  ].join("");

  // 날마다 발걸음 (최근 30일, 시작일 전은 회색)
  const d30 = back(30, false).reverse();
  const anyTest = d30.some((d) => d.date < from && d.visits > 0);
  const best = d30.reduce((a, d) => (d.visits > a.visits ? d : a), d30[0]);
  const visitsChart = columns(
    d30.map((d, i) => [i === d30.length - 1 ? "오늘" : md(d.date), d.visits, `${d.date} · 발걸음 ${num(d.visits)}명${d.date < from ? " (시험 기간)" : ""}`, d.date < from]),
    [0, 10, 20, 29],
    `최근 30일 날마다 발걸음. 가장 많은 날 ${best.date} ${best.visits}명`,
  );

  // 머문 단계 (7일): 들어온 사람 중 몇 %
  const v7 = sum(last7, (d) => d.visits);
  const stage = (name: string, n: number, how: string): [string, number, string, string] => [name, n, v7 ? pct(Math.min(n, v7), v7) : "–", `${name}: ${num(n)}명 (${how})`];
  const funnel = hbars(
    [
      stage("들어옴", v7, "열람실에 들어온 수"),
      stage("1분 넘게", sum(last7, (d) => ev(d, "stay1")), "그 페이지에서 1분을 넘김"),
      stage("자리에 앉음", sum(last7, (d) => ev(d, "sat")), "페이지마다 처음 앉을 때 한 번"),
      stage("5분 넘게", sum(last7, (d) => ev(d, "stay5")), "그 페이지에서 5분"),
      stage("열람 도장", sum(last7, (d) => ev(d, "stamp")), "그날 모두 10분을 채움"),
      stage("15분 넘게", sum(last7, (d) => ev(d, "stay15")), "그 페이지에서 15분"),
      stage("30분 넘게", sum(last7, (d) => ev(d, "stay30")), "그 페이지에서 30분"),
      stage("60분 넘게", sum(last7, (d) => ev(d, "stay60")), "그 페이지에서 60분"),
    ],
    Math.max(1, v7),
  );
  const quick = v7 ? pct(v7 - Math.min(v7, sum(last7, (d) => ev(d, "stay1"))), v7) : "–";

  // 어디서 왔나 (7일) · 휴대폰/컴퓨터 · 글별 (시작일부터)
  const srcRows = SOURCES.map((s): [string, number, string, string] => {
    const n = sum(last7, (d) => d.src[s] ?? 0);
    return [SRC_NAME[s], n, num(n), `${SRC_NAME[s]}: ${num(n)}명 (${pct(n, v7)})`];
  })
    .filter((r) => r[1] > 0)
    .sort((a, b) => b[1] - a[1]);
  const phone = sum(last7, (d) => d.phone);
  const desk = sum(last7, (d) => d.desk);
  const devRows: [string, number, string, string][] = [
    ["휴대폰", phone, pct(phone, phone + desk), `휴대폰 ${num(phone)}명`],
    ["컴퓨터", desk, pct(desk, phone + desk), `컴퓨터 ${num(desk)}명`],
  ];
  const posts = new Map<number, number>();
  for (const d of real) for (const [p, n] of Object.entries(d.post ?? {})) posts.set(Number(p), (posts.get(Number(p)) ?? 0) + n);
  const postRows = [...posts.entries()].sort((a, b) => a[0] - b[0]).map(([p, n]): [string, number, string, string] => [`${p}편`, n, num(n), `스레드 연재 ${p}편 링크로 ${num(n)}명`]);

  // 들어온 시각 (7일, 한국 시각)
  const hours = new Array<number>(24).fill(0);
  for (const d of last7) d.hours?.forEach((n, h) => (hours[h] += n));
  const hourChart = columns(
    hours.map((n, h) => [`${h}시`, n, `${h}시대 · ${num(n)}명`, false]),
    [0, 6, 12, 18, 21],
    "최근 7일 들어온 시각 (한국 시각)",
  );

  // 누른 것 (7일 합)
  const tap = (name: string, keys: TallyKey[]): [string, number, string, string] => {
    const n = sum(last7, (d) => keys.reduce((a, k) => a + ev(d, k), 0));
    return [name, n, num(n), `${name}: 7일 ${num(n)}번`];
  };
  const taps = [
    tap("신간 매대", ["stand"]), tap("라운지 바", ["bar"]), tap("차 받기", ["tea"]), tap("소품 진열대", ["goods"]),
    tap("후원함", ["donate"]), tap("후원 링크", ["donatego"]), tap("광고 문의 화면", ["adask"]), tap("광고 클릭", ["adgo_stand", "adgo_bar", "adgo_goods"]),
    tap("큰 지도", ["map"]), tap("지도로 이동", ["mapgo"]), tap("홈 화면 안내", ["home"]), tap("홈 화면 설치", ["homeok"]), tap("앱으로 옴", ["app"]), tap("화면 오류", ["err"]),
  ].sort((a, b) => b[1] - a[1]);

  // 표
  const cum = cumulative(days, from);
  const cumAt = (date: string) => {
    // 기록이 없는 날은 그 전 날까지의 누적
    let bestC = NO_CUM;
    for (const [k, c] of cum) if (k <= date) bestC = c;
    return date < from ? NO_CUM : bestC;
  };
  const rows = back(60, false)
    .filter((d, i) => i < 14 || d.visits > 0)
    .map((d) => `<tr${d.date < from ? ` class="test"` : ""}>${COLS.map(([, f]) => `<td>${esc(String(f(d, cumAt(d.date), d.date < from)))}</td>`).join("")}</tr>`)
    .join("");
  const months = monthRows(real.length ? real : [emptyDay(today)], from)
    .map((r) => `<tr>${r.map((x) => `<td>${esc(String(x))}</td>`).join("")}</tr>`)
    .join("");
  const standLine = stand
    ? `신간 매대 목록(정보나루): ${new Date(stand.at + 9 * 3600_000).toISOString().slice(5, 16).replace("T", " ")} ${stand.ok ? "받음" : "실패"} · ${esc(stand.note)}`
    : `신간 매대 목록(정보나루): 아직 시도 전 (누가 매대를 열면 시도)`;
  const period = last7.length ? `${md(last7[last7.length - 1].date)} ~ ${md(today)}, ${last7.length}일` : "아직 없음";
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>휴앤서관 통계</title>
<style>
:root{--bg:#141a30;--card:#1a2342;--ink:#f6ecd6;--ink2:#aab3cf;--gold:#ffd98c;--bar:#c98f32;--track:#2c3150;--test:#6f7ba8;--grid:#26335c;--ok:#8fd19e;--no:#ff9a8a}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--ink);margin:0;padding:16px;line-height:1.5}
main{max-width:860px;margin:0 auto}h1{font-size:22px;color:var(--gold);margin:0 0 4px}h2{font-size:17px;color:var(--gold);margin:28px 0 4px}
h2+.m{margin-bottom:10px}p{margin:0}a{color:var(--gold)}.m{color:var(--ink2);font-size:13px}small{font-size:14px;color:var(--ink2);margin-left:3px;font-weight:400}
.links{display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 0 0;font-size:14px}
.opbox{background:var(--card);border-left:3px solid var(--ok);padding:10px 12px;margin:14px 0 0;font-size:14px}
.opbox button{margin-left:6px;padding:4px 10px;font-size:13px;background:transparent;color:var(--gold);border:1px solid var(--gold)}
ul{list-style:none;padding:0;margin:0}
.kpis,.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.tiles{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.kpi,.tile,.card{background:var(--card);padding:12px 14px;border-radius:6px}
.k-name{font-size:14px;color:var(--ink2)}.k-val{font-size:34px;font-weight:600;line-height:1.2;margin:2px 0 8px}
.t-val{font-size:26px;font-weight:600;line-height:1.25;margin:2px 0}
.meter{height:8px;background:var(--track);border-radius:4px;overflow:hidden}.meter i{display:block;height:100%;background:var(--bar);border-radius:4px}
.k-row{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:8px 0 6px}.k-goal{white-space:nowrap}.k-wait{margin:0 0 4px}
.pill{font-size:13px;font-weight:600;color:#141a30;padding:1px 8px;border-radius:10px;white-space:nowrap}.ok{background:var(--ok)}.no{background:var(--no)}.q{background:var(--ink2)}
.card{margin:0 0 10px}.card h3{font-size:15px;margin:0 0 8px;font-weight:600}.card h3 .m{font-weight:400}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px}
.hb-row{display:grid;grid-template-columns:7.2em 1fr 3.6em;gap:8px;align-items:center;padding:3px 0;font-size:14px}
.hb-name{color:var(--ink)}.hb-track{height:14px;position:relative}.hb-track i{display:block;height:100%;max-width:100%;background:var(--bar);border-radius:0 4px 4px 0}
.hb-val{text-align:right;font-variant-numeric:tabular-nums}
.cols-wrap{position:relative;padding-top:4px}.ymax{position:absolute;top:-14px;left:0;font-size:12px}
.cols{display:grid;gap:2px;height:120px;align-items:end;border-bottom:1px solid var(--test);border-top:1px solid var(--grid);margin-top:8px}
.col{height:100%;display:flex;align-items:flex-end;justify-content:center}.col i{display:block;width:100%;max-width:24px;background:var(--bar);border-radius:4px 4px 0 0}.col i.t{background:var(--test)}
.cols-x{display:grid;gap:2px;font-size:11px;color:var(--ink2);margin-top:3px}.cols-x span{white-space:nowrap;overflow:visible}
.legend{display:flex;gap:12px;font-size:12px;color:var(--ink2);margin:8px 0 0}.legend b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.wrap{overflow-x:auto;max-width:100%}table{border-collapse:collapse;font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums}
th,td{padding:4px 8px;border-bottom:1px solid var(--grid);text-align:right}th{color:var(--ink2);font-weight:normal;position:sticky;top:0;background:var(--bg)}
td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:var(--bg)}tr.test td{color:#7f88a6}
form{display:flex;gap:6px;flex-wrap:wrap;align-items:center}input{font:inherit;padding:6px;background:#0e1224;color:var(--ink);border:1px solid #3a4a7a;width:9em}
form button{font:inherit;padding:6px 14px;background:var(--gold);color:#141a30;border:0}.e{color:var(--ok);margin:0 0 6px}.sum{margin:8px 0 0}
</style>
<main>
<h1>휴앤서관 통계</h1>
<p class="m">한국 날짜 기준 · 이름 없이 숫자만 · 통계 시작일 <b>${from}</b>${testToday ? " (그 전 날은 시험 기간)" : ""}</p>
<p class="links"><a href="/feedback">의견함</a><a href="/feedback/stats.csv">CSV 내려받기</a><a href="/feedback/backup">백업 내려받기</a><a href="/feedback/restore">비상 복구</a><a href="/feedback/logout">나가기</a></p>
${nonce ? opBox(nonce) : ""}

<h2>오늘${testToday ? " (시험 기간)" : ""}</h2><p class="m">${today} 지금까지</p>
<ul class="tiles">${todayTiles}</ul>

<h2>핵심 가설</h2><p class="m">최근 7일 (${period}${testToday || last7.length < 7 ? ", 시작일부터" : ""}) · 후원·광고 문의는 14일 · 막대는 목표까지 온 만큼</p>
<ul class="kpis">${kpiCards(kpis(last7, back(14)))}</ul>

<h2>날마다 발걸음</h2><p class="m">최근 30일 · 가장 많은 날 ${md(best.date)} ${num(best.visits)}명 · 오늘 ${num(td.visits)}명</p>
<div class="card">${visitsChart}${anyTest ? `<p class="legend"><span><b style="background:var(--bar)"></b>발걸음</span><span><b style="background:var(--test)"></b>시험 기간 (통계 시작일 전)</span></p>` : ""}</div>

<h2>얼마나 머무나</h2><p class="m">최근 7일 들어온 사람 중 · 1분 안에 나간 사람 <b>${quick}</b></p>
<div class="card">${funnel}</div>

<h2>어디서 왔나</h2><p class="m">최근 7일 · 글별은 시작일부터 (링크 끝에 ?from=threads&amp;p=편 번호)</p>
<div class="two"><div class="card"><h3>유입 <span class="m">(0명인 곳은 뺌)</span></h3>${srcRows.length ? hbars(srcRows) : `<p class="m">아직 없어요.</p>`}</div>
<div class="card"><h3>기기</h3>${hbars(devRows, Math.max(1, phone + desk))}<h3 style="margin-top:14px">스레드 글별</h3>${postRows.length ? hbars(postRows) : `<p class="m">아직 글 번호(p)가 붙은 링크로 온 사람이 없어요.</p>`}</div></div>

<h2>들어온 시각</h2><p class="m">최근 7일 · 한국 시각 · 21시는 함께 읽는 시간</p>
<div class="card">${hourChart}</div>

<h2>누른 것</h2><p class="m">최근 7일 합 · 매대·바·소품 열람 수가 광고주에게 말할 노출 수예요</p>
<div class="card">${hbars(taps)}</div>

${totals(real, today, from)}

<h2>월별</h2><div class="wrap"><table><thead><tr>${MONTH_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${months}</tbody></table></div>
<h2>날짜별</h2><p class="m">최근 60일 · 흐린 줄은 시험 기간 · 전체는 CSV</p><div class="wrap"><table><thead><tr>${COLS.map(([h]) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>

<h2>후원 기록</h2>
${msg ? `<p class="e">${esc(msg)}</p>` : ""}
<form method="post" action="/feedback/stats"><input type="hidden" name="what" value="don"><input name="date" value="${today}" aria-label="날짜 (YYYY-MM-DD)" pattern="\\d{4}-\\d{2}-\\d{2}" required>
<input name="n" type="number" min="0" max="10000" placeholder="건수" aria-label="후원 건수" required>
<input name="won" type="number" min="0" max="100000000" placeholder="금액(원)" aria-label="후원 금액" required><button>저장</button></form>
<p class="m">카카오페이 송금 내역을 보고 그날의 건수와 합계를 적어요. 같은 날짜를 다시 적으면 바뀌어요.</p>

<h2>통계 시작일</h2>
<form method="post" action="/feedback/stats"><input type="hidden" name="what" value="from"><input name="from" value="${from}" aria-label="통계 시작일 (YYYY-MM-DD)" pattern="\\d{4}-\\d{2}-\\d{2}" required><button>바꾸기</button></form>
<p class="m">이 날 전은 시험 기간(운영자·자동 점검 방문이 섞여 있던 때)으로 보고 핵심 가설·누적·월별에서 빼요. 숫자는 지우지 않고 날짜별 표·CSV·백업에 남아요.</p>

<h2>읽는 법</h2>
<p class="m">발걸음: 열람실에 들어온 수(새로고침마다 하나, 다시 연결은 안 셈). 운영자 기기(위 표시)와 자동 점검 브라우저는 세지 않아요.
처음·다시: 그 기기 브라우저 기록으로 판단. 유입: 주소 뒤 ?from=threads → 앱 안 브라우저 → 이전 페이지 사이트 종류 순으로.
머문 시간·누른 것은 나갈 때 더해져서, 지금 머무는 사람 몫은 나간 뒤에 보여요. 혼자 보는 중(연결 안 됨)인 사람은 세지 않아요.</p>
<p class="m" style="margin-top:6px">${standLine}</p>
</main></html>`;
}
