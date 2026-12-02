// 신간 매대 목록 받아 오기: 도서관 정보나루 인기대출도서 API (공공데이터, 이용 조건 "저작자표시").
// 하루 한 번, 두 번만 부른다 (지난 30일 · 최근 3년). 제목·저자·출판사·출간 연도만 남기고 나머지(표지 주소 등)는 버린다.
// 인증키는 비밀값 LIBRARY_KEY (Cloudflare 대시보드). 없으면 목록 없이 "준비 중" 으로 둔다.
// 교양 도서(ISBN 부가기호 0)만: 아동·학습참고서가 대출 순위 위쪽을 차지하지 않게.

import { loanDocs, standBook, STAND_SIZE, type StandBook, type StandData } from "../src/shared/stand";

export interface StandEnv {
  LIBRARY_KEY?: string;
  LIBRARY_API?: string; // 시험용 (기본: https://data4library.kr)
}

const DAY = 86_400_000;
const kstDay = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);

async function loanItems(api: string, key: string, startDt: string, endDt: string, pageSize: number) {
  const u = new URL("/api/loanItemSrch", api);
  for (const [k, v] of Object.entries({ authKey: key, startDt, endDt, addCode: "0", pageNo: "1", pageSize: String(pageSize), format: "json" })) {
    u.searchParams.set(k, v);
  }
  const r = await fetch(u, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`정보나루 HTTP ${r.status}`);
  const json = (await r.json()) as { response?: { error?: unknown } };
  // 인증키 승인 전·한도 초과 등은 200 으로 오면서 error 칸에 이유를 적어 준다 → 운영자 통계에 보이게
  if (json?.response?.error) throw new Error(`정보나루: ${String(json.response.error).slice(0, 120)}`);
  return loanDocs(json);
}

const books = (docs: Record<string, unknown>[]): StandBook[] => {
  const seen = new Set<string>();
  const out: StandBook[] = [];
  for (const d of docs) {
    const b = standBook(d);
    // 같은 책이 판·권만 달리해서 두 번 나오면 한 번만
    const k = b && `${b.title}|${b.author}`;
    if (!b || seen.has(k!)) continue;
    seen.add(k!);
    out.push(b);
    if (out.length >= STAND_SIZE) break;
  }
  return out;
};

export async function fetchStand(env: StandEnv, now = Date.now()): Promise<StandData | null> {
  if (!env.LIBRARY_KEY) return null;
  const api = env.LIBRARY_API || "https://data4library.kr";
  const end = kstDay(now - DAY); // 어제까지 (오늘 것은 아직 모이는 중)
  const [month, years] = await Promise.all([
    loanItems(api, env.LIBRARY_KEY, kstDay(now - 30 * DAY), end, 200),
    loanItems(api, env.LIBRARY_KEY, kstDay(now - 3 * 365 * DAY), end, 30).catch(() => []),
  ]);
  // 신간: 대략 반년 안에 나온 책 (출간 연도만 알 수 있어서 '그해 이후' 로 끊는다: 12월엔 올해, 3월엔 작년부터)
  const since = Number(kstDay(now - 183 * DAY).slice(0, 4));
  const fresh = month.filter((d) => Number(String(d.publication_year ?? "").slice(0, 4)) >= since);
  const data: StandData = {
    at: now,
    lists: [
      { tab: "new", note: `${since}년 이후 나온 책 중 지난 30일 동안 전국 공공도서관에서 많이 빌린 책`, books: books(fresh) },
      { tab: "best", note: "지난 30일 동안 전국 공공도서관에서 많이 빌린 책", books: books(month) },
      { tab: "steady", note: "최근 3년 동안 전국 공공도서관에서 많이 빌린 책", books: books(years) },
    ],
  };
  return data.lists.some((l) => l.books.length) ? data : null;
}
