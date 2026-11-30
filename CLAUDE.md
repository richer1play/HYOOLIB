# 휴앤서관 (hyoolib)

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
index.html              앱 (열람증 입장 → 열람실)
preview.html            픽셀 시안 보드 (개발 서버 전용, 배포 안 함)
src/main.ts             앱 시작점: 입장, 화면 누르기, 하단 독, 시트, 타이머 연결
src/art/pixel.ts        스프라이트 도구 (글자 격자 → 픽셀, sym() 좌우 대칭)
src/art/palette.ts      공용 색상표 — 새 색은 여기 먼저 추가
src/art/minimi.ts       미니미 (16x20, 머리 3종 × 자세 5종 × 걸음 3프레임, 꾸미기 Look)
src/art/icons.ts        상태 아이콘 (9x7) + 말풍선
src/art/room.ts         제1열람실 그림 (320x192), 좌석 16개, 소품 위치
src/game/world.ts       걸을 수 있는 곳, 좌석·소품 클릭 영역과 다가설 위치
src/game/path.ts        4px 격자 길찾기
src/game/avatar.ts      한 사람 (이동, 앉기, 상태, 말풍선)
src/game/scene.ts       깊이 정렬 그리기
src/game/view.ts        화면 배율·카메라 (휴대폰은 확대해서 따라감)
src/state/              자동 별명, 브라우저 저장, 집중 타이머, 종소리
src/ui/                 화면 UI 스타일, 글꼴(갈무리11 하나만)
scripts/screenshot.mjs  시안 보드 → shots/room.png, shots/sheet.png
scripts/app-shot.mjs    앱 자동 점검 (데스크톱·휴대폰) → shots/app-*.png
docs/                   기획·결정 기록 (PLAN.md), 그림 규칙 (STYLE.md)
```

## 명령

- `npm run dev` — 개발 서버 (앱: `/`, 시안 보드: `/preview.html`)
- `npm run check` — 타입 검사
- `npm run build` — 배포용 빌드 (`dist/`)
- `npm run shot` — 시안 스크린샷
- `npm run shot:app` — 입장 → 걷기 → 앉기 → 상태 → 타이머 → 신간 진열대까지 자동으로 눌러 보고 스크린샷
- `npm run shot:live` — 같은 점검을 실제 사이트(https://hyoolib.richer1play.workers.dev)에서 (shots/live-*.png)

## 배포

- **Workers Builds 사용 중 (2026-11-30 연결).** Cloudflare 가 GitHub `main` 을 보고 있다가 푸시되면 `npm run build` → `npx wrangler deploy` 로 자동 배포한다. 설정은 `wrangler.jsonc` (Worker 이름 `hyoolib`).
- **`main` 에 푸시 = 바로 실제 서비스 반영.** 푸시 전에 `npm run check` 와 `npm run shot:app` 이 통과해야 한다.
- 이 작업 환경에는 Cloudflare API 토큰을 두지 않는다. 빌드 로그는 Cloudflare 대시보드에서 사용자가 확인한다.
- 실제 주소: https://hyoolib.richer1play.workers.dev — 푸시하고 1~2분 뒤 `npm run shot:live` 로 반영됐는지 확인한다 (화면의 `/assets/index-*.js` 이름이 로컬 `npm run build` 결과와 같으면 최신).

## 작업 규칙

- 그림은 외부 이미지 파일 대신 코드(글자 격자)로 그린다. docs/STYLE.md 를 따른다.
- 그림을 고친 뒤에는 `npm run shot` 으로, 앱을 고친 뒤에는 `npm run shot:app` 으로 직접 확인하고 나서 완료라고 말한다.
- 앱 글꼴은 갈무리11 하나만 쓴다. 큰 글자는 12px 의 정수배(24, 36, 48px).
- 사용자와는 한국어로 소통한다.
