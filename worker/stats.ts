// 운영자 통계: 날짜별 숫자(이름 없이)와 핵심 가설 판정. 안내 데스크(Lobby)가 날짜마다 한 칸(d:YYYY-MM-DD)씩 영구 보관한다.
//
// 핵심 가설 (docs/PLAN.md "12단계: 측정")
//  H1 수요   하루 발걸음 7일 평균 ≥ 500
//  H2 체류   한 번 올 때 평균 머문 시간 ≥ 15분 (30분 넘게 머문 비율도 봄)
//  재방문    다시 온 사람 비율 ≥ 20%
//  H3 후원   (기록한 후원 건수 ÷ 발걸음) ≥ 0.3%
//  H4·H5 광고 광고 자리 열람 수(광고주에게 말할 숫자), 광고 문의 ≥ 1건(2주)

import { SOURCES, TALLY_KEYS, type Source, type TallyKey, type VisitInfo } from "../src/shared/protocol";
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
}

export const emptyDay = (date: string): DayStats => ({
  date, visits: 0, lines: 0, peak: 0, fresh: 0, back: 0, back1: 0, back7: 0, loyal: 0, phone: 0, desk: 0, src: {}, minutes: 0, ev: {}, fb: 0, adask: 0,
});

/** 예전 형식({date, visits, lines})도 받아서 빈칸을 채운다 */
export const fillDay = (d: Partial<DayStats> & { date: string }): DayStats => ({ ...emptyDay(d.date), ...d });

export function addVisit(d: DayStats, v?: VisitInfo) {
  d.visits++;
  if (!v) return;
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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(a / b < 0.01 ? 2 : 0)}%` : "–");
const ev = (d: DayStats, k: TallyKey) => d.ev[k] ?? 0;
const sum = (days: DayStats[], f: (d: DayStats) => number) => days.reduce((a, d) => a + f(d), 0);

const SRC_NAME: Record<Source, string> = {
  threads: "스레드", instagram: "인스타", kakao: "카카오톡", naver: "네이버", google: "구글", x: "X", direct: "바로·모름", other: "그 밖",
};

interface Verdict {
  name: string;
  value: string;
  rule: string;
  pass: boolean | null; // null = 아직 모름
  note?: string;
}

function verdicts(last7: DayStats[], last14: DayStats[]): Verdict[] {
  const days = last7.filter((d) => d.visits > 0).length || 1;
  const visits7 = sum(last7, (d) => d.visits);
  const visits14 = sum(last14, (d) => d.visits);
  const avgVisits = visits7 / days;
  const mins = sum(last7, (d) => d.minutes);
  const avgMin = visits7 ? mins / visits7 : 0;
  const back = sum(last7, (d) => d.back);
  const known = sum(last7, (d) => d.fresh + d.back);
  const donN = sum(last14, (d) => d.don?.n ?? 0);
  const donWon = sum(last14, (d) => d.don?.won ?? 0);
  const adask = sum(last14, (d) => d.adask);
  const views = (k: TallyKey) => Math.round(sum(last7, (d) => ev(d, k)) / days);
  const enough = visits7 >= 30; // 너무 적으면 판정 보류
  return [
    { name: "H1 수요 (하루 방문)", value: `${Math.round(avgVisits)}명/일`, rule: "7일 평균 500명 이상", pass: visits7 ? avgVisits >= 500 : null },
    {
      name: "H2 체류 (머문 시간)",
      value: `평균 ${avgMin.toFixed(1)}분 · 30분 넘게 ${pct(sum(last7, (d) => ev(d, "stay30")), visits7)}`,
      rule: "한 번 올 때 평균 15분 이상",
      pass: enough ? avgMin >= 15 : null,
      note: "머무는 중인 사람의 시간은 나갈 때 더해져요",
    },
    {
      name: "재방문",
      value: `${pct(back, known)} (어제도 온 사람 ${pct(sum(last7, (d) => d.back1), known)}, 단골 ${sum(last7, (d) => d.loyal)}명)`,
      rule: "다시 온 사람 20% 이상",
      pass: enough && known ? back / known >= 0.2 : null,
    },
    {
      name: "H3 후원",
      value: `${donN}건 · ${donWon.toLocaleString("ko-KR")}원 / 방문 ${visits14} = ${pct(donN, visits14)} (화면 ${sum(last14, (d) => ev(d, "donate"))}회 → 링크 ${sum(last14, (d) => ev(d, "donatego"))}회)`,
      rule: "14일 후원 건수 ÷ 방문 0.3% 이상",
      pass: visits14 >= 300 ? donN / visits14 >= 0.003 : null,
      note: "후원 건수·금액은 아래 '후원 기록'에 카카오페이를 보고 적어 주세요",
    },
    {
      name: "H4·H5 광고",
      value: `하루 열람: 신간 매대 ${views("stand")} · 라운지 바 ${views("bar")} · 소품 진열대 ${views("goods")} / 광고 문의 ${adask}건 (14일) · 광고 클릭 ${sum(last14, (d) => ev(d, "adgo_stand") + ev(d, "adgo_bar") + ev(d, "adgo_goods"))}`,
      rule: "14일 안에 광고 문의 1건 이상",
      pass: adask >= 1 ? true : visits14 >= 300 ? false : null,
      note: "열람 수가 광고주에게 말할 '하루 노출 수' 예요",
    },
  ];
}

const COLS: [string, (d: DayStats) => string | number][] = [
  ["날짜", (d) => d.date],
  ["발걸음", (d) => d.visits],
  ["처음", (d) => d.fresh],
  ["다시", (d) => d.back],
  ["어제도", (d) => d.back1],
  ["동시 최고", (d) => d.peak],
  ["평균 분", (d) => (d.visits ? Math.round((d.minutes / d.visits) * 10) / 10 : 0)],
  ["15분+", (d) => ev(d, "stay15")],
  ["30분+", (d) => ev(d, "stay30")],
  ["60분+", (d) => ev(d, "stay60")],
  ["휴대폰", (d) => d.phone],
  ["컴퓨터", (d) => d.desk],
  ...SOURCES.map((s) => [SRC_NAME[s], (d: DayStats) => d.src[s] ?? 0] as [string, (d: DayStats) => number]),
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
  ["화면 오류", (d) => ev(d, "err")],
  ["의견", (d) => d.fb],
  ["필사 줄", (d) => d.lines],
];

export function statsCsv(days: DayStats[]): string {
  const cell = (v: string | number) => (typeof v === "number" ? String(Math.round(v * 10) / 10) : `"${v.replace(/"/g, '""')}"`);
  return "﻿" + [COLS.map(([h]) => cell(h)).join(","), ...days.map((d) => COLS.map(([, f]) => cell(f(d))).join(","))].join("\r\n");
}

export interface StandStatus {
  at: number;
  ok: boolean;
  note: string;
}

export function statsPage(days: DayStats[], today: string, stand: StandStatus | null, msg = "", weekly = ""): string {
  // days: 최근 것부터
  const byDate = new Map(days.map((d) => [d.date, d]));
  const back = (n: number) => {
    const out: DayStats[] = [];
    const t = new Date(today + "T00:00:00Z").getTime();
    for (let i = 0; i < n; i++) {
      const k = new Date(t - i * 86_400_000).toISOString().slice(0, 10);
      out.push(byDate.get(k) ?? emptyDay(k));
    }
    return out;
  };
  const v = verdicts(back(7), back(14));
  const mark = (p: boolean | null) => (p === null ? `<span class="q">판정 보류</span>` : p ? `<span class="ok">통과</span>` : `<span class="no">미달</span>`);
  const cards = v
    .map((x) => `<li><p class="m">${esc(x.name)} · 기준: ${esc(x.rule)}</p><p>${mark(x.pass)} ${esc(x.value)}</p>${x.note ? `<p class="m">${esc(x.note)}</p>` : ""}</li>`)
    .join("");
  const rows = back(60)
    .filter((d, i) => i < 14 || d.visits > 0)
    .map((d) => `<tr>${COLS.map(([, f]) => `<td>${esc(String(f(d)))}</td>`).join("")}</tr>`)
    .join("");
  const standLine = stand
    ? `<p class="m">신간 매대 목록(정보나루): ${new Date(stand.at + 9 * 3600_000).toISOString().slice(5, 16).replace("T", " ")} ${stand.ok ? "받음" : "실패"} · ${esc(stand.note)}</p>`
    : `<p class="m">신간 매대 목록(정보나루): 아직 시도 전 (누가 매대를 열면 시도)</p>`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>휴앤서관 통계</title>
<style>body{font-family:system-ui,sans-serif;background:#141a30;color:#f6ecd6;margin:0;padding:16px;line-height:1.5}
h1{font-size:20px;color:#ffd98c;margin:0 0 4px}h2{font-size:16px;color:#ffd98c;margin:24px 0 8px}
ul{list-style:none;padding:0;margin:0;max-width:760px}li{background:#1a2342;margin:0 0 8px;padding:10px 12px}
.m{color:#aab3cf;font-size:13px;margin:0}p{margin:0}a{color:#ffd98c}
.ok{color:#141a30;background:#8fd19e;padding:0 6px}.no{color:#141a30;background:#ff9a8a;padding:0 6px}.q{color:#141a30;background:#aab3cf;padding:0 6px}
.wrap{overflow-x:auto;max-width:100%}table{border-collapse:collapse;font-size:13px;white-space:nowrap}
th,td{padding:4px 8px;border-bottom:1px solid #26335c;text-align:right}th{color:#aab3cf;font-weight:normal;position:sticky;top:0;background:#141a30}
td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:#141a30}
details{margin:0 0 8px}summary{cursor:pointer}
form{display:flex;gap:6px;flex-wrap:wrap;align-items:center;max-width:760px}input{font:inherit;padding:6px;background:#0e1224;color:#f6ecd6;border:1px solid #3a4a7a;width:9em}
button{font:inherit;padding:6px 14px;background:#ffd98c;color:#141a30;border:0}.e{color:#8fd19e}</style>
<h1>휴앤서관 통계</h1><p class="m">한국 날짜 기준 · 이름 없이 숫자만 · 날짜별 숫자는 계속 쌓여요 · <a href="/feedback">의견함</a> · <a href="/feedback/stats.csv">CSV 내려받기</a> · <a href="/feedback/backup">백업 내려받기</a> · <a href="/feedback/restore">비상 복구</a> · <a href="/feedback/logout">나가기</a></p>
${standLine}
<h2>주간 보고 (자동 분석·백업)</h2>${weekly}
<h2>핵심 가설 (최근 7일, 후원·광고 문의는 14일)</h2><ul>${cards}</ul>
<h2>날짜별</h2><div class="wrap"><table><thead><tr>${COLS.map(([h]) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
<p class="m">발걸음: 열람실에 들어온 수(새로고침마다 하나, 다시 연결은 안 셈). 처음·다시: 그 기기 브라우저 기록으로 판단.
유입: 주소 뒤 ?from=threads 같은 표시 → 앱 안 브라우저 → 이전 페이지 사이트 종류 순으로. 혼자 보는 중(연결 안 됨)인 사람은 세지 않아요.</p>
<h2>후원 기록</h2>
${msg ? `<p class="e">${esc(msg)}</p>` : ""}
<form method="post" action="/feedback/stats"><input name="date" value="${today}" aria-label="날짜 (YYYY-MM-DD)" pattern="\\d{4}-\\d{2}-\\d{2}" required>
<input name="n" type="number" min="0" max="10000" placeholder="건수" aria-label="후원 건수" required>
<input name="won" type="number" min="0" max="100000000" placeholder="금액(원)" aria-label="후원 금액" required><button>저장</button></form>
<p class="m">카카오페이 송금 내역을 보고 그날의 건수와 합계를 적어요. 같은 날짜를 다시 적으면 바뀌어요.</p></html>`;
}

// ── 주간 보고 (매주 월요일 오전 9시, Cloudflare 예약 실행 → Lobby.weekly) ──

const DAY_MS = 86_400_000;
/** 한국 날짜 "YYYY-MM-DD" */
export const kstDay = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
const shiftDay = (date: string, n: number) => new Date(new Date(date + "T00:00:00Z").getTime() + n * DAY_MS).toISOString().slice(0, 10);

export interface WeekSummary {
  visits: number;
  perDay: number;
  fresh: number;
  back: number;
  back1: number;
  loyal: number;
  avgMin: number;
  stay30: number;
  peak: number;
  phone: number;
  desk: number;
  src: { name: string; n: number }[]; // 많이 온 곳
  stand: number;
  bar: number;
  goods: number;
  donate: number;
  donatego: number;
  donN: number;
  donWon: number;
  adask: number;
  adClick: number;
  err: number;
  fb: number;
  lines: number;
}

export interface WeekReport {
  start: string;
  end: string;
  at: number;
  cur: WeekSummary;
  prev: WeekSummary;
  verdicts: Verdict[];
  notes: string[];
}

function weekSummary(days: DayStats[]): WeekSummary {
  const visits = sum(days, (d) => d.visits);
  const src = SOURCES.map((s) => ({ name: SRC_NAME[s], n: sum(days, (d) => d.src[s] ?? 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  return {
    visits,
    perDay: Math.round(visits / days.length),
    fresh: sum(days, (d) => d.fresh),
    back: sum(days, (d) => d.back),
    back1: sum(days, (d) => d.back1),
    loyal: sum(days, (d) => d.loyal),
    avgMin: visits ? Math.round((sum(days, (d) => d.minutes) / visits) * 10) / 10 : 0,
    stay30: sum(days, (d) => ev(d, "stay30")),
    peak: Math.max(0, ...days.map((d) => d.peak)),
    phone: sum(days, (d) => d.phone),
    desk: sum(days, (d) => d.desk),
    src,
    stand: sum(days, (d) => ev(d, "stand")),
    bar: sum(days, (d) => ev(d, "bar")),
    goods: sum(days, (d) => ev(d, "goods")),
    donate: sum(days, (d) => ev(d, "donate")),
    donatego: sum(days, (d) => ev(d, "donatego")),
    donN: sum(days, (d) => d.don?.n ?? 0),
    donWon: sum(days, (d) => d.don?.won ?? 0),
    adask: sum(days, (d) => d.adask),
    adClick: sum(days, (d) => ev(d, "adgo_stand") + ev(d, "adgo_bar") + ev(d, "adgo_goods")),
    err: sum(days, (d) => ev(d, "err")),
    fb: sum(days, (d) => d.fb),
    lines: sum(days, (d) => d.lines),
  };
}

const change = (a: number, b: number) => (b ? `${a >= b ? "▲" : "▼"} ${Math.abs(Math.round(((a - b) / b) * 100))}%` : a ? "새로" : "–");

/** 숫자를 읽고 짧은 해석·다음에 할 일 (규칙으로) */
function weekNotes(c: WeekSummary, p: WeekSummary, v: Verdict[]): string[] {
  const out: string[] = [];
  out.push(`발걸음 ${c.visits}명 (하루 평균 ${c.perDay}명), 지지난주보다 ${change(c.visits, p.visits)}.`);
  if (c.src.length) out.push(`가장 많이 온 곳: ${c.src.slice(0, 3).map((x) => `${x.name} ${pct(x.n, c.visits)}`).join(" · ")}.`);
  if (c.visits) {
    out.push(`한 번 올 때 평균 ${c.avgMin}분 머묾 (30분 넘게 ${pct(c.stay30, c.visits)}). 기준 15분 ${c.avgMin >= 15 ? "통과" : "미달"}.`);
    out.push(`다시 온 사람 ${pct(c.back, c.fresh + c.back)} (어제도 온 사람 ${c.back1}명, 단골 ${c.loyal}명). 휴대폰 ${pct(c.phone, c.phone + c.desk)}.`);
    out.push(`광고주에게 말할 하루 노출: 신간 매대 ${Math.round(c.stand / 7)}회 · 라운지 바 ${Math.round(c.bar / 7)}회 · 소품 진열대 ${Math.round(c.goods / 7)}회.`);
  }
  if (c.donate || c.donN) {
    out.push(`후원: 화면 ${c.donate}회 → 링크 ${c.donatego}회 → 기록된 후원 ${c.donN}건 ${c.donWon.toLocaleString("ko-KR")}원 (방문 대비 ${pct(c.donN, c.visits)}).`);
    if (c.donatego && !c.donN) out.push("후원 기록이 비어 있어요. 카카오페이 내역을 보고 통계 페이지 '후원 기록'에 적어 주세요.");
  }
  if (c.adask) out.push(`광고 문의 ${c.adask}건이 왔어요. 의견함에서 연락처를 확인하세요.`);
  if (c.visits && c.err / c.visits >= 0.02) out.push(`화면 오류가 방문의 ${pct(c.err, c.visits)} 에서 났어요. 확인이 필요해요.`);
  else if (c.err) out.push(`화면 오류 ${c.err}회 (드묾).`);
  if (c.peak >= 13) out.push(`동시 최고 ${c.peak}명: 한 관(16명)이 거의 찼던 때가 있어요.`);
  const pass = v.filter((x) => x.pass === true).length;
  const fail = v.filter((x) => x.pass === false).length;
  out.push(`가설 판정: 통과 ${pass} · 미달 ${fail} · 보류 ${v.length - pass - fail}.`);
  // 다음에 할 일 (하나만)
  const [h1, h2, back] = v;
  if (!c.visits) out.push("다음: 아직 방문이 없어요. 스레드 등에 ?from= 를 붙인 링크로 알려 보세요.");
  else if (h1.pass === false && back.pass === true) out.push("다음: 온 사람은 다시 와요. 알리기(새 글·영상)에 힘쓸 때예요.");
  else if (h2.pass === false) out.push("다음: 머무는 시간이 짧아요. 함께 읽는 시간·필사·음악처럼 오래 머물 장치를 점검해 보세요.");
  else if (back.pass === false) out.push("다음: 다시 오는 사람이 적어요. 도장·함께 읽는 시간 같은 '내일 또 올 이유'를 보강해 보세요.");
  return out;
}

export function makeWeekReport(byDate: Map<string, DayStats>, end: string, now: number): WeekReport {
  const range = (last: string) => Array.from({ length: 7 }, (_, i) => shiftDay(last, -i)).map((k) => byDate.get(k) ?? emptyDay(k));
  const curDays = range(end);
  const prevDays = range(shiftDay(end, -7));
  const cur = weekSummary(curDays);
  const prev = weekSummary(prevDays);
  const v = verdicts(curDays, [...curDays, ...prevDays]);
  return { start: shiftDay(end, -6), end, at: now, cur, prev, verdicts: v, notes: weekNotes(cur, prev, v) };
}

/** 메일용 글 */
export function weekReportText(r: WeekReport): string {
  const mark = (p: boolean | null) => (p === null ? "보류" : p ? "통과" : "미달");
  return [
    `휴앤서관 주간 보고 ${r.start} ~ ${r.end} (한국 날짜)`,
    "",
    ...r.notes.map((n) => `· ${n}`),
    "",
    "가설 판정",
    ...r.verdicts.map((x) => `· [${mark(x.pass)}] ${x.name}: ${x.value} (기준 ${x.rule})`),
  ].join("\n");
}

const ROWS: [string, (s: WeekSummary) => string | number][] = [
  ["발걸음", (s) => s.visits],
  ["하루 평균", (s) => s.perDay],
  ["처음 / 다시", (s) => `${s.fresh} / ${s.back}`],
  ["평균 머문 분", (s) => s.avgMin],
  ["30분 넘게", (s) => s.stay30],
  ["동시 최고", (s) => s.peak],
  ["신간 매대 · 바 · 진열대", (s) => `${s.stand} · ${s.bar} · ${s.goods}`],
  ["후원 화면 → 링크 → 기록", (s) => `${s.donate} → ${s.donatego} → ${s.donN}건`],
  ["광고 문의 · 클릭", (s) => `${s.adask} · ${s.adClick}`],
  ["화면 오류", (s) => s.err],
  ["의견", (s) => s.fb],
];

/** 통계 페이지의 주간 보고 칸 (최근 것은 펼쳐서, 나머지는 접어서) */
export function weekReportsHtml(reports: WeekReport[], backups: string[]): string {
  const now = `<form method="post" action="/feedback/weekly"><button>지난 7일 보고 지금 만들기</button></form>`;
  if (!reports.length) return `<p class="m">아직 주간 보고가 없어요. 매주 월요일 오전 9시(한국 시각)에 지난 7일을 정리해 여기에 쌓여요.</p><br>${now}`;
  const mark = (p: boolean | null) => (p === null ? `<span class="q">보류</span>` : p ? `<span class="ok">통과</span>` : `<span class="no">미달</span>`);
  const one = (r: WeekReport) => `
<ul>${r.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
<div class="wrap"><table><thead><tr><th>지난 7일</th><th>이번</th><th>지지난주</th></tr></thead><tbody>${ROWS.map(
    ([h, f]) => `<tr><td>${esc(h)}</td><td>${esc(String(f(r.cur)))}</td><td>${esc(String(f(r.prev)))}</td></tr>`,
  ).join("")}</tbody></table></div>
<p class="m">${r.verdicts.map((x) => `${mark(x.pass)} ${esc(x.name)}`).join(" &nbsp; ")}</p>${
    backups.includes(r.end) ? `<p class="m"><a href="/feedback/backup?week=${r.end}">이 주의 백업 내려받기 (JSON)</a></p>` : ""
  }`;
  const [latest, ...older] = reports;
  return `<p class="m">${latest.start} ~ ${latest.end} · 매주 월요일 오전 9시 자동</p>${one(latest)}${now}<br>${older
    .map((r) => `<details><summary class="m">${r.start} ~ ${r.end}</summary>${one(r)}</details>`)
    .join("")}`;
}
