// 신간 매대의 세 목록 (신간 · 베스트 · 스테디). 화면과 서버가 함께 쓰는 형식.
//
// 저작권 기준 (docs/PLAN.md "신간 매대"):
//  - 싣는 것: 제목 · 저자 · 출판사 · 출간 연도 → 사실 정보라 허락 없이 쓸 수 있다 (책 제목은 판례상 저작물이 아님)
//  - 싣지 않는 것: 표지 그림, 책 소개·서평·목차·본문, 작가 사진, 출판사 로고 (저작물·초상) / 운영자 소개글(보류)
//  - 순위 출처: 서점 판매 순위는 서점이 만든 데이터베이스라 옮기지 않는다.
//    대신 도서관 정보나루(국립중앙도서관)의 전국 공공도서관 인기대출도서 = 공공데이터, 이용 조건 "저작자표시"
//    → 출처를 밝히면 상업적 이용도 된다. 그래서 '베스트·스테디'는 판매가 아니라 도서관 대출 순위다 (화면에 그렇게 적는다).

export type StandTab = "new" | "best" | "steady";

export const STAND_TABS: { id: StandTab; label: string }[] = [
  { id: "new", label: "신간" },
  { id: "best", label: "베스트" },
  { id: "steady", label: "스테디" },
];

export interface StandBook {
  title: string;
  author: string;
  publisher: string;
  year: string;
}

export interface StandList {
  tab: StandTab;
  note: string; // 무엇을 센 목록인지 ("지난 30일 동안 전국 공공도서관에서 많이 빌린 책")
  books: StandBook[];
}

export interface StandData {
  at: number; // 받아 온 시각
  lists: StandList[];
}

/** 화면에 꼭 함께 적는 출처 (저작자표시 조건) */
export const STAND_SOURCE = {
  name: "도서관 정보나루 (국립중앙도서관)",
  url: "https://www.data4library.kr",
  what: "전국 공공도서관 인기대출도서",
  license: "공공데이터 · 저작자표시",
};

export const STAND_SIZE = 10; // 목록마다 몇 권

const clean = (v: unknown, max: number): string =>
  typeof v === "string" || typeof v === "number"
    ? String(v)
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";

/** 정보나루 응답의 책 한 권 → 사실 정보 네 가지만 (그 밖의 칸은 버린다) */
export function standBook(d: unknown): StandBook | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  const title = clean(o.bookname, 60);
  if (!title) return null;
  return {
    title,
    author: clean(o.authors, 40),
    publisher: clean(o.publisher, 30),
    year: clean(o.publication_year, 4).replace(/\D/g, ""),
  };
}

/** 정보나루 인기대출도서 응답에서 책 목록 꺼내기. docs 의 각 칸이 {doc: {...}} 이든 {...} 이든 받는다 */
export function loanDocs(json: unknown): Record<string, unknown>[] {
  const list = (json as { response?: { docs?: unknown } } | null)?.response?.docs;
  if (!Array.isArray(list)) return [];
  return list
    .map((d) => (d && typeof d === "object" && "doc" in d ? (d as { doc: unknown }).doc : d))
    .filter((d): d is Record<string, unknown> => !!d && typeof d === "object");
}
