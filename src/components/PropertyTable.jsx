import { useMemo, useState } from "react";
import { Check, Download, Loader2, MapPin, Search } from "lucide-react";
import {
  exportItemsToCsv,
  formatKoreanAmount,
  formatPyeong,
} from "../utils/formatters";

const STATUS_OPTIONS = ["검토중", "매입확정", "보류"];
const FILTER_OPTIONS = ["전체", "검토중", "매입확정", "보류"];

function getStatusClass(status) {
  if (status === "매입확정") return "status-confirmed";
  if (status === "보류") return "status-hold";
  return "status-review";
}

export default function PropertyTable({
  items,
  extraCostRate = 0.13,
  onUpdateItem,
  onSelectMap,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("전체");
  const [sortKey, setSortKey] = useState("id-asc");
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);

  // 상태별 카운트 (필터 버튼 배지용)
  const statusCounts = useMemo(() => {
    const counts = { 전체: items.length, 검토중: 0, 매입확정: 0, 보류: 0 };
    items.forEach((item) => {
      if (counts[item.status] !== undefined) {
        counts[item.status] += 1;
      }
    });
    return counts;
  }, [items]);

  // 실시간 검색 (아파트명 + 법정동명 + 기준키) + 상태 필터 + 정렬
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = items.filter((item) => {
      const matchesStatus =
        statusFilter === "전체" || item.status === statusFilter;
      if (!matchesStatus) return false;

      if (!q) return true;
      return (
        String(item.aptNm || "")
          .toLowerCase()
          .includes(q) ||
        String(item.umdNm || "")
          .toLowerCase()
          .includes(q) ||
        String(item.id || "")
          .toLowerCase()
          .includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "cost-desc":
          return (Number(b.totalCost) || 0) - (Number(a.totalCost) || 0);
        case "cost-asc":
          return (Number(a.totalCost) || 0) - (Number(b.totalCost) || 0);
        case "date-desc":
          return String(b.dealDate || "").localeCompare(
            String(a.dealDate || ""),
          );
        case "area-desc":
          return (Number(b.excluUseAr) || 0) - (Number(a.excluUseAr) || 0);
        case "id-asc":
        default:
          return String(a.id || "").localeCompare(String(b.id || ""));
      }
    });
  }, [items, searchQuery, statusFilter, sortKey]);

  const filteredTotalSum = useMemo(
    () =>
      filteredItems.reduce(
        (sum, item) => sum + (Number(item.totalCost) || 0),
        0,
      ),
    [filteredItems],
  );

  function getRowDraft(item) {
    return (
      drafts[item.id] || {
        status: item.status || "검토중",
        memo: item.memo || "",
      }
    );
  }

  function updateRowDraft(item, field, value) {
    setDrafts((prev) => {
      const current = prev[item.id] || {
        status: item.status || "검토중",
        memo: item.memo || "",
      };
      return {
        ...prev,
        [item.id]: {
          ...current,
          [field]: value,
        },
      };
    });
  }

  function isRowDirty(item) {
    const draft = drafts[item.id];
    if (!draft) return false;
    return (
      draft.status !== (item.status || "검토중") ||
      draft.memo !== (item.memo || "")
    );
  }

  async function handleSaveRow(item) {
    if (!isRowDirty(item) || savingId) return;
    const draft = getRowDraft(item);

    setSavingId(item.id);
    try {
      await onUpdateItem({
        id: item.id,
        status: draft.status,
        memo: draft.memo,
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } finally {
      setSavingId(null);
    }
  }

  function handleExportCsv() {
    if (filteredItems.length === 0) return;
    exportItemsToCsv(filteredItems, "부동산_매입예산_ERP");
  }

  return (
    <section className="panel" aria-label="실거래가 매물 예산 관리 목록">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">매물별 매입 검토 및 예산 관리표</h2>
          <p className="panel-desc">
            상태(검토중·매입확정·보류)와 검토 메모를 수정하고 저장하면 시트 및
            상단 재무 지표에 즉시 반영됩니다.
          </p>
        </div>
      </div>

      {/* 검색 · 상태 필터 · 정렬 · CSV 다운로드 툴바 */}
      <div className="table-toolbar">
        <div className="toolbar-left">
          <div className="search-box">
            <Search size={15} className="search-icon" />
            <input
              id="property-search-input"
              type="search"
              className="search-input"
              placeholder="아파트명 또는 법정동 검색 (예: 범어동, 푸르지오)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div
            className="filter-pills"
            role="group"
            aria-label="검토 상태 필터"
          >
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                id={`filter-status-${opt}`}
                className={`filter-pill ${statusFilter === opt ? "is-active" : ""}`}
                onClick={() => setStatusFilter(opt)}
              >
                <span>{opt}</span>
                <span className="filter-pill-count tabular-nums">
                  {statusCounts[opt]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar-right">
          <select
            id="property-sort-select"
            className="sort-select"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value)}
            aria-label="정렬 기준"
          >
            <option value="id-asc">기준키순 (APT-001)</option>
            <option value="cost-desc">총 매입액 높은순</option>
            <option value="cost-asc">총 매입액 낮은순</option>
            <option value="date-desc">계약일 최신순</option>
            <option value="area-desc">전용면적 넓은순</option>
          </select>

          <button
            id="btn-export-csv"
            type="button"
            className="btn-secondary"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            title="현재 필터링된 목록을 Excel 호환 UTF-8 BOM CSV 파일로 다운로드"
          >
            <Download size={14} />
            CSV 내보내기 ({filteredItems.length}건)
          </button>
        </div>
      </div>

      {/* 매물 데이터 테이블 */}
      <div className="table-scroll">
        {filteredItems.length === 0 ? (
          <div className="empty-state">
            검색어 또는 상태 필터에 일치하는 매물이 없습니다.
          </div>
        ) : (
          <table className="erp-table">
            <thead>
              <tr>
                <th>기준키</th>
                <th>단지명 · 법정동</th>
                <th>면적 · 층/준공</th>
                <th>계약일자</th>
                <th className="align-right">실거래가</th>
                <th className="align-right">
                  예상 부대비용 ({(extraCostRate * 100).toFixed(0)}%)
                </th>
                <th className="align-right">총 매입 예상액</th>
                <th>검토 상태</th>
                <th>검토 메모</th>
                <th>최종 수정</th>
                <th className="align-center">저장</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const draft = getRowDraft(item);
                const dirty = isRowDirty(item);
                const isSaving = savingId === item.id;
                const rowClass = dirty
                  ? "is-dirty"
                  : item.status === "매입확정"
                    ? "is-confirmed"
                    : "";

                return (
                  <tr key={item.id} className={rowClass}>
                    <td>
                      <span className="id-code">{item.id}</span>
                    </td>
                    <td>
                      <div className="apt-cell">
                        <button
                          type="button"
                          className="apt-name"
                          onClick={() => onSelectMap?.(item)}
                          title={`${item.aptNm} 위치 지도 보기`}
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            margin: 0,
                            textAlign: "left",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            textDecoration: "underline",
                            textDecorationColor: "rgba(20, 33, 61, 0.28)",
                            textUnderlineOffset: "3px",
                          }}
                        >
                          <span>{item.aptNm}</span>
                          <MapPin
                            size={13}
                            color="#b85d19"
                            style={{ flexShrink: 0 }}
                            aria-hidden="true"
                          />
                        </button>
                        <span className="apt-loc">
                          {item.umdNm} {item.jibun}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="spec-cell tabular-nums">
                        <span>
                          {Number(item.excluUseAr).toFixed(2)}㎡ (
                          {formatPyeong(item.excluUseAr)})
                        </span>
                        <span className="spec-sub">
                          {item.floor}층 · {item.buildYear}년 준공
                        </span>
                      </div>
                    </td>
                    <td
                      className="tabular-nums"
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {item.dealDate}
                    </td>
                    <td className="align-right tabular-nums">
                      <span className="cost-main">
                        {formatKoreanAmount(item.dealAmount)}
                      </span>
                    </td>
                    <td className="align-right tabular-nums">
                      <span className="cost-extra">
                        +{formatKoreanAmount(item.estExtraCost)}
                      </span>
                    </td>
                    <td className="align-right tabular-nums">
                      <span className="cost-total">
                        {formatKoreanAmount(item.totalCost)}
                      </span>
                    </td>
                    <td>
                      <select
                        className={`status-select ${getStatusClass(draft.status)}`}
                        value={draft.status}
                        onChange={(e) =>
                          updateRowDraft(item, "status", e.target.value)
                        }
                        aria-label={`${item.aptNm} 검토 상태`}
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="memo-input"
                        value={draft.memo}
                        placeholder="검토 의견 입력..."
                        onChange={(e) =>
                          updateRowDraft(item, "memo", e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && dirty) {
                            handleSaveRow(item);
                          }
                        }}
                        aria-label={`${item.aptNm} 검토 메모`}
                      />
                    </td>
                    <td
                      className="tabular-nums"
                      style={{
                        fontSize: 11.5,
                        color: "#768092",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.updatedAt || "-"}
                    </td>
                    <td className="align-center">
                      <button
                        type="button"
                        className={`btn-row-save ${dirty ? "is-ready" : ""}`}
                        disabled={!dirty || isSaving}
                        onClick={() => handleSaveRow(item)}
                      >
                        {isSaving ? (
                          <Loader2 size={13} className="spin" />
                        ) : (
                          <Check size={13} />
                        )}
                        저장
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* 하단 요약 바 */}
      <div className="table-footer tabular-nums">
        <span>
          표시 중 <strong>{filteredItems.length}건</strong> / 전체{" "}
          {items.length}건
          {statusFilter !== "전체" ? ` (필터: ${statusFilter})` : ""}
        </span>
        <span>
          현재 목록 총 매입 예상액 합계:{" "}
          <strong>{formatKoreanAmount(filteredTotalSum)}</strong>
        </span>
      </div>
    </section>
  );
}
