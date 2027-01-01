# JenBiz Tracker

<p align="center">
  <img src="icons/icon-192.png" width="96" height="96" alt="JenBiz">
</p>

<p align="center">
  <strong>소상공인을 위한 수입 · 지출 · 순이익 트래커 (모바일 퍼스트 · 로컬 전용)</strong><br>
  A mobile-first income / expense / profit tracker PWA that never uploads your data.
</p>

<p align="center">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-10b981">
  <img alt="No build step" src="https://img.shields.io/badge/build-none%20(zero--dependency)-blue">
  <img alt="Privacy" src="https://img.shields.io/badge/privacy-local%20only-red">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-lightgrey">
</p>

> 🔒 **개인정보 안내** — 모든 데이터는 **이 기기(IndexedDB)에만** 저장됩니다.
> 서버로 전송되지 않고, 코드나 이 레포에는 실제 데이터가 포함되지 않습니다.
> 클라우드·요청 없이 컴퓨터/휴대폰 안에만 존재합니다.

---

## 미리보기 · Screenshots

| Home | Income | Expense | Monthly | Yearly | Settings |
|---|---|---|---|---|---|
| ![home](docs/screenshots/home.png) | ![income](docs/screenshots/income.png) | ![expense](docs/screenshots/expense.png) | ![monthly](docs/screenshots/monthly.png) | ![yearly](docs/screenshots/yearly.png) | ![settings](docs/screenshots/settings.png) |

---

## 주요 기능 · Features

- **6개 화면**: Home / Income / Expense / Monthly / Yearly / Settings
- **Home**: 오늘의 수입·지출·순이익, 일별 수입, 주간 요약, 월간 성과, 결제수단별·카테고리별 막대 그래프
- **Income**: Cash / Venmo / Zelle / Check 4가지 결제수단별 금액 입력 (모달 + 자동 합계)
- **Expense**: Fixed Expenses / Materials / Gas & Fuel / Meals / Supplies / Other 6개 카테고리별 입력 + 메모
- **Monthly**: 월간 합계, 최근 거래 12일, 요일별 평균 순이익 분석, 월 이동
- **Yearly**: 연간 합계, 월별 비교 차트, 최고의 달, 결제수단별/카테고리별 연간 집계, 연도 이동
- **Settings**: 앱 버전 + 업데이트 시각(미국 동부 시간), 데이터 현황, **CSV 가져오기/내보내기**, 데이터 삭제
- **PWA**: 설치 가능(standalone), 오프라인 동작(Service Worker), 홈 화면 아이콘, 앱 바로가기
- **개인정보**: IndexedDB 로컬 저장, 클라우드 전송 없음 — 데이터는 이 기기에서만 보관

## 기술 스택 · Tech stack

| 항목 | 내용 |
|---|---|
| 마크업 | `index.html` |
| 스타일 | `styles.css` — 순수 CSS, CSS 변수 기반 디자인 토큰 |
| 스크립트 | `app.js` (UI) + `db.js` (데이터 계층, IndexedDB) |
| PWA | `manifest.webmanifest` + `service-worker.js` |
| 빌드 도구 | **없음** (zero dependency, no bundler, no npm install) |
| 배포 | GitHub Pages (정적 호스팅) — 저장소만 올리면 바로 동작 |

## 폴더 구조 · Project structure

```
jenbiz-tracker/
├── index.html                 # 화면 마크업 (6개 스크린 + 모달)
├── styles.css                 # 디자인 토큰 및 전체 스타일
├── app.js                     # UI 렌더링 로직
├── db.js                      # IndexedDB 저장소 + CSV 가져오기/내보내기
├── version.js                 # 앱 버전 + 업데이트 시각
├── manifest.webmanifest       # PWA 매니페스트
├── service-worker.js          # 오프라인 캐시 (앱 셸 프리캐시)
├── icons/                     # 아이콘 & OG 카드
└── docs/screenshots/          # README용 화면 캡처
```

## 로컬에서 실행 · Run locally

Service Worker와 `manifest.webmanifest`는 `file://`에서 동작하지 않습니다.
반드시 로컬 서버로 열어주세요. (Service Worker needs HTTP(S); do not open the file directly.)

```bash
git clone https://github.com/<your-username>/jenbiz-tracker.git
cd jenbiz-tracker
python3 -m http.server 8000
open http://localhost:8000
```

## Google Apps Script → 로컬 앱 가져오기 · Migration

기존 Google Apps Script 웹앱에서 6–7개월치 데이터가 있어도, 새로운 로컬 앱은
**완전히 독립된 데이터 저장소**(인덱스DB)에 올라갑니다. 단계:

1. 구글 시트(`Income` 탭) 열기 → `File` → `Download` → **Comma Separated Values** (`.csv`)
2. 구글 시트(`Expense` 탭) → 동일
3. 구글 시트(`FixedExpenses` 탭) → 동일
4. 앱 → Settings 탭 → **수입 CSV / 지출 CSV / 고정비 CSV** 파일 선택
5. Settings 탭의 데이터 현황이 6–7개월치로 표시되면 성공

**CSV 열 구조 (필요한 컬럼):**

| 파일 | 컬럼 (header 필수 불필요, 이름 매칭) |
|---|---|
| `income.csv` | Date, Venmo, Zelle, Check, Cash, Total |
| `expense.csv` | Date, Category, Amount, Note |
| `fixed.csv` | Month, Item, Amount |

> 데이터는 **이 기기(브라우저)에만 저장**됩니다. 내보내기로 CSV 백업을 별도로 보관하세요.

## Android/iPhone 설치 · Install

1. 위와 같이 실행 → 홈 화면 아이콘으로 앱 바로 열기
2. iOS: Chrome 또는 Safari → 공유 → **홈 화면에 추가**
3. Android: Chrome → ⋮ → **홈 화면에 추가**

설치된 앱은 오프라인에서도 동작합니다.

## 커스터마이징 · Customize

| 바꾸고 싶은 것 | 위치 |
|---|---|
| 브랜드 색상, 라운드 값 | `styles.css` 최상단 `:root` 변수 |
| 결제수단 목록 | `app.js` → `PAYMENT_METHODS` |
| 지출 카테고리 | `app.js` → `EXPENSE_CATEGORIES` |
| 앱 버전 / 업데이트 시각 | `version.js` (출하마다 갱신) |
| 캐시 갱신 | `service-worker.js` → `CACHE_VERSION` |

## 개인정보 · Privacy

모든 수치는 사용자의 기기에만 저장됩니다. 데이터를 전송하거나 외부로 보내는 동작은
없습니다. GitHub 저장소에는 코드와 UI만 포함되며, 실제 데이터는 절대로 포함되지 않습니다.

## 라이선스 · License

[MIT](LICENSE) © JenBiz
