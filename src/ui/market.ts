// 광고 칸과 신간 매대 목록을 그리는 DOM 조각 (시트에 넣는 것은 main.ts).
// 글자는 모두 textContent 로 넣는다 (광고 문구·도서 정보가 HTML 로 해석되지 않게).

import { activeAds, safeAdUrl, AD_EXAMPLES, type Ad, type AdSlot } from "../ads";
import { STAND_SOURCE, type StandBook, type StandData, type StandList, type StandTab } from "../shared/stand";

/** 주소 뒤 ?ads=sample → 예시 광고로 자리 점검 */
const SAMPLE = new URLSearchParams(location.search).get("ads") === "sample";
export const adsFor = (slot: AdSlot): Ad[] => activeAds(slot, new Date(), SAMPLE);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** 광고 한 칸: 맨 앞 '광고' 표시 → 광고주 → 이름(· 저자) → 한 줄 문구 → 보러 가기 */
export function adCard(ad: Ad, onGo?: (ad: Ad) => void): HTMLElement {
  const box = el("div", "ad");
  const head = el("p", "ad-head");
  head.append(el("span", "ad-tag", "광고"), document.createTextNode(ad.brand));
  const name = el("p", "ad-name", ad.name);
  if (ad.by) name.append(el("span", "meta", ` · ${ad.by}`));
  box.append(head, name);
  if (ad.line) box.append(el("p", "ad-line", ad.line));
  const href = safeAdUrl(ad.url);
  if (href) {
    const a = el("a", "ad-go", "보러 가기 ↗");
    a.href = href;
    a.target = "_blank";
    a.rel = "sponsored noopener noreferrer";
    if (onGo) a.addEventListener("click", () => onGo(ad));
    box.append(a);
  }
  return box;
}

/** 광고가 없는 자리의 '광고 예시' 한 칸: 이 자리에 광고가 이렇게 보인다는 것 (바깥 링크 없음).
    눌러도 아무 일이 없으면 고장처럼 보여서, 누르면 이 자리의 광고 문의로 간다 */
export function adExample(slot: AdSlot, onAsk: () => void): HTMLElement {
  const ex = AD_EXAMPLES[slot];
  const box = el("button", "ad ad-example");
  box.type = "button";
  box.addEventListener("click", onAsk);
  // 버튼 안이라 문단(p) 대신 span 을 줄마다 (button.ad-example > span 은 block)
  const head = el("span", "ad-head");
  head.append(el("span", "ad-tag", "광고 예시"), document.createTextNode(ex.brand));
  const name = el("span", "ad-name", ex.name);
  if (ex.by) name.append(el("span", "meta", ` · ${ex.by}`));
  box.append(head, name, el("span", "ad-line", ex.line), el("span", "fine ad-note", "광고를 내면 이 자리에 이렇게 보여요. 누르면 광고 문의"));
  return box;
}

/** 광고 자리 안내 한 줄 + [광고 문의] */
export function adInvite(text: string, onAsk: () => void): HTMLElement {
  const p = el("p", "ad-invite", `${text} `);
  const b = el("button", "link inline", "광고 문의");
  b.type = "button";
  b.addEventListener("click", onAsk);
  p.append(b);
  return p;
}

// ── 신간 매대 목록 (서버 /api/stand, 정보나루 공공데이터) ──

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** 서버가 준 목록을 한 번 더 확인 (모양이 다르면 버림) */
function checkStand(v: unknown): StandData | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { at?: unknown; lists?: unknown };
  if (typeof o.at !== "number" || !Array.isArray(o.lists)) return null;
  const lists: StandList[] = [];
  for (const l of o.lists as Record<string, unknown>[]) {
    if (!l || (l.tab !== "new" && l.tab !== "best" && l.tab !== "steady") || !Array.isArray(l.books)) continue;
    const books: StandBook[] = (l.books as Record<string, unknown>[])
      .filter((b) => b && typeof b.title === "string" && b.title)
      .slice(0, 20)
      .map((b) => ({ title: str(b.title, 60), author: str(b.author, 40), publisher: str(b.publisher, 30), year: str(b.year, 4) }));
    lists.push({ tab: l.tab, note: str(l.note, 80), books });
  }
  return lists.length ? { at: o.at, lists } : null;
}

let standCache: { at: number; data: StandData | null } | null = null;

/** 신간 매대 목록 (받아 온 것은 10분, 못 받았으면 30초 동안 기억) */
export async function loadStand(): Promise<StandData | null> {
  if (standCache && Date.now() - standCache.at < (standCache.data ? 10 * 60_000 : 30_000)) return standCache.data;
  let data: StandData | null = null;
  try {
    const r = await fetch("/api/stand");
    if (r.ok && r.headers.get("content-type")?.includes("json")) data = checkStand(((await r.json()) as { stand?: unknown }).stand);
  } catch {
    /* 혼자 모드·개발 서버: 목록 없음 */
  }
  standCache = { at: Date.now(), data };
  return data;
}

/** 한 탭의 목록: 무엇을 센 것인지 → 순위·제목·저자·출판사·연도 (누르는 것 없음: 사실 정보만 보여 줌) */
export function standList(data: StandData, tab: StandTab): HTMLElement {
  const wrap = el("div", "stand-panel");
  const list = data.lists.find((l) => l.tab === tab);
  if (list?.note) wrap.append(el("p", "soon", list.note));
  if (!list?.books.length) {
    wrap.append(el("p", "soon", "지금은 이 목록이 비어 있어요."));
    return wrap;
  }
  const ol = el("ol", "stand-list");
  list.books.forEach((b, i) => {
    const li = el("li");
    const info = el("span", "stand-book");
    info.append(el("span", "stand-title", b.title), el("span", "meta", [b.author, b.publisher, b.year].filter(Boolean).join(" · ")));
    li.append(el("span", "rank", String(i + 1)), info);
    ol.append(li);
  });
  wrap.append(ol);
  return wrap;
}

/** 출처 (저작자표시 조건이라 목록 아래 늘 적는다) */
export function standSource(data: StandData): HTMLElement {
  const d = new Date(data.at + 9 * 3600_000);
  const p = el("p", "fine stand-source", "출처: ");
  const a = el("a", "", STAND_SOURCE.name);
  a.href = STAND_SOURCE.url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  p.append(a, ` ${STAND_SOURCE.what} (${STAND_SOURCE.license}) · ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 받음. 판매 순위가 아니라 도서관 대출 순위예요.`);
  return p;
}
