// 휴앤서관 광고 자리. 계약한 광고를 ADS 에 한 줄씩 넣고 main 에 푸시하면 기간 동안 저절로 보이고, 끝나면 사라진다.
//
// 규칙 (docs/PLAN.md "광고"):
//  - 모든 광고는 맨 앞에 '광고' 라고 표시한다 (표시·광고법, 추천·보증 심사지침).
//  - 조용하게: 글자만. 그림·움직임·소리·팝업 없음. 그 자리를 누른 사람에게만 보인다.
//  - 글(이름·문구)은 광고주가 준 그대로, 계약서(또는 메일)에 "휴앤서관에 게시해도 된다" 는 허락을 받아 둔다.
//    책 광고라도 표지 그림·본문은 싣지 않는다 (출판사가 허락해도 글자만: 휴앤서관 그림 규칙).
//  - 주소는 https 만. 광고주 사이트는 새 창으로 열린다 (rel="sponsored").
//  - 광고가 없는 자리에는 '광고 예시' 한 칸(AD_EXAMPLES)이 보인다. 광고를 넣으면 그 자리의 예시는 저절로 사라진다.
//  - 문구 점검 (넣기 전에, 2026-12-03 법률 검토):
//    · 거짓·부풀린 말, 근거 없는 "최고·1위·유일" 은 싣지 않는다 (표시·광고법). 순위·수상은 출처가 있을 때만.
//    · 차·커피·디저트는 병을 고치거나 막는다는 말(숙면·면역·다이어트·해독 등 효능)을 싣지 않는다 (식품표시광고법 8조).
//    · 다른 회사 상표·캐릭터, 다른 책 표지·본문, 연예인 이름·사진은 쓰지 않는다 (상표·저작권·퍼블리시티).
//    · 술·담배·도박·대출·의약품·건강기능식품·성인 상품 광고는 받지 않는다 (조용한 도서관, 미성년자도 옴).
//    · 광고비를 받으면 사업자등록·세금 신고 대상이다 (운영자가 따로 챙김, docs/PLAN.md "법률 검토").

export type AdSlot = "stand" | "bar" | "goods";

export interface AdSlotInfo {
  name: string; // 광고 문의에서 고르는 이름
  where: string; // 어디에 보이는지
  what: string; // 어떤 광고가 어울리는지
  max: number; // 한꺼번에 보이는 수
}

export const AD_SLOTS: Record<AdSlot, AdSlotInfo> = {
  stand: { name: "신간 매대", where: "열람실 신간 매대를 누르면 목록 맨 위에", what: "출판사의 새 책", max: 2 },
  bar: { name: "라운지 바", where: "라운지 바의 '이달의 차' 로, 차를 받을 때 이름이 나와요", what: "차·커피·디저트 브랜드", max: 1 },
  goods: { name: "독서 소품", where: "라운지 소품 진열대를 누르면", what: "책갈피·키링·북커버·독서대 같은 소품", max: 4 },
};

export interface Ad {
  slot: AdSlot;
  brand: string; // 광고주 (출판사·업체 이름)
  name: string; // 책 제목 / 상품 이름 / 차 이름
  by?: string; // 책이면 저자
  line?: string; // 광고주가 준 한 줄 문구 (40자 안쪽)
  url: string; // https:// 로 시작하는 광고주 페이지
  from: string; // 시작일 "2026-12-01" (한국 날짜, 이날 0시부터)
  to: string; // 끝나는 날 "2026-12-31" (이날 자정까지)
}

/** 광고가 없는 자리에 보이는 '광고 예시' 한 칸 (이 자리에 광고가 이렇게 보인다는 것만. 링크·누른 수 없음) */
export interface AdExample {
  brand: string;
  name: string;
  by?: string;
  line: string;
}
export const AD_EXAMPLES: Record<AdSlot, AdExample> = {
  stand: { brand: "○○출판사", name: "새 책 제목", by: "지은이", line: "출판사가 보낸 한 줄 소개가 여기에 보여요." },
  bar: { brand: "○○찻집", name: "이달의 차 이름", line: "차를 받을 때 이 이름으로 한 잔을 받아요." },
  goods: { brand: "○○공방", name: "책갈피·키링 이름", line: "공방이 보낸 한 줄 소개가 여기에 보여요." },
};

/** 계약한 광고 (지금은 없음) */
export const ADS: Ad[] = [];

/** 화면 점검용 예시 (주소 뒤 ?ads=sample 일 때만. 실제 광고가 아님을 이름에 적어 둠) */
const SAMPLE_ADS: Ad[] = [
  { slot: "stand", brand: "예시 출판사", name: "예시 신간 제목", by: "예시 지은이", line: "광고 자리 점검용 예시예요.", url: "https://example.com/", from: "2000-01-01", to: "2999-12-31" },
  { slot: "bar", brand: "예시 찻집", name: "예시 보리차", line: "광고 자리 점검용 예시예요.", url: "https://example.com/", from: "2000-01-01", to: "2999-12-31" },
  { slot: "goods", brand: "예시 공방", name: "예시 책갈피", line: "광고 자리 점검용 예시예요.", url: "https://example.com/", from: "2000-01-01", to: "2999-12-31" },
  { slot: "goods", brand: "예시 소품점", name: "예시 키링", url: "https://example.com/", from: "2000-01-01", to: "2999-12-31" },
];

const kstDate = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** https 주소만 (그 밖이면 null) */
export function safeAdUrl(u: string): string | null {
  try {
    const url = new URL(u);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** 지금 보여 줄 광고 (기간 안, 자리별 최대 수까지) */
export function activeAds(slot: AdSlot, now = new Date(), sample = false): Ad[] {
  const today = kstDate(now);
  return (sample ? SAMPLE_ADS : ADS)
    .filter((a) => a.slot === slot && a.from <= today && today <= a.to && safeAdUrl(a.url))
    .slice(0, AD_SLOTS[slot].max);
}
