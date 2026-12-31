# JenBiz Tracker

<p align="center">
  <img src="icons/icon-192.png" width="96" height="96" alt="JenBiz">
</p>

<p align="center">
  <strong>소상공인을 위한 수입 · 지출 · 순이익 트래커 (모바일 퍼스트 PWA)</strong><br>
  A mobile-first income / expense / profit tracker PWA.
</p>

<p align="center">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-10b981">
  <img alt="No build step" src="https://img.shields.io/badge/build-none%20(zero--dependency)-blue">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-lightgrey">
</p>

> ⚠️ **데모 데이터 안내** — 이 저장소의 모든 금액은 화면 확인용 가짜 데이터입니다.
> 서버, 로그인, 결제, 실제 재무 데이터 저장/전송 기능은 포함되어 있지 않습니다.
> 모든 금액은 데모용 가짜 데이터입니다. (No backend, no real financial data.)

---

## 미리보기 · Screenshots

| Home | Income | Expense | Monthly | Yearly | Settings |
|---|---|---|---|---|---|
| ![home](docs/screenshots/home.png) | ![income](docs/screenshots/income.png) | ![expense](docs/screenshots/expense.png) | ![monthly](docs/screenshots/monthly.png) | ![yearly](docs/screenshots/yearly.png) | ![settings](docs/screenshots/settings.png) |

---

## 주요 기능 · Features

- **5개 화면**: Home / Income / Expense / Monthly / Yearly — 하단 탭으로 전환
- **Home**: 오늘의 수입·지출·순이익, 이번 주 일별 수입, 주간 요약, 월간 성과, 결제수단별·카테고리별 막대 그래프
- **Income**: Cash / Venmo / Zelle / Check 4가지 결제수단별 금액 입력 (모달 + 자동 합계)
- **Expense**: Fixed Expenses / Materials / Gas & Fuel / Meals / Supplies / Other 6개 카테고리별 입력 + 메모
- **Monthly**: 월간 합계, 최근 거래 12일, 요일별 평균 순이익 분석, 월 이동
- **Yearly**: 연간 합계, 월별 비교 차트, 최고의 달, 결제수단별/카테고리별 연간 집계, 연도 이동
- **Settings**: 앱 버전 표시 + 업데이트 시각을 미국 동부 시간(필라델피아 기준)으로 표시
- **업데이트 안내**: 버전 업데이트 후 첫 실행 시 홈 화면 상단에 '업데이트되었습니다' 배너
- **PWA**: 설치 가능(standalone), 오프라인 동작(Service Worker 캐시), 홈 화면 아이콘, 앱 바로가기
- **반응형**: 모바일 우선, 데스크톱에서는 480px 폭의 앱 카드로 중앙 정렬

## 기술 스택 · Tech stack

| 항목 | 내용 |
|---|---|
| 마크업 | `index.html` (시맨틱 HTML5) |
| 스타일 | `styles.css` — 순수 CSS, CSS 변수 기반 디자인 토큰, 미디어쿼리 |
| 스크립트 | `app.js` — 프레임워크 없는 Vanilla JS (ES5 스타일 함수 + 템플릿 문자열) |
| PWA | `manifest.webmanifest` + `service-worker.js` |
| 빌드 도구 | **없음** (zero dependency, no bundler, no npm install) |
| 배포 | GitHub Pages (정적 호스팅) — 저장소만 올리면 바로 동작 |

## 폴더 구조 · Project structure

```
jenbiz-tracker/
├── index.html                 # 화면 마크업 (5개 스크린 + 모달)
├── styles.css                 # 디자인 토큰 및 전체 스타일
├── app.js                     # 화면 전환, 데모 데이터, 렌더링 로직
├── manifest.webmanifest       # PWA 매니페스트 (이름, 아이콘, 바로가기)
├── service-worker.js          # 오프라인 캐시 (앱 셸 프리캐시)
├── icons/
│   ├── icon-192.png           # PWA 아이콘 192px
│   ├── icon-512.png           # PWA 아이콘 512px
│   ├── icon-512-maskable.png  # 안드로이드 마스커블 아이콘
│   ├── apple-touch-icon.png   # iOS 홈 화면 아이콘 180px
│   ├── favicon.png            # 브라우저 탭 아이콘 32px
│   └── og-image.png           # 소셜 미리보기 카드 (1200×630)
├── docs/
│   └── screenshots/           # README용 화면 캡처
└── .github/workflows/deploy.yml  # GitHub Pages 자동 배포
```

## 로컬에서 실행 · Run locally

Service Worker와 `manifest.webmanifest`는 `file://`에서 동작하지 않습니다.
반드시 로컬 서버로 열어주세요. (Service Worker needs HTTP(S); do not open the file directly.)

```bash
# 1) 저장소 클론
git clone https://github.com/<your-username>/jenbiz-tracker.git
cd jenbiz-tracker

# 2) 아무 정적 서버나 실행
python3 -m http.server 8000
#   또는  npx serve .
#   또는  VS Code Live Server 확장

# 3) 브라우저에서 접속
open http://localhost:8000
```

## GitHub에 올리기 · Publish to GitHub

```bash
cd jenbiz-tracker
git init                     # 이미 초기화되어 있으면 생략
git add .
git commit -m "feat: JenBiz Tracker PWA"
git branch -M main
git remote add origin https://github.com/<your-username>/jenbiz-tracker.git
git push -u origin main
```

### GitHub Pages로 배포하기

1. 저장소 → **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 변경
2. `main` 브랜치에 푸시하면 `.github/workflows/deploy.yml` 이 자동으로 배포합니다.
3. 배포 주소: `https://<your-username>.github.io/jenbiz-tracker/`

> 모든 경로가 **상대 경로**(`./styles.css`, `./icons/...`)라서 하위 경로 배포에서도 그대로 동작합니다.
> Service Worker는 HTTPS(또는 localhost)에서만 등록됩니다.

## 커스터마이징 · Customize

| 바꾸고 싶은 것 | 위치 |
|---|---|
| 브랜드 색상, 라운드 값 | `styles.css` 최상단 `:root` 변수 |
| 앱 버전 / 업데이트 시각 | `version.js` (출하마다 갱신) |
| 결제수단 목록 | `app.js` → `PAYMENT_METHODS` |
| 지출 카테고리 | `app.js` → `EXPENSE_CATEGORIES` |
| 데모 수치 | `app.js` → `demoWeek`, `demoMonth`, `demoMonthlyData`, `demoYearlyData` |
| 앱 이름 / 아이콘 / 바로가기 | `manifest.webmanifest`, `icons/` |
| 캐시 갱신 | `service-worker.js` → `CACHE_VERSION` 값 변경 |

> `styles.css`나 `app.js`를 수정한 뒤에는 `CACHE_VERSION`(`service-worker.js`)과 `version.js`의 버전·시각을 함께 올려야 설치된 앱에 반영됩니다.

## 버전 · Version

| 버전 | 내용 |
|---|---|
| **v1.1.0** | Settings 화면(앱 버전 + 업데이트 시각), 첫 실행 업데이트 배너, 5개 스크린 → 6개 스크린 |
| v1.0.0 | 최초 릴리즈 — 모바일 우선 PWA 데모 |

## 실제 데이터 저장으로 확장하려면 · Roadmap

현재는 "디자인 미리보기" 상태입니다. 실제 앱으로 만들려면 아래 순서를 권장합니다.

1. **저장소 계층 추가**: `IndexedDB`(로컬) 또는 `localStorage` → 기록 CRUD 함수 분리
2. **상태 관리 정리**: `state` 객체를 단일 소스로 두고 `render*()` 함수만 다시 호출
3. **백엔드 연결(선택)**: Firebase / Supabase / Google Sheets API 중 하나
4. **인증**: 소상공인 1인 사용 기준이면 기기 로컬 + 백업 내보내기(JSON/CSV)로 충분한 경우가 많습니다
5. **데이터 내보내기**: 회계사 전달용 CSV/PDF 리포트

- [ ] IndexedDB 기반 실제 저장
- [ ] CSV / JSON 내보내기
- [ ] 다크 모드
- [ ] 다국어(ko/en) UI 토글
- [ ] 예산 대비 실적 알림

## 접근성 · Accessibility

- 모든 입력 필드에 `<label>` 연결, 모달은 오버레이 클릭으로 닫기
- 색상만으로 정보를 전달하지 않도록 금액 텍스트를 항상 함께 표시
- 터치 영역은 하단 탭 기준 최소 44px 확보

## 라이선스 · License

[MIT](LICENSE) © JenBiz

## 고지 · Disclaimer

이 프로젝트는 UI/UX 데모입니다. 표시되는 모든 수치는 임의의 가짜 데이터이며,
회계·세무 자문이 아닙니다. 실제 재무 데이터를 입력하기 전에 저장·백업 방식을 먼저 구현하세요.
