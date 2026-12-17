/**
 * ============================================================================
 * 부동산 매입·자산 예산 관리 미니 ERP - Google Apps Script 백엔드
 * ============================================================================
 *
 * [초기 설정 순서]
 * 1. Google Sheets 새 문서 생성 → 확장 프로그램 → Apps Script 열기
 * 2. 이 파일(Code.gs)의 전체 내용을 붙여넣고 저장
 * 3. 프로젝트 설정(좌측 톱니바퀴) → 스크립트 속성 추가:
 *      속성(Key): API_KEY
 *      값(Value): 공공데이터포털 일반 인증키 (Encoding)
 * 4. 상단 함수 선택에서 `setupSheets` 실행 (최초 1회 권한 승인 필요)
 * 5. `fetchAptData` 실행 → Raw_Data / Budget_Module 시트 적재 확인
 * 6. 배포 → 새 배포 → 유형: 웹 앱
 *      - 다음 사용자 권한으로 실행: 나
 *      - 액세스 권한이 있는 사용자: 모든 사용자
 *    → 생성된 웹 앱 URL(/exec)을 React 프로젝트의 .env(VITE_APPS_SCRIPT_URL)에 입력
 *    (코드 수정 시 반드시 "배포 관리 → 새 버전"으로 재배포해야 반영됩니다.)
 */

// ----------------------------------------------------------------------------
// 상수 정의
// ----------------------------------------------------------------------------
const API_ENDPOINT =
  'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade';

const SHEET_NAMES = {
  RAW_DATA: 'Raw_Data',
  BUDGET_MODULE: 'Budget_Module',
  CONFIG: 'Config',
};

const RAW_HEADERS = [
  'id',
  'aptNm',
  'umdNm',
  'jibun',
  'dealDate',
  'dealAmount',
  'excluUseAr',
  'floor',
  'buildYear',
];

const BUDGET_HEADERS = [
  'id',
  'estExtraCost',
  'totalCost',
  'status',
  'memo',
  'updatedAt',
];

const CONFIG_HEADERS = ['key', 'value', 'description'];

const DEFAULT_CONFIG_ROWS = [
  ['totalBudget', 300000, '초기 총 매입 예산 (만 원 단위, 기본 30억 원)'],
  ['extraCostRate', 0.13, '법인 기준 예상 부대비용 비율 (13.0%)'],
  ['warningThreshold', 0.8, '예산 경고 기준 소진율 (80% 초과 시 경고)'],
  ['lawdCd', '27260', '수집 대상 시군구 코드 (대구광역시 수성구)'],
  ['dealYmd', '202611', '수집 대상 계약년월 (YYYYMM)'],
  ['numOfRows', 30, '최대 수집 건수'],
];

const ALLOWED_STATUSES = ['검토중', '매입확정', '보류'];
const TIMEZONE = 'Asia/Seoul';

// ----------------------------------------------------------------------------
// 스프레드시트 커스텀 메뉴 (편의 기능)
// ----------------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('부동산 미니 ERP')
    .addItem('1. 시트 초기 설정 (setupSheets)', 'setupSheets')
    .addItem('2. 실거래가 공공데이터 수집 (fetchAptData)', 'fetchAptData')
    .addSeparator()
    .addItem('매일 오전 9시 자동 수집 트리거 등록', 'createDailyTrigger')
    .addToUi();
}

// ----------------------------------------------------------------------------
// Phase 1: 시트 생성 및 초기화
// ----------------------------------------------------------------------------
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1) Raw_Data 시트
  const rawSheet = getOrCreateSheet_(ss, SHEET_NAMES.RAW_DATA);
  ensureHeaderRow_(rawSheet, RAW_HEADERS);
  rawSheet.setFrozenRows(1);

  // 2) Budget_Module 시트
  const budgetSheet = getOrCreateSheet_(ss, SHEET_NAMES.BUDGET_MODULE);
  ensureHeaderRow_(budgetSheet, BUDGET_HEADERS);
  budgetSheet.setFrozenRows(1);

  // 3) Config 시트
  const configSheet = getOrCreateSheet_(ss, SHEET_NAMES.CONFIG);
  ensureHeaderRow_(configSheet, CONFIG_HEADERS);
  configSheet.setFrozenRows(1);

  if (configSheet.getLastRow() <= 1) {
    // 코드성 문자열(lawdCd, dealYmd)이 숫자로 변형되지 않도록 텍스트 서식 적용
    configSheet
      .getRange(2, 1, DEFAULT_CONFIG_ROWS.length, 1)
      .setNumberFormat('@');
    configSheet
      .getRange(2, 1, DEFAULT_CONFIG_ROWS.length, CONFIG_HEADERS.length)
      .setValues(DEFAULT_CONFIG_ROWS);
    // lawdCd, dealYmd 행의 value 셀 텍스트 서식 보정
    configSheet.getRange(5, 2, 2, 1).setNumberFormat('@');
  }

  Logger.log('시트 초기 설정이 완료되었습니다: Raw_Data, Budget_Module, Config');
}

// ----------------------------------------------------------------------------
// Phase 1: 국토교통부 아파트 매매 실거래가 OpenAPI 수집 및 적재
// ----------------------------------------------------------------------------
function fetchAptData() {
  const apiKey = PropertiesService.getScriptProperties().getProperty('API_KEY');
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'Script Properties에 API_KEY가 설정되어 있지 않습니다. [프로젝트 설정 → 스크립트 속성]에서 API_KEY를 등록해 주세요.'
    );
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  // 시트가 없으면 자동 생성
  if (
    !ss.getSheetByName(SHEET_NAMES.RAW_DATA) ||
    !ss.getSheetByName(SHEET_NAMES.BUDGET_MODULE) ||
    !ss.getSheetByName(SHEET_NAMES.CONFIG)
  ) {
    setupSheets();
  }

  const config = readConfig_(ss);
  const lawdCd = String(config.lawdCd || '27260').trim();
  const dealYmd = String(config.dealYmd || '202611').trim();
  const numOfRows = Number(config.numOfRows) || 30;
  const extraCostRate =
    typeof config.extraCostRate === 'number' && !isNaN(config.extraCostRate)
      ? config.extraCostRate
      : 0.13;

  // 공공데이터포털 Encoding 인증키는 이미 URL 인코딩되어 있으므로 직접 결합
  // (Decoding 키를 넣은 경우를 대비해 '+'나 '/'가 포함되면 인코딩 처리)
  const trimmedKey = apiKey.trim();
  const serviceKeyParam = /[+/=]/.test(trimmedKey)
    ? encodeURIComponent(trimmedKey)
    : trimmedKey;

  const url =
    API_ENDPOINT +
    '?serviceKey=' +
    serviceKeyParam +
    '&LAWD_CD=' +
    encodeURIComponent(lawdCd) +
    '&DEAL_YMD=' +
    encodeURIComponent(dealYmd) +
    '&pageNo=1' +
    '&numOfRows=' +
    encodeURIComponent(String(numOfRows));

  const response = UrlFetchApp.fetch(url, {
    method: 'get',
    muteHttpExceptions: true,
  });

  const httpStatus = response.getResponseCode();
  const xmlText = response.getContentText('UTF-8');

  if (httpStatus !== 200) {
    throw new Error(
      '공공데이터 API 호출 실패 (HTTP ' + httpStatus + '): ' + xmlText.slice(0, 300)
    );
  }

  const document = XmlService.parse(xmlText);
  const root = document.getRootElement();

  // API 오류 헤더 점검
  const header = root.getChild('header');
  if (header) {
    const resultCode = getXmlText_(header, 'resultCode');
    const resultMsg = getXmlText_(header, 'resultMsg');
    if (resultCode && resultCode !== '00' && resultCode !== '000') {
      throw new Error(
        '공공데이터 API 오류 [' + resultCode + ']: ' + resultMsg
      );
    }
  }

  const body = root.getChild('body');
  const itemsNode = body ? body.getChild('items') : null;
  const itemElements = itemsNode ? itemsNode.getChildren('item') : [];

  const nowStr = formatDateTime_(new Date());
  const rawRows = [];
  const budgetRows = [];
  let seq = 0;

  for (let i = 0; i < itemElements.length; i++) {
    const el = itemElements[i];

    // [규칙 1 & 2] 모든 태그 .trim() 적용 + 계약 해제(<cdealType>) 건 제외
    const cdealType = getXmlText_(el, 'cdealType');
    if (cdealType !== '') {
      continue;
    }

    // [규칙 3] 거래금액 쉼표 제거 후 숫자형(만 원) 변환
    const dealAmountRaw = getXmlText_(el, 'dealAmount').replace(/,/g, '');
    const dealAmount = Number(dealAmountRaw);
    if (!dealAmount || isNaN(dealAmount)) {
      continue;
    }

    // [규칙 4] 날짜 정규화 (YYYY-MM-DD, 월·일 2자리 패딩)
    const dealYear = getXmlText_(el, 'dealYear');
    const dealMonth = getXmlText_(el, 'dealMonth').padStart(2, '0');
    const dealDay = getXmlText_(el, 'dealDay').padStart(2, '0');
    const dealDate = dealYear + '-' + dealMonth + '-' + dealDay;

    // [규칙 5] 자체 기준키 생성 (APT-001, APT-002 ...)
    seq += 1;
    const id = 'APT-' + String(seq).padStart(3, '0');

    const aptNm = getXmlText_(el, 'aptNm');
    const umdNm = getXmlText_(el, 'umdNm');
    const jibun = getXmlText_(el, 'jibun');
    const excluUseAr = parseFloat(getXmlText_(el, 'excluUseAr')) || 0;
    const floor = parseInt(getXmlText_(el, 'floor'), 10) || 0;
    const buildYear = parseInt(getXmlText_(el, 'buildYear'), 10) || 0;

    // 법인 기준 예상 부대비용 및 총 매입 예상액 계산 (만 원 단위)
    const estExtraCost = Math.round(dealAmount * extraCostRate);
    const totalCost = dealAmount + estExtraCost;

    rawRows.push([
      id,
      aptNm,
      umdNm,
      jibun,
      dealDate,
      dealAmount,
      excluUseAr,
      floor,
      buildYear,
    ]);

    budgetRows.push([
      id,
      estExtraCost,
      totalCost,
      '검토중',
      '',
      nowStr,
    ]);
  }

  // 시트에 일괄 덮어쓰기 (헤더 유지)
  const rawSheet = ss.getSheetByName(SHEET_NAMES.RAW_DATA);
  const budgetSheet = ss.getSheetByName(SHEET_NAMES.BUDGET_MODULE);

  clearDataRows_(rawSheet, RAW_HEADERS.length);
  clearDataRows_(budgetSheet, BUDGET_HEADERS.length);

  if (rawRows.length > 0) {
    // 문자열 컬럼(id, jibun, dealDate)의 자동 형변환 방지
    rawSheet.getRange(2, 1, rawRows.length, 1).setNumberFormat('@');
    rawSheet.getRange(2, 4, rawRows.length, 2).setNumberFormat('@');
    rawSheet.getRange(2, 1, rawRows.length, RAW_HEADERS.length).setValues(rawRows);

    budgetSheet.getRange(2, 1, budgetRows.length, 1).setNumberFormat('@');
    budgetSheet.getRange(2, 6, budgetRows.length, 1).setNumberFormat('@');
    budgetSheet
      .getRange(2, 1, budgetRows.length, BUDGET_HEADERS.length)
      .setValues(budgetRows);
  }

  Logger.log(
    '수집 완료: LAWD_CD=' +
      lawdCd +
      ', DEAL_YMD=' +
      dealYmd +
      ', 총 ' +
      rawRows.length +
      '건 적재 (원본 ' +
      itemElements.length +
      '건 중 계약 해제 제외)'
  );

  return {
    collectedCount: rawRows.length,
    rawCount: itemElements.length,
  };
}

// ----------------------------------------------------------------------------
// Phase 2: 웹앱 REST API — doGet() (전체 데이터 조회)
// ----------------------------------------------------------------------------
function doGet() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const config = readConfig_(ss);
    const items = readJoinedItems_(ss, config);

    return createJsonResponse_({
      success: true,
      config: {
        totalBudget: Number(config.totalBudget) || 300000,
        extraCostRate:
          typeof config.extraCostRate === 'number' ? config.extraCostRate : 0.13,
        warningThreshold:
          typeof config.warningThreshold === 'number'
            ? config.warningThreshold
            : 0.8,
        lawdCd: String(config.lawdCd || '27260'),
        dealYmd: String(config.dealYmd || '202611'),
        numOfRows: Number(config.numOfRows) || 30,
      },
      items: items,
    });
  } catch (err) {
    return createJsonResponse_({
      success: false,
      error: err.message || '데이터 조회 중 오류가 발생했습니다.',
    });
  }
}

// ----------------------------------------------------------------------------
// Phase 2: 웹앱 REST API — doPost(e) (상태·메모 / 총 예산 수정)
// ----------------------------------------------------------------------------
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('요청 본문이 비어 있습니다.');
    }

    // CORS Preflight 회피를 위해 text/plain;charset=utf-8로 전송된 JSON 문자열 파싱
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;

    if (action === 'updateItem') {
      handleUpdateItem_(payload);
      return createJsonResponse_({
        success: true,
        message: '저장되었습니다.',
      });
    }

    if (action === 'updateBudget') {
      handleUpdateBudget_(payload);
      return createJsonResponse_({
        success: true,
        message: '저장되었습니다.',
      });
    }

    if (action === 'syncData') {
      const result = fetchAptData();
      return createJsonResponse_({
        success: true,
        message:
          '공공데이터 ' + result.collectedCount + '건을 최신화했습니다.',
      });
    }

    throw new Error('지원하지 않는 action입니다: ' + String(action));
  } catch (err) {
    return createJsonResponse_({
      success: false,
      error: err.message || '저장 처리 중 오류가 발생했습니다.',
    });
  } finally {
    lock.releaseLock();
  }
}

// ----------------------------------------------------------------------------
// 수정 핸들러
// ----------------------------------------------------------------------------
function handleUpdateItem_(payload) {
  const id = String(payload.id || '').trim();
  const status = String(payload.status || '').trim();
  const memo = payload.memo !== undefined && payload.memo !== null
    ? String(payload.memo)
    : '';

  if (!id) {
    throw new Error('매물 기준키(id)가 필요합니다.');
  }
  if (ALLOWED_STATUSES.indexOf(status) === -1) {
    throw new Error(
      '허용되지 않은 상태 값입니다. (' + ALLOWED_STATUSES.join(', ') + ')'
    );
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const budgetSheet = ss.getSheetByName(SHEET_NAMES.BUDGET_MODULE);
  if (!budgetSheet) {
    throw new Error('Budget_Module 시트를 찾을 수 없습니다.');
  }

  const lastRow = budgetSheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Budget_Module 시트에 데이터가 없습니다.');
  }

  const idValues = budgetSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let targetRow = -1;
  for (let i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0]).trim() === id) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow === -1) {
    throw new Error('해당 기준키를 찾을 수 없습니다: ' + id);
  }

  const nowStr = formatDateTime_(new Date());
  // Budget_Module 컬럼: [1:id, 2:estExtraCost, 3:totalCost, 4:status, 5:memo, 6:updatedAt]
  budgetSheet.getRange(targetRow, 6).setNumberFormat('@');
  budgetSheet.getRange(targetRow, 4, 1, 3).setValues([[status, memo, nowStr]]);
}

function handleUpdateBudget_(payload) {
  const totalBudget = Number(payload.totalBudget);
  if (!isFinite(totalBudget) || totalBudget <= 0) {
    throw new Error('총 매입 예산은 0보다 큰 숫자(만 원 단위)여야 합니다.');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const configSheet = ss.getSheetByName(SHEET_NAMES.CONFIG);
  if (!configSheet) {
    throw new Error('Config 시트를 찾을 수 없습니다.');
  }

  const lastRow = configSheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Config 시트에 설정 데이터가 없습니다.');
  }

  const keyValues = configSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < keyValues.length; i++) {
    if (String(keyValues[i][0]).trim() === 'totalBudget') {
      configSheet.getRange(i + 2, 2).setValue(Math.round(totalBudget));
      return;
    }
  }

  // totalBudget 키가 없으면 새로 추가
  configSheet.appendRow([
    'totalBudget',
    Math.round(totalBudget),
    '총 매입 예산 (만 원 단위)',
  ]);
}

// ----------------------------------------------------------------------------
// 트리거 자동 등록 (선택: 매일 오전 9시 공공데이터 갱신)
// ----------------------------------------------------------------------------
function createDailyTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'fetchAptData') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  ScriptApp.newTrigger('fetchAptData')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .create();

  Logger.log('매일 오전 9시 fetchAptData 자동 실행 트리거가 등록되었습니다.');
}

// ----------------------------------------------------------------------------
// 내부 유틸리티 함수
// ----------------------------------------------------------------------------
function readConfig_(ss) {
  const config = {
    totalBudget: 300000,
    extraCostRate: 0.13,
    warningThreshold: 0.8,
    lawdCd: '27260',
    dealYmd: '202611',
    numOfRows: 30,
  };

  const sheet = ss.getSheetByName(SHEET_NAMES.CONFIG);
  if (!sheet || sheet.getLastRow() <= 1) {
    return config;
  }

  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    const key = String(rows[i][0]).trim();
    const val = rows[i][1];
    if (!key) continue;

    if (key === 'lawdCd' || key === 'dealYmd') {
      config[key] = String(val).trim();
    } else if (
      key === 'totalBudget' ||
      key === 'extraCostRate' ||
      key === 'warningThreshold' ||
      key === 'numOfRows'
    ) {
      const parsed = Number(val);
      if (!isNaN(parsed)) {
        config[key] = parsed;
      }
    } else {
      config[key] = val;
    }
  }

  return config;
}

function readJoinedItems_(ss, config) {
  const rawSheet = ss.getSheetByName(SHEET_NAMES.RAW_DATA);
  const budgetSheet = ss.getSheetByName(SHEET_NAMES.BUDGET_MODULE);

  if (!rawSheet || rawSheet.getLastRow() <= 1) {
    return [];
  }

  const extraCostRate =
    typeof config.extraCostRate === 'number' ? config.extraCostRate : 0.13;

  // Budget_Module을 id 기준 맵으로 적재
  const budgetMap = {};
  if (budgetSheet && budgetSheet.getLastRow() > 1) {
    const budgetRows = budgetSheet
      .getRange(2, 1, budgetSheet.getLastRow() - 1, BUDGET_HEADERS.length)
      .getValues();

    for (let i = 0; i < budgetRows.length; i++) {
      const row = budgetRows[i];
      const id = String(row[0]).trim();
      if (!id) continue;

      budgetMap[id] = {
        estExtraCost: Number(row[1]),
        totalCost: Number(row[2]),
        status: String(row[3] || '검토중').trim() || '검토중',
        memo: row[4] !== undefined && row[4] !== null ? String(row[4]) : '',
        updatedAt: normalizeDateTimeValue_(row[5]),
      };
    }
  }

  const rawRows = rawSheet
    .getRange(2, 1, rawSheet.getLastRow() - 1, RAW_HEADERS.length)
    .getValues();

  const items = [];
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const id = String(row[0]).trim();
    if (!id) continue;

    const dealAmount = Number(row[5]) || 0;
    const budget = budgetMap[id];
    const estExtraCost =
      budget && !isNaN(budget.estExtraCost)
        ? budget.estExtraCost
        : Math.round(dealAmount * extraCostRate);
    const totalCost =
      budget && !isNaN(budget.totalCost)
        ? budget.totalCost
        : dealAmount + estExtraCost;

    items.push({
      id: id,
      aptNm: String(row[1] || '').trim(),
      umdNm: String(row[2] || '').trim(),
      jibun: String(row[3] || '').trim(),
      dealDate: normalizeDateValue_(row[4]),
      dealAmount: dealAmount,
      excluUseAr: Number(row[6]) || 0,
      floor: Number(row[7]) || 0,
      buildYear: Number(row[8]) || 0,
      estExtraCost: estExtraCost,
      totalCost: totalCost,
      status: budget ? budget.status : '검토중',
      memo: budget ? budget.memo : '',
      updatedAt: budget ? budget.updatedAt : '',
    });
  }

  return items;
}

function getXmlText_(parentElement, childName) {
  const child = parentElement.getChild(childName);
  return child ? child.getText().trim() : '';
}

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function ensureHeaderRow_(sheet, headers) {
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setValues([headers]);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#14213D');
  headerRange.setFontColor('#FFFFFF');
}

function clearDataRows_(sheet, colCount) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, colCount).clearContent();
  }
}

function formatDateTime_(date) {
  return Utilities.formatDate(date, TIMEZONE, 'yyyy-MM-dd HH:mm');
}

function normalizeDateValue_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function normalizeDateTimeValue_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd HH:mm');
  }
  return String(val).trim();
}

function createJsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
