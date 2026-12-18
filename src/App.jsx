import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import KpiCards from "./components/KpiCards";
import BudgetConfigForm from "./components/BudgetConfigForm";
import BudgetCharts from "./components/BudgetCharts";
import PropertyTable from "./components/PropertyTable";
import PropertyMapModal from "./components/PropertyMapModal";
import {
  fetchErpData,
  getApiUrl,
  resetDemoStore,
  setApiUrl,
  updatePropertyItem,
  updateTotalBudget,
} from "./services/api";
import {
  formatDealYmd,
  formatKoreanAmount,
  formatPercent,
  getRegionName,
} from "./utils/formatters";

export default function App() {
  const [config, setConfig] = useState({
    totalBudget: 300000,
    extraCostRate: 0.13,
    warningThreshold: 0.8,
    lawdCd: "27260",
    dealYmd: "202611",
    numOfRows: 100,
  });
  const [items, setItems] = useState([]);
  const [mode, setMode] = useState("demo"); // 'demo' | 'live'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [selectedMapItem, setSelectedMapItem] = useState(null);

  // Apps Script 웹 앱 URL 연결 모달 상태
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(getApiUrl());

  const showToast = useCallback((message, isError = false) => {
    setToast({ message, isError });
    window.clearTimeout(window.__erpToastTimer);
    window.__erpToastTimer = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const fetchData = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError("");

    try {
      const result = await fetchErpData();
      setConfig(result.config);
      setItems(result.items);
      setMode(result.mode);
    } catch (err) {
      setError(err.message || "데이터를 불러오는 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await fetchErpData();
        if (cancelled) return;
        setConfig(result.config);
        setItems(result.items);
        setMode(result.mode);
      } catch (err) {
        if (cancelled) return;
        setError(err.message || "데이터를 불러오는 중 오류가 발생했습니다.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 매물 상태/메모 수정 → doPost → doGet 재조회
  async function handleUpdateItem({ id, status, memo }) {
    try {
      const res = await updatePropertyItem({ id, status, memo });
      await fetchData(false);
      showToast(res.message || `${id} 매물 정보가 저장되었습니다.`);
    } catch (err) {
      showToast(err.message || "매물 저장에 실패했습니다.", true);
    }
  }

  // 총 매입 예산 수정 → doPost → doGet 재조회
  async function handleUpdateBudget(totalBudget) {
    try {
      const res = await updateTotalBudget(totalBudget);
      await fetchData(false);
      showToast(
        res.message ||
          `총 매입 예산이 ${formatKoreanAmount(totalBudget)}으로 변경되었습니다.`,
      );
    } catch (err) {
      showToast(err.message || "예산 수정에 실패했습니다.", true);
    }
  }

  // Apps Script URL 저장 후 즉시 재조회
  async function handleSaveApiSettings(e) {
    e.preventDefault();
    setApiUrl(urlInput);
    setSettingsOpen(false);
    await fetchData(true);
    showToast(
      urlInput.trim()
        ? "Google Apps Script 실시간 연동으로 전환했습니다."
        : "로컬 데모 모드로 전환했습니다.",
    );
  }

  async function handleResetDemo() {
    resetDemoStore();
    await fetchData(false);
    showToast("데모 데이터를 초기 상태(30건, 30억 원)로 복원했습니다.");
  }

  // 예산 경고 배너 계산
  const budgetStatus = useMemo(() => {
    const totalBudget = Number(config?.totalBudget) || 0;
    const threshold = Number(config?.warningThreshold) || 0.8;
    const spent = items
      .filter((i) => i.status === "매입확정")
      .reduce((sum, i) => sum + (Number(i.totalCost) || 0), 0);
    const rate = totalBudget > 0 ? (spent / totalBudget) * 100 : 0;
    const diff = totalBudget - spent;
    return {
      spent,
      rate,
      diff,
      threshold,
      isOver: diff < 0,
      isWarn: diff >= 0 && rate > threshold * 100,
    };
  }, [config, items]);

  return (
    <div className="erp-shell">
      {/* 상단 네비게이션 헤더 */}
      <header className="erp-topbar">
        <div className="erp-topbar-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <Building2 size={21} />
            </div>
            <div>
              <h1 className="brand-title">
                부동산 매입·자산 예산 관리 미니 ERP
              </h1>
              <p className="brand-subtitle">
                <span>재무·예산 모듈</span>
                <span className="meta-divider">·</span>
                <span>
                  {getRegionName(config.lawdCd)} ({config.lawdCd})
                </span>
                <span className="meta-divider">·</span>
                <span>{formatDealYmd(config.dealYmd)} 실거래 기준</span>
                <span className="meta-divider">·</span>
                <span className="tabular-nums">{items.length}건 적재</span>
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <span
              className={`mode-indicator ${mode === "live" ? "is-live" : ""}`}
              title={
                mode === "live"
                  ? "Google Apps Script 웹 앱과 실시간 연동 중"
                  : "브라우저 로컬 저장소 기반 데모 모드"
              }
            >
              <span className="mode-dot" />
              {mode === "live"
                ? "Apps Script 실시간 연동"
                : "데모 모드 (샘플 30건)"}
            </span>

            <button
              id="btn-api-settings"
              type="button"
              className="btn-topbar"
              onClick={() => {
                setUrlInput(getApiUrl());
                setSettingsOpen(true);
              }}
            >
              <Link2 size={14} />
              API 연결 설정
            </button>

            <button
              id="btn-refresh-data"
              type="button"
              className="btn-topbar"
              onClick={() => fetchData(false)}
              disabled={refreshing || loading}
            >
              <RefreshCw size={14} className={refreshing ? "spin" : ""} />
              새로고침
            </button>
          </div>
        </div>
      </header>

      {/* 메인 대시보드 콘텐츠 */}
      <main className="erp-main">
        {/* 오류 알림 */}
        {error && (
          <div className="alert-banner is-danger" role="alert">
            <div className="alert-banner-content">
              <ShieldAlert size={18} />
              <span>
                <strong>연동 오류:</strong> {error}
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => fetchData(false)}
            >
              다시 시도
            </button>
          </div>
        )}

        {/* 데모 모드 안내 배너 */}
        {mode === "demo" && !loading && (
          <div className="alert-banner is-info">
            <div className="alert-banner-content">
              <Database size={16} />
              <span>
                현재 <strong>데모 모드</strong>(대구 수성구 27260 · 2026년 11월
                실거래 샘플 30건)로 동작 중입니다.{" "}
                <strong>API 연결 설정</strong>에 배포한 Apps Script 웹 앱 URL을
                입력하면 Google Sheets와 실시간 연동됩니다.
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleResetDemo}
              style={{ padding: "6px 11px", fontSize: 12 }}
            >
              <RotateCcw size={13} />
              데모 초기화
            </button>
          </div>
        )}

        {/* 예산 소진율 경고 배너 (80% 초과 / 100% 초과) */}
        {!loading && budgetStatus.isOver && (
          <div className="alert-banner is-danger" role="alert">
            <div className="alert-banner-content tabular-nums">
              <ShieldAlert size={18} />
              <span>
                <strong>예산 초과 경고:</strong> 현재 매입확정 집행액이 총 매입
                예산을{" "}
                <strong>
                  {formatKoreanAmount(Math.abs(budgetStatus.diff))}
                </strong>{" "}
                초과했습니다 (소진율 {formatPercent(budgetStatus.rate, 1)}). 총
                예산을 증액하거나 일부 매물을 보류 처리하세요.
              </span>
            </div>
          </div>
        )}

        {!loading && budgetStatus.isWarn && (
          <div className="alert-banner is-warning" role="status">
            <div className="alert-banner-content tabular-nums">
              <AlertTriangle size={18} />
              <span>
                <strong>예산 소진 주의:</strong> 예산 소진율이 경고 기준(
                {(budgetStatus.threshold * 100).toFixed(0)}%)을 초과한{" "}
                <strong>{formatPercent(budgetStatus.rate, 1)}</strong>입니다.
                잔여 예산은{" "}
                <strong>{formatKoreanAmount(budgetStatus.diff)}</strong>입니다.
              </span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="panel loading-shell">
            <Loader2 size={28} className="spin" />
            <span>
              공공데이터 실거래 및 예산 모듈 데이터를 불러오는 중입니다...
            </span>
          </div>
        ) : (
          <>
            {/* 1. 핵심 재무 KPI 카드 4종 */}
            <KpiCards config={config} items={items} />

            {/* 2. 총 매입 예산 수정 폼 */}
            <BudgetConfigForm
              config={config}
              onUpdateBudget={handleUpdateBudget}
            />

            {/* 3. Recharts 시각화 차트 2종 */}
            <BudgetCharts config={config} items={items} />

            {/* 4. 매물 목록표 (검색·필터·CSV 내보내기·인라인 수정) */}
            <PropertyTable
              items={items}
              extraCostRate={config.extraCostRate}
              onUpdateItem={handleUpdateItem}
              onSelectMap={setSelectedMapItem}
            />
          </>
        )}
      </main>

      {/* Apps Script API 연결 설정 모달 */}
      {settingsOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="api-modal-title"
          onClick={() => setSettingsOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="api-modal-title">Google Apps Script 백엔드 연결 설정</h2>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "4px 8px" }}
                onClick={() => setSettingsOpen(false)}
                aria-label="닫기"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveApiSettings}>
              <div className="modal-body">
                <div>
                  <label
                    htmlFor="apps-script-url-input"
                    className="modal-label"
                  >
                    웹 앱 배포 URL (/exec)
                  </label>
                  <input
                    id="apps-script-url-input"
                    type="url"
                    className="modal-input"
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                  />
                </div>
                <p className="modal-help">
                  • <code>apps-script/Code.gs</code>를 Google Sheets에 배포한 뒤
                  발급받은 <code>/exec</code> URL을 입력하세요.
                  <br />• URL을 비워두고 저장하면 <strong>데모 모드</strong>
                  (대구 수성구 샘플 30건, 로컬 저장)로 즉시 전환됩니다.
                  <br />• <code>.env</code> 파일의{" "}
                  <code>VITE_APPS_SCRIPT_URL</code>로도 기본값을 지정할 수
                  있습니다.
                </p>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setUrlInput("")}
                >
                  URL 비우기 (데모 모드)
                </button>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setSettingsOpen(false)}
                  >
                    취소
                  </button>
                  <button type="submit" className="btn-primary">
                    연결 적용
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 토스트 알림 */}
      {toast && (
        <div
          className={`toast ${toast.isError ? "is-error" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast.isError ? (
            <ShieldAlert size={16} />
          ) : (
            <CheckCircle2 size={16} />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* 매물 위치 Google Maps 모달 */}
      <PropertyMapModal
        item={selectedMapItem}
        lawdCd={config?.lawdCd}
        extraCostRate={config?.extraCostRate}
        onClose={() => setSelectedMapItem(null)}
      />
    </div>
  );
}
