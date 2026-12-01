// 서가 작품 목록 (저작권이 끝난 작품만). 본문은 public/books/<id>.json — scripts/fetch-books.py 로 받는다.
// 지금은 저작권이 가장 확실한 김소월 「진달래꽃」(1925, 작가 1934년 사망) 한 편만 둔다 (시험용).
// 서버는 이 목록의 id 만 "읽는 중" 으로 다른 사람에게 전한다.

import catalog from "./catalog.json";

export interface Book {
  id: string;
  title: string;
  author: string;
  life: string; // 작가 생몰년
  year: number; // 발표·출간 연도
  kind: "poem" | "story";
  from: string; // 실린 곳
  page: string; // 위키문헌 문서 이름
  winter?: boolean; // 겨울 추천
}

export const CATALOG = catalog as Book[];
export const CATALOG_IDS = new Set(CATALOG.map((b) => b.id));
export const bookById = (id: string | null | undefined) => CATALOG.find((b) => b.id === id);
