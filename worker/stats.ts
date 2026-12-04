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

/** 처음 기록부터 그날까지의 합 (날짜별 표·CSV 의 '누적' 칸) */
interface Cum {
  visits: number;
  fresh: number;
  minutes: number;
  donN: number;
  donWon: number;
}

/** days(어떤 순서든) → 날짜별 누적. 날짜 순으로 더해 간다 */
function cumulative(days: DayStats[]): Map<string, Cum> {
  const out = new Map<string, Cum>();
  const c: Cum = { visits: 0, fresh: 0, minutes: 0, donN: 0, donWon: 0 };
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    c.visits += d.visits;
    c.fresh += d.fresh;
    c.minutes += d.minutes;
    c.donN += d.don?.n ?? 0;
    c.donWon += d.don?.won ?? 0;
    out.set(d.date, { ...c });
  }
  return out;
}

const NO_CUM: Cum = { visits: 0, fresh: 0, minutes: 0, donN: 0, donWon: 0 };

const COLS: [string, (d: DayStats, c: Cum) => string | number][] = [
  ["날짜", (d) => d.date],
  ["발걸음", (d) => d.visits],
  ["누적 발걸음", (_, c) => c.visits],
  ["누적 처음", (_, c) => c.fresh],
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

/** 월별 합 (오래 쌓인 숫자를 한눈에). days: 아무 순서 → 최근 달부터 */
function monthRows(days: DayStats[]) {
  const by = new Map<string, DayStats[]>();
  for (const d of days) by.set(d.date.slice(0, 7), [...(by.get(d.date.slice(0, 7)) ?? []), d]);
  const cum = cumulative(days);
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

/** 처음부터 지금까지 한 줄 요약 */
function totalsLine(days: DayStats[], today: string): string {
  const used = days.filter((d) => d.visits > 0 || d.don);
  const first = used.reduce((a, d) => (d.date < a ? d.date : a), today);
  const span = Math.round((new Date(today + "T00:00:00Z").getTime() - new Date(first + "T00:00:00Z").getTime()) / 86_400_000) + 1;
  const visits = sum(days, (d) => d.visits);
  const known = sum(days, (d) => d.fresh + d.back);
  const top = days.reduce((a, d) => (d.peak > a.peak ? d : a), emptyDay(today));
  const items = [
    `발걸음 <b>${visits.toLocaleString("ko-KR")}</b> (연 날 하루 평균 ${Math.round(visits / (days.filter((d) => d.visits > 0).length || 1))})`,
    `처음 온 기기 ${sum(days, (d) => d.fresh).toLocaleString("ko-KR")} · 다시 온 비율 ${pct(sum(days, (d) => d.back), known)} · 단골 발걸음 ${sum(days, (d) => d.loyal)}`,
    `머문 시간 합 ${(sum(days, (d) => d.minutes) / 60).toFixed(1)}시간 (한 번 평균 ${visits ? (sum(days, (d) => d.minutes) / visits).toFixed(1) : 0}분)`,
    `동시 최고 ${top.peak}명${top.peak ? ` (${top.date})` : ""}`,
    `후원 ${sum(days, (d) => d.don?.n ?? 0)}건 · ${sum(days, (d) => d.don?.won ?? 0).toLocaleString("ko-KR")}원 · 광고 문의 ${sum(days, (d) => d.adask)}건 · 의견 ${sum(days, (d) => d.fb)}건 · 필사 ${sum(days, (d) => d.lines).toLocaleString("ko-KR")}줄`,
  ];
  return `<h2>처음부터 누적 (${first} ~ ${today}, ${span}일)</h2><ul><li>${items.map((x) => `<p>${x}</p>`).join("")}</li></ul>`;
}

/** 날짜별 CSV: 처음 기록부터 오늘까지 전부 (최근 날짜부터), 누적 칸 포함 */
export function statsCsv(days: DayStats[]): string {
  const cell = (v: string | number) => (typeof v === "number" ? String(Math.round(v * 10) / 10) : `"${v.replace(/"/g, '""')}"`);
  const cum = cumulative(days);
  return "﻿" + [COLS.map(([h]) => cell(h)).join(","), ...days.map((d) => COLS.map(([, f]) => cell(f(d, cum.get(d.date) ?? NO_CUM))).join(","))].join("\r\n");
}

export interface StandStatus {
  at: number;
  ok: boolean;
  note: string;
}

export function statsPage(days: DayStats[], today: string, stand: StandStatus | null, msg = ""): string {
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
  const cum = cumulative(days);
  const cumAt = (date: string) => {
    // 기록이 없는 날은 그 전 날까지의 누적
    let best = NO_CUM;
    for (const [k, c] of cum) if (k <= date) best = c;
    return best;
  };
  const rows = back(60)
    .filter((d, i) => i < 14 || d.visits > 0)
    .map((d) => `<tr>${COLS.map(([, f]) => `<td>${esc(String(f(d, cumAt(d.date))))}</td>`).join("")}</tr>`)
    .join("");
  const months = monthRows(days)
    .map((r) => `<tr>${r.map((x) => `<td>${esc(String(x))}</td>`).join("")}</tr>`)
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
form{display:flex;gap:6px;flex-wrap:wrap;align-items:center;max-width:760px}input{font:inherit;padding:6px;background:#0e1224;color:#f6ecd6;border:1px solid #3a4a7a;width:9em}
button{font:inherit;padding:6px 14px;background:#ffd98c;color:#141a30;border:0}.e{color:#8fd19e}</style>
<h1>휴앤서관 통계</h1><p class="m">한국 날짜 기준 · 이름 없이 숫자만 · 날짜별 숫자는 지우지 않고 계속 쌓여요 (CSV·백업은 처음부터 전부) · <a href="/feedback">의견함</a> · <a href="/feedback/stats.csv">CSV 내려받기</a> · <a href="/feedback/backup">백업 내려받기</a> · <a href="/feedback/restore">비상 복구</a> · <a href="/feedback/logout">나가기</a></p>
${standLine}
<h2>핵심 가설 (최근 7일, 후원·광고 문의는 14일)</h2><ul>${cards}</ul>
${totalsLine(days, today)}
<h2>월별</h2><div class="wrap"><table><thead><tr>${MONTH_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${months}</tbody></table></div>
<h2>날짜별 (최근 60일, 전체는 CSV)</h2><div class="wrap"><table><thead><tr>${COLS.map(([h]) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
<p class="m">발걸음: 열람실에 들어온 수(새로고침마다 하나, 다시 연결은 안 셈). 처음·다시: 그 기기 브라우저 기록으로 판단.
유입: 주소 뒤 ?from=threads 같은 표시 → 앱 안 브라우저 → 이전 페이지 사이트 종류 순으로. 혼자 보는 중(연결 안 됨)인 사람은 세지 않아요.</p>
<h2>후원 기록</h2>
${msg ? `<p class="e">${esc(msg)}</p>` : ""}
<form method="post" action="/feedback/stats"><input name="date" value="${today}" aria-label="날짜 (YYYY-MM-DD)" pattern="\\d{4}-\\d{2}-\\d{2}" required>
<input name="n" type="number" min="0" max="10000" placeholder="건수" aria-label="후원 건수" required>
<input name="won" type="number" min="0" max="100000000" placeholder="금액(원)" aria-label="후원 금액" required><button>저장</button></form>
<p class="m">카카오페이 송금 내역을 보고 그날의 건수와 합계를 적어요. 같은 날짜를 다시 적으면 바뀌어요.</p></html>`;
}
