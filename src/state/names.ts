// 자동 별명: "형용사 + 명사". 로그인 없이 들어와도 이름이 하나 생긴다.

const ADJ = [
  "조용한", "포근한", "졸린", "작은", "느긋한", "다정한", "수줍은", "반짝이는",
  "따뜻한", "몽글몽글한", "나른한", "사각사각", "말랑한", "새벽의", "늦잠 잔", "차분한",
];

const NOUN = [
  "책갈피", "연필", "부엉이", "책벌레", "고양이", "찻잔", "책장", "별빛",
  "도토리", "구름", "촛불", "페이지", "만년필", "지우개", "안경", "솔방울",
];

export function randomNickname(): string {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)];
  const n = NOUN[Math.floor(Math.random() * NOUN.length)];
  return `${a} ${n}`;
}
