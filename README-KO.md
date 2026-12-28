# Stockfolio v51 — 국내·미국 관심종목 실시간 분석 및 매매 의사결정 대시보드

## 주요 개선 내역 (v50 → v51)
- **실시간 일봉 자동 동기화 (`/api/bars`)**: 저장 일봉과 현재 시세의 날짜가 벌어져도 네이버 차트 API에서 최신 완료 일봉을 자동 보충해 추세점수·주가위치·손익비(60일선/10일저가/고점/ATR)·과열조정 이력이 끊김 없이 실시간 반영됩니다.
- **실시간 시세 컨트롤 및 시간외 시세**: `지금 갱신` 버튼, KST 갱신 시각, 자동 갱신 주기(`30초` / `1분` / `끄기`), 프리/애프터마켓·야간·NXT 시간외 시세 보조 표시, 시세 카드 클릭 시 즉시 종목 선택.
- **관심종목 표 & 필터 강화**: 표에 `현재가(등락률·시간외)` 컬럼 추가 및 등락률 정렬 지원, `매수 관심` 전용 필터 탭 추가.
- **상세 분석 탭 및 고정 헤더**: 선택 종목 요약 고정 바와 `매매·차트` / `기업·종합분석` / `재무·KPI` / `전체 보기` 탭으로 손익비 계산기와 차트를 한 화면에서 바로 비교.
- **손익비 계산기 실전 강화**: 종목별 진입가·목표가·손절가 `localStorage` 자동 저장(새로고침 유지), 투자 예산·1회 허용 손실(%) 기반 **권장 매수 수량·필요 매수금·예상 수익/손실 계산기** 추가.
- **종목명 자동완성 검색 & ETF 지원 (`/api/search`, `/api/company`)**: 종목명("삼성전자", "엔비디아") 검색으로 바로 추가 가능하며 국내·미국 ETF(`QQQ`, `069500` 등)와 NYSE 무접미사 티커(`CRM` 등)도 정상 지원.
- **차트 버그 수정**: 국내 고가 종목 Y축 소수점(`.00`) 제거 및 우측 여백 확보로 겹침 해결, 일봉 60개 미만 신규 종목 크래시 방지.
- **독립 실행 서버 & Cloudflare Workers 배포 준비**: Node 22 내장 SQLite 로컬 서버(`scripts/dev.mjs`)와 Cloudflare D1용 `wrangler.jsonc` 포함.

## 로컬 실행 및 테스트
Node.js 22.13 이상에서 별도 패키지 설치 없이 바로 실행됩니다:

```bash
# 로컬 서버 실행 (http://127.0.0.1:8787)
npm run dev

# 프로덕션 번들 빌드 (dist/server/index.js)
npm run build

# 전체 테스트 실행 (11개 테스트 스위트)
npm test
```

## Cloudflare Workers + D1 배포 시
1. `wrangler d1 create stockfolio-db` 실행 후 발급된 `database_id`를 `wrangler.jsonc`에 입력합니다.
2. `wrangler d1 migrations apply stockfolio-db --remote`로 `drizzle/` 마이그레이션을 적용합니다.
3. `npm run build` 후 `wrangler deploy`로 배포합니다.
4. 외부 공개 배포 시 `ALLOW_OPEN_ACCESS`를 `"0"`으로 설정하고 `AUTH_TOKEN` / `AUTOMATION_TOKEN`을 Wrangler Secret으로 등록하거나 Cloudflare Access로 보호하세요.
