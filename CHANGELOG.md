# Changelog

## 2026-12-06
- **기획 문서화 (`docs/GDD.md`, `docs/UI_UX_WIREFRAME.md`):**
  - 1인 1함선 육성, 중간 위험도 탈출(Extraction) 규칙, 오토배틀 + 4대 반자동 전술 개입, AI 봇 생태계, 3단계 성계(Tier 1~3), 정거장 공동 프로젝트 상세 설계
  - 눈이 편안한 딥스페이스 2D 픽셀 팔레트 및 HUD/정거장 도크 와이어프레임 작성
- **플레이 가능한 2D 픽셀 웹 프로토타입 구현 (`driftwood-sector`):**
  - 프로시저럴 2D 픽셀 아트 스프라이트 엔진(`src/sprites.js`) 및 저채도 성운/레이더 렌더러(`src/renderer.js`)
  - 자율 AI 봇(광부·용병·수리·상단·해적·워프 방해함·보스)과 실시간 우주 시뮬레이션(`src/simulation.js`)
  - 4종 선체, 4개 슬롯 모듈 상점, 정거장 도크 정산/수리, 공동 프로젝트 Lv.1~4, `localStorage` 자동 저장(`src/ui.js`, `src/data.js`)
  - 코지 Web Audio 효과음 및 브라우저 탭 알림(`src/audio.js`, `src/main.js`)
  - 무의존성 로컬 웹 서버(`server.js`) 구성
