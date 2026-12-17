# PRD: 부동산 매입·자산 예산 관리 미니 ERP

## 1. 프로젝트 개요

* **프로젝트명:** 부동산 매입·자산 예산 관리 미니 ERP (재무·예산 모듈)
* **목적:** 국토교통부 아파트 매매 실거래가 공공데이터를 기준 단가로 활용하여, 법인의 부동산 매입 예산을 설정하고 매물별 예상 부대비용(법인 중과세율 기준) 및 예산 소진율을 실시간으로 추적·관리하는 업무용 대시보드 구축
* **시스템 아키텍처 (3계층 구조):**
  1. **데이터 소스:** 공공데이터포털 OpenAPI (국토교통부 아파트 매매 실거래가 공개 자료, XML)
  2. **백엔드 & DB:** Google Apps Script (`UrlFetchApp`, `XmlService`, `doGet`, `doPost`) + Google Sheets (3개 시트)
  3. **프론트엔드:** React (Vite 권장), 차트 라이브러리(`Recharts` 또는 `Chart.js`), `useState` / `useEffect` 기반 상태 관리

---

## 2. 공공데이터 API 명세 및 수집 규칙

### 2.1 API 기본 정보

* **엔드포인트:** `https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade`
* **응답 포맷:** XML (`<response><header>...</header><body><items><item>...</item></items></body></response>`)
* **보안 규칙:** 발급받은 `serviceKey`(일반 인증키 Encoding)는 코드에 하드코딩하지 않고, Apps Script의 `PropertiesService.getScriptProperties()`에 `API_KEY` 키로 저장하여 호출

### 2.2 기본 요청 파라미터

| 파라미터명 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `serviceKey` | Script Property (`API_KEY`) | 공공데이터포털 발급 인증키 |
| `LAWD_CD` | `27260` | 대구광역시 수성구 법정동코드 5자리 |
| `DEAL_YMD` | `202611` | 기준 계약년월 6자리 (`YYYYMM`) |
| `pageNo` | `1` | 페이지 번호 |
| `numOfRows` | `30` | 최대 수집 건수 |

### 2.3 XML 파싱 및 데이터 전처리 규칙 (필수)

1. **공백 제거:** 응답 XML의 빈 태그에 공백 1칸(`" "`)이 포함되므로, 모든 태그 값 추출 시 반드시 `.trim()` 적용
2. **계약 해제 건 제외:** `<cdealType>` 값이 `.trim()` 후 비어 있지 않은 항목(계약 해제 거래)은 수집 대상에서 제외
3. **거래금액 숫자 변환:** `<dealAmount>`는 쉼표가 포함된 만 원 단위 문자열(예: `"63,400"`)이므로 쉼표를 제거하고 숫자형(`63400`)으로 변환
4. **날짜 정규화:** `<dealYear>`, `<dealMonth>`, `<dealDay>`를 조합하여 `YYYY-MM-DD` 형식으로 변환 (월·일은 2자리 `padStart(2, '0')` 적용)
5. **자체 기준키 생성:** API 응답에 고유 ID가 없고 동일 단지명이 중복 발생하므로, 수집 순서대로 `APT-001`, `APT-002` ... 형식의 기준키(`id`) 자동 부여

---

## 3. Google Sheets 데이터베이스 설계

모든 금액 컬럼은 연산 오차 방지를 위해 **만 원 단위 숫자**로 저장하고, 화면 표시 시에만 `억/만 원` 포맷으로 변환합니다.

### 3.1 `Raw_Data` 시트 (원본 실거래가 데이터)

| 컬럼명 | 타입 | 출처 / 생성 방식 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | String | Apps Script 자동 생성 (`APT-001`) | 기준키 (Primary Key) |
| `aptNm` | String | XML `<aptNm>` | 아파트 단지명 |
| `umdNm` | String | XML `<umdNm>` | 법정동명 |
| `jibun` | String | XML `<jibun>` | 지번 |
| `dealDate` | String | `dealYear`-`dealMonth`-`dealDay` | 계약일자 (`YYYY-MM-DD`) |
| `dealAmount` | Number | XML `<dealAmount>` (쉼표 제거) | 실거래가 (만 원) |
| `excluUseAr` | Number | XML `<excluUseAr>` | 전용면적 (㎡) |
| `floor` | Number | XML `<floor>` | 층수 |
| `buildYear` | Number | XML `<buildYear>` | 건축년도 |

### 3.2 `Budget_Module` 시트 (재무·예산 관리 데이터)

| 컬럼명 | 타입 | 출처 / 생성 방식 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | String | `Raw_Data.id`와 동일 | 기준키 (Foreign Key) |
| `estExtraCost` | Number | `Math.round(dealAmount * extraCostRate)` | 예상 부대비용 (만 원) |
| `totalCost` | Number | `dealAmount + estExtraCost` | 총 매입 예상액 (만 원) |
| `status` | String | 기본값 `검토중` | 상태 (`검토중` / `매입확정` / `보류`) |
| `memo` | String | 기본값 `""` | 검토 메모 |
| `updatedAt` | String | ISO 타임스탬프 또는 `YYYY-MM-DD HH:mm` | 최종 수정 일시 |

### 3.3 `Config` 시트 (전역 설정값)

| `key` | 초기 `value` | 설명 |
| :--- | :--- | :--- |
| `totalBudget` | `300000` | 초기 총 매입 예산 (30억 원, 만 원 단위 / React에서 수정 가능) |
| `extraCostRate` | `0.13` | 법인 기준 예상 부대비용 비율 (13.0%) |
| `warningThreshold` | `0.8` | 예산 경고 기준 소진율 (80% 초과 시 경고 표시) |
| `lawdCd` | `27260` | 수집 대상 시군구 코드 (대구 수성구) |
| `dealYmd` | `202611` | 수집 대상 계약년월 (2026년 11월) |
| `numOfRows` | `30` | 최대 수집 건수 |

---

## 4. Apps Script 백엔드 API 규격

### 4.1 배포 및 CORS 처리 규칙

* **웹앱 배포:** 액세스 권한을 `모든 사용자`로 설정하고, 코드 수정 시 반드시 **새 버전**으로 재배포
* **CORS 사전 요청(`OPTIONS`) 회피:** React에서 `POST` 요청 시 헤더를 `Content-Type: text/plain;charset=utf-8`로 설정하여 JSON 문자열을 전송하고, Apps Script `doPost(e)`에서 `JSON.parse(e.postData.contents)`로 파싱

### 4.2 `doGet()` — 전체 데이터 조회

`Raw_Data`와 `Budget_Module`을 `id` 기준으로 조인하고, `Config` 설정값을 함께 JSON으로 반환합니다.

```json
{
  "success": true,
  "config": {
    "totalBudget": 300000,
    "extraCostRate": 0.13,
    "warningThreshold": 0.8,
    "lawdCd": "27260",
    "dealYmd": "202611"
  },
  "items": [
    {
      "id": "APT-001",
      "aptNm": "수성OO아파트",
      "umdNm": "범어동",
      "jibun": "123",
      "dealDate": "2026-11-15",
      "dealAmount": 85000,
      "excluUseAr": 84.95,
      "floor": 12,
      "buildYear": 2018,
      "estExtraCost": 11050,
      "totalCost": 96050,
      "status": "검토중",
      "memo": "",
      "updatedAt": "2026-12-17 16:00"
    }
  ]
}
```

### 4.3 `doPost(e)` — 데이터 수정

요청 본문의 `action` 필드로 수정 유형을 분기합니다.

1. **매물 상태 및 메모 수정 (`action: "updateItem"`)**
   * 요청: `{ "action": "updateItem", "id": "APT-001", "status": "매입확정", "memo": "1차 검토 완료" }`
   * 동작: `Budget_Module` 시트에서 해당 `id` 행의 `status`, `memo`, `updatedAt` 갱신
2. **총 매입 예산 수정 (`action: "updateBudget"`)**
   * 요청: `{ "action": "updateBudget", "totalBudget": 350000 }`
   * 동작: `Config` 시트에서 `totalBudget` 값 갱신
3. **공통 응답:** `{ "success": true, "message": "저장되었습니다." }` (오류 시 `success: false`, `error` 메시지 반환)

---

## 5. React 프론트엔드 대시보드 설계

### 5.1 컴포넌트 구성

* `App.jsx`: 전체 데이터 조회(`useEffect`), 로딩/에러 상태 관리, 수정 후 재조회(`fetchData`) 오케스트레이션
* `KpiCards.jsx`: 핵심 재무 지표 4종 카드 표시
* `BudgetCharts.jsx`: 차트 시각화 영역 (`Recharts` 권장)
* `BudgetConfigForm.jsx`: 총 매입 예산(`totalBudget`) 수정 폼
* `PropertyTable.jsx`: 검색·필터, CSV 내보내기 버튼, 매물 목록표 및 인라인 상태/메모 수정 기능

### 5.2 핵심 기능 명세 (1차 MVP)

1. **KPI 카드 4종:**
   * **총 매입 예산:** `Config.totalBudget` (억/만 원 단위 포맷)
   * **확정 집행액:** `status === '매입확정'`인 항목들의 `totalCost` 합계
   * **잔여 예산:** `총 매입 예산 - 확정 집행액` (음수일 경우 '예산 초과' 강조 표시)
   * **예산 소진율(%):** `(확정 집행액 / 총 매입 예산) * 100` — `80%` 초과 시 주황색 경고 배지, `100%` 초과 시 빨간색 초과 경고 배지 표시
2. **차트 시각화:**
   * **예산 집행 현황 차트:** 총 예산 대비 확정 집행액 vs 잔여 예산 비율 (도넛 또는 가로 막대 차트)
   * **매물별 매입 예상액 비교 차트:** 주요 매물(또는 법정동별 평균)의 실거래가 + 부대비용 비교 막대 차트
3. **실시간 수정 및 반영:**
   * 표에서 매물의 `status`(`검토중` / `매입확정` / `보류`) 변경 또는 `memo` 수정 후 저장 클릭 → `doPost` 호출 → 완료 시 `doGet` 재호출하여 KPI와 차트 즉시 갱신
   * 상단 예산 수정 폼에서 `totalBudget` 변경 후 저장 → `doPost` 호출 → 즉시 반영

### 5.3 추가 기능 명세 (오류 위험이 낮은 2차 확장 — 기본 포함)

* **검색 및 필터 (프론트엔드 상태 처리):**
  * 아파트명(`aptNm`) 및 법정동명(`umdNm`) 실시간 텍스트 검색
  * 검토 상태(`전체` / `검토중` / `매입확정` / `보류`) 필터 버튼
* **CSV(엑셀) 내보내기 (프론트엔드 다운로드):**
  * 현재 필터링된 매물 목록을 UTF-8 BOM(`\uFEFF`)이 포함된 `.csv` 파일로 변환하여 브라우저에서 즉시 다운로드 (Excel 한글 깨짐 방지)

---

## 6. 구현 마일스톤 및 체크리스트

* \[ \] **Phase 1 (시트 및 수집):** Google Sheets 3개 시트 생성, Apps Script `fetchAptData()` 작성 및 `27260` / `202611` / `30`건 정상 적재 확인
* \[ \] **Phase 2 (백엔드 API):** `doGet()`, `doPost()` 작성, 웹앱 배포 및 브라우저/테스트 요청으로 JSON 응답 검증
* \[ \] **Phase 3 (프론트엔드 MVP):** React 프로젝트 생성, KPI 카드·차트·목록표·수정 폼 구현 및 시트 실시간 반영 확인
* \[ \] **Phase 4 (확장 기능):** 검색·상태 필터 및 UTF-8 BOM CSV 내보내기 기능 추가 및 최종 동작 점검