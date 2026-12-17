import { INITIAL_MOCK_DATA } from '../data/mockData';
import { formatNowDateTime } from '../utils/formatters';

const STORAGE_DATA_KEY = 'real_estate_mini_erp_demo_v1';
const STORAGE_URL_KEY = 'real_estate_mini_erp_api_url';

/**
 * 현재 활성화된 Apps Script 웹 앱 URL 반환
 * 우선순위: 브라우저 설정값(localStorage) > .env(VITE_APPS_SCRIPT_URL)
 */
export function getApiUrl() {
  const saved = localStorage.getItem(STORAGE_URL_KEY);
  if (saved !== null) {
    return saved.trim();
  }
  return (import.meta.env.VITE_APPS_SCRIPT_URL || '').trim();
}

export function setApiUrl(url) {
  const cleaned = String(url || '').trim();
  if (cleaned) {
    localStorage.setItem(STORAGE_URL_KEY, cleaned);
  } else {
    localStorage.setItem(STORAGE_URL_KEY, '');
  }
}

export function isLiveMode() {
  return Boolean(getApiUrl());
}

function loadDemoStore() {
  try {
    const raw = localStorage.getItem(STORAGE_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.config && Array.isArray(parsed.items)) {
        return parsed;
      }
    }
  } catch {
    // 손상된 로컬 데이터 무시 후 초기화
  }
  const fresh = structuredClone(INITIAL_MOCK_DATA);
  localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(fresh));
  return fresh;
}

function saveDemoStore(data) {
  localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(data));
}

export function resetDemoStore() {
  const fresh = structuredClone(INITIAL_MOCK_DATA);
  saveDemoStore(fresh);
  return fresh;
}

/**
 * 전체 데이터 조회 (doGet)
 */
export async function fetchErpData() {
  const apiUrl = getApiUrl();

  if (!apiUrl) {
    const store = loadDemoStore();
    return {
      success: true,
      mode: 'demo',
      config: store.config,
      items: store.items,
    };
  }

  const response = await fetch(apiUrl, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`서버 응답 오류 (HTTP ${response.status})`);
  }

  const data = await response.json();
  if (!data || data.success === false) {
    throw new Error(data?.error || 'Apps Script에서 데이터를 불러오지 못했습니다.');
  }

  return {
    success: true,
    mode: 'live',
    config: data.config,
    items: Array.isArray(data.items) ? data.items : [],
  };
}

/**
 * Apps Script POST 공통 요청
 * PRD 4.1: CORS 사전 요청(OPTIONS) 회피를 위해 text/plain;charset=utf-8 헤더 사용
 */
async function postToAppsScript(payload) {
  const apiUrl = getApiUrl();
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new Error(`저장 요청 실패 (HTTP ${response.status})`);
  }

  const result = await response.json();
  if (!result || result.success === false) {
    throw new Error(result?.error || '저장 처리 중 오류가 발생했습니다.');
  }

  return result;
}

/**
 * 매물 상태 및 메모 수정 (action: "updateItem")
 */
export async function updatePropertyItem({ id, status, memo }) {
  const apiUrl = getApiUrl();

  if (!apiUrl) {
    const store = loadDemoStore();
    const target = store.items.find((item) => item.id === id);
    if (!target) {
      throw new Error(`매물(${id})을 찾을 수 없습니다.`);
    }
    target.status = status;
    target.memo = memo;
    target.updatedAt = formatNowDateTime();
    saveDemoStore(store);
    return { success: true, message: '저장되었습니다.' };
  }

  return postToAppsScript({
    action: 'updateItem',
    id,
    status,
    memo,
  });
}

/**
 * 총 매입 예산 수정 (action: "updateBudget")
 */
export async function updateTotalBudget(totalBudget) {
  const numericBudget = Math.round(Number(totalBudget));
  if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
    throw new Error('총 매입 예산은 0보다 큰 만 원 단위 숫자여야 합니다.');
  }

  const apiUrl = getApiUrl();

  if (!apiUrl) {
    const store = loadDemoStore();
    store.config.totalBudget = numericBudget;
    saveDemoStore(store);
    return { success: true, message: '저장되었습니다.' };
  }

  return postToAppsScript({
    action: 'updateBudget',
    totalBudget: numericBudget,
  });
}
