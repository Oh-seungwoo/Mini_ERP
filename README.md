# 부동산 매입·자산 예산 관리 미니 ERP

국토교통부 **아파트 매매 실거래가 공공데이터(OpenAPI XML)**를 기준 단가로 활용하여, 법인의 부동산 매입 예산을 설정하고 매물별 예상 부대비용(법인 중과세율 13.0%) 및 예산 소진율을 실시간으로 추적·관리하는 3계층 미니 ERP입니다.

---

## 시스템 아키텍처 (3계층)

1. **데이터 소스:** 공공데이터포털 OpenAPI (`RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade`, XML)
2. **백엔드 & DB:** Google Apps Script (`apps-script/Code.gs`) + Google Sheets (`Raw_Data`, `Budget_Module`, `Config`)
3. **프론트엔드:** React + Vite + Recharts (`src/`)

---

## 디렉토리 구조

```text
real-estate-mini-erp/
├── apps-script/
│   ├── Code.gs                 # 시트 초기화, 공공데이터 XML 수집, doGet/doPost API
│   └── appsscript.json         # Apps Script 매니페스트 (Asia/Seoul, V8)
├── src/
│   ├── components/
│   │   ├── KpiCards.jsx        # 핵심 재무 지표 4종 + 소진율 게이지
│   │   ├── BudgetCharts.jsx    # 예산 집행 도넛 차트 + 법정동/매물별 비교 막대 차트
│   │   ├── BudgetConfigForm.jsx# 총 매입 예산 수정 폼
│   │   └── PropertyTable.jsx   # 검색·상태 필터·CSV 내보내기·인라인 상태/메모 수정
│   ├── data/
│   │   └── mockData.js         # 데모 모드용 대구 수성구(27260) 2026-11 샘플 30건
│   ├── services/
│   │   └── api.js              # Apps Script 연동(doGet/doPost) + 데모 로컬 저장소
│   ├── utils/
│   │   └── formatters.js       # 억/만 원 포맷터, 평수 환산, UTF-8 BOM CSV 내보내기
│   ├── App.jsx                 # 전체 상태 오케스트레이션 및 API 연결 설정
│   ├── index.css               # 디자인 시스템 (Warm Corporate Finance 테마)
│   └── main.jsx
├── .env.example
└── README.md
```

---

## 빠른 시작 (프론트엔드 로컬 실행)

```bash
npm install
npm run dev
```

* 별도 `.env` 설정 없이도 **데모 모드**(대구 수성구 `27260` / `202611` 실거래 샘플 30건, `localStorage` 영속화)로 즉시 모든 기능(KPI, 차트, 인라인 수정, 예산 수정, 검색·필터, CSV 다운로드)을 테스트할 수 있습니다.
* 화면 우측 상단 **API 연결 설정** 버튼에서 Apps Script 웹 앱 URL을 바로 입력하거나, `.env` 파일에 설정하여 실시간 Google Sheets 모드로 전환할 수 있습니다.

---

## Google Sheets + Apps Script 백엔드 배포 가이드

### 1단계. 스프레드시트 및 Apps Script 준비
1. 새 Google 스프레드시트를 생성합니다.
2. 상단 메뉴에서 **확장 프로그램 → Apps Script**를 엽니다.
3. 기본 `Code.gs` 내용을 모두 지우고, 본 저장소의 `apps-script/Code.gs` 전체를 붙여넣고 저장(`Ctrl+S`)합니다.

### 2단계. 공공데이터 API 키 등록 (보안 규칙)
1. Apps Script 좌측 메뉴 **프로젝트 설정(톱니바퀴)** → 하단 **스크립트 속성 → 스크립트 속성 추가**를 클릭합니다.
2. 아래 키-값을 등록합니다(코드에 하드코딩 금지).
   * **속성:** `API_KEY`
   * **값:** 공공데이터포털에서 발급받은 **일반 인증키 (Encoding)**

### 3단계. 시트 초기화 및 데이터 수집
1. 상단 함수 드롭다운에서 `setupSheets`를 선택하고 **실행**합니다. (최초 1회 Google 계정 권한 승인 필요)
   * `Raw_Data`, `Budget_Module`, `Config` 3개 시트가 자동 생성됩니다.
2. 함수 드롭다운에서 `fetchAptData`를 선택하고 **실행**합니다.
   * `Config` 시트의 `lawdCd`(`27260`), `dealYmd`(`202611`), `numOfRows`(`30`) 기준으로 XML을 파싱하며, 계약 해제 건(`<cdealType>`)을 제외하고 `APT-001`부터 순차적으로 적재합니다.
3. (선택) `createDailyTrigger`를 실행하면 매일 오전 9시 자동 수집 트리거가 등록됩니다.

### 4단계. 웹 앱 배포 및 프론트엔드 연결
1. Apps Script 우측 상단 **배포 → 새 배포**를 클릭합니다.
2. 유형 선택: **웹 앱**
   * **다음 사용자 권한으로 실행:** 나
   * **액세스 권한이 있는 사용자:** **모든 사용자**
3. 배포 완료 후 발급되는 **웹 앱 URL**(`https://script.google.com/macros/s/.../exec`)을 복사합니다.
4. 브라우저에서 해당 URL을 직접 열어 JSON(`{"success":true,"config":...,"items":[...]}`)이 반환되는지 확인합니다.
5. 프로젝트 루트에 `.env` 파일을 만들고 URL을 입력하거나, 대시보드 상단 **API 연결 설정**에 붙여넣습니다.
   ```env
   VITE_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec
   ```

> **주의:** `Code.gs`를 수정한 뒤에는 반드시 **배포 → 배포 관리 → 수정(연필) → 버전: 새 버전**으로 재배포해야 변경 사항이 웹 앱 URL에 반영됩니다.
