# 휴서관 (hyuseogwan)

미니미 캐릭터로 접속해 다른 사람들과 같은 공간에서 조용히 책을 읽고, 공부하고, 음악을 듣는 웹 가상 도서관.
참고 모델: 온라인 절 "산사" — 링크 하나로 입장, 로그인·설치·채팅 없음.

## 원칙 (모든 결정의 기준)

1. **단순함** — 개발 도구는 Claude Code 하나. 게임 엔진·프레임워크 없이 TypeScript + Canvas.
2. **무료** — 개발·운영·이용 모두 무료. 예외는 출시 직전 Suno Pro 1개월(음악 상업 이용권)뿐.
3. **조용함** — 채팅 없음. 소통은 손 흔들기·차 건네기 같은 무언의 표현만.
4. **가벼움** — 위치를 실시간 스트리밍하지 않는다. "어디로 간다 / 앉았다 / 상태 바뀜" 이벤트만 주고받는다.
5. **저작권** — 저작권이 살아있는 책 본문은 출판사 허락 없이 절대 싣지 않는다. 자세한 기준은 docs/PLAN.md.

## 구조

```
src/art/pixel.ts    스프라이트 도구 (글자 격자 → 픽셀, sym() 좌우 대칭)
src/art/palette.ts  공용 색상표 — 새 색은 여기 먼저 추가
src/art/minimi.ts   미니미 (16x20, 머리 3종 × 자세 4종, variant 로 색 교체)
src/art/icons.ts    상태 아이콘 (9x7) + 말풍선
src/art/room.ts     제1열람실 (320x192), 좌석 16개
src/preview.ts      픽셀 시안 보드 (index.html)
scripts/screenshot.mjs  시안을 shots/*.png 로 저장
docs/               기획·결정 기록 (PLAN.md), 그림 규칙 (STYLE.md)
```

## 명령

- `npm run dev` — 개발 서버
- `npm run check` — 타입 검사
- `npm run shot` — 시안 스크린샷 (shots/room.png, shots/sheet.png)

## 작업 규칙

- 그림은 외부 이미지 파일 대신 코드(글자 격자)로 그린다. docs/STYLE.md 를 따른다.
- 그림을 고친 뒤에는 `npm run shot` 으로 직접 확인하고 나서 완료라고 말한다.
- 사용자와는 한국어로 소통한다.
