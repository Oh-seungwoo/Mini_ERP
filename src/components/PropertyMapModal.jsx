import { useEffect, useState } from "react";
import { ExternalLink, MapPin, X } from "lucide-react";
import { formatKoreanAmount } from "../utils/formatters";
import {
  buildGoogleMapQuery,
  getGoogleMapsEmbedUrl,
  getGoogleMapsExternalUrl,
} from "../utils/mapLinks";

export default function PropertyMapModal({
  item,
  lawdCd = "27260",
  extraCostRate = 0.13,
  onClose,
}) {
  // 매물이 바뀌거나 모달이 다시 열릴 때 기본 검색 기준을 'apt'로 자동 초기화
  const [modeState, setModeState] = useState({ itemId: null, mode: "apt" });
  const mode = modeState.itemId === item?.id ? modeState.mode : "apt";

  function handleChangeMode(nextMode) {
    if (!item) return;
    setModeState({ itemId: item.id, mode: nextMode });
  }

  // ESC 키 닫기 + 모달 오픈 중 배경 스크롤 잠금 및 원복
  useEffect(() => {
    if (!item) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const query = buildGoogleMapQuery(item, lawdCd, mode);
  const embedUrl = getGoogleMapsEmbedUrl(item, lawdCd, mode, 16);
  const externalUrl = getGoogleMapsExternalUrl(item, lawdCd, mode);
  const extraRateLabel = `${(Number(extraCostRate || 0.13) * 100).toFixed(1)}%`;

  const styles = {
    backdrop: {
      position: "fixed",
      inset: 0,
      zIndex: 110,
      backgroundColor: "rgba(15, 23, 42, 0.58)",
      backdropFilter: "blur(2px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
    },
    dialog: {
      width: "100%",
      maxWidth: "780px",
      maxHeight: "92vh",
      overflowY: "auto",
      backgroundColor: "#ffffff",
      borderRadius: "14px",
      border: "1px solid #e5dfd2",
      boxShadow: "0 20px 48px rgba(20, 33, 61, 0.24)",
      display: "flex",
      flexDirection: "column",
    },
    header: {
      padding: "18px 22px 14px",
      borderBottom: "1px solid #f0ece3",
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: "12px",
    },
    titleRow: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      fontSize: "18px",
      fontWeight: 800,
      color: "#14213d",
      letterSpacing: "-0.02em",
    },
    metaText: {
      margin: "5px 0 0",
      fontSize: "12.5px",
      color: "#5b6475",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "6px",
    },
    idTag: {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: "11.5px",
      fontWeight: 700,
      color: "#4a5568",
      backgroundColor: "#f4f1ea",
      padding: "2px 7px",
      borderRadius: "4px",
    },
    closeBtn: {
      border: "1px solid #d3cbb9",
      backgroundColor: "#ffffff",
      color: "#14213d",
      borderRadius: "8px",
      width: "34px",
      height: "34px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      cursor: "pointer",
      flexShrink: 0,
    },
    summaryBar: {
      padding: "12px 22px",
      backgroundColor: "#faf8f4",
      borderBottom: "1px solid #f0ece3",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
    },
    costGroup: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "18px",
      fontVariantNumeric: "tabular-nums",
    },
    costItem: {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    costLabel: {
      fontSize: "11.5px",
      fontWeight: 600,
      color: "#768092",
    },
    costValue: {
      fontSize: "14px",
      fontWeight: 700,
      color: "#14213d",
    },
    costExtra: {
      fontSize: "14px",
      fontWeight: 700,
      color: "#b85d19",
    },
    costTotal: {
      fontSize: "15px",
      fontWeight: 800,
      color: "#0f766e",
    },
    toggleGroup: {
      display: "inline-flex",
      padding: "3px",
      borderRadius: "8px",
      backgroundColor: "#ede8dc",
      border: "1px solid #e0d9c8",
      gap: "3px",
    },
    toggleBtn: (active) => ({
      border: "none",
      borderRadius: "6px",
      padding: "6px 12px",
      fontSize: "12.5px",
      fontWeight: 700,
      cursor: "pointer",
      backgroundColor: active ? "#14213d" : "transparent",
      color: active ? "#ffffff" : "#4a5568",
      transition: "all 0.15s ease",
    }),
    mapContainer: {
      padding: "16px 22px",
      backgroundColor: "#ffffff",
    },
    iframe: {
      width: "100%",
      height: "420px",
      border: "1px solid #e5dfd2",
      borderRadius: "10px",
      display: "block",
      backgroundColor: "#f4f1ea",
    },
    footer: {
      padding: "13px 22px 16px",
      borderTop: "1px solid #f0ece3",
      backgroundColor: "#faf8f4",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
    },
    queryText: {
      fontSize: "12.5px",
      color: "#4a5568",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      wordBreak: "keep-all",
    },
    externalLink: {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "7px 13px",
      borderRadius: "7px",
      backgroundColor: "#14213d",
      color: "#ffffff",
      fontSize: "12.5px",
      fontWeight: 600,
      textDecoration: "none",
      whiteSpace: "nowrap",
    },
  };

  return (
    <div
      id="property-map-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="property-map-modal-title"
      style={styles.backdrop}
      onClick={() => onClose?.()}
    >
      <div
        id="property-map-modal"
        style={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. 헤더 */}
        <div style={styles.header}>
          <div>
            <h2 id="property-map-modal-title" style={styles.titleRow}>
              <MapPin size={19} color="#b85d19" />
              <span>{item.aptNm}</span>
            </h2>
            <p style={styles.metaText}>
              <span style={styles.idTag}>{item.id}</span>
              <span>
                {item.umdNm} {item.jibun}
              </span>
              <span>·</span>
              <span>전용 {Number(item.excluUseAr).toFixed(2)}㎡</span>
              <span>·</span>
              <span>{item.floor}층</span>
              <span>·</span>
              <span>{item.buildYear}년 준공</span>
            </p>
          </div>
          <button
            id="btn-close-map-modal"
            type="button"
            style={styles.closeBtn}
            onClick={() => onClose?.()}
            aria-label="지도 모달 닫기"
          >
            <X size={17} />
          </button>
        </div>

        {/* 2. 요약 바 + 3. 검색 기준 전환 토글 */}
        <div style={styles.summaryBar}>
          <div style={styles.costGroup}>
            <div style={styles.costItem}>
              <span style={styles.costLabel}>실거래가</span>
              <span style={styles.costValue}>
                {formatKoreanAmount(item.dealAmount)}
              </span>
            </div>
            <div style={styles.costItem}>
              <span style={styles.costLabel}>
                예상 부대비용 ({extraRateLabel})
              </span>
              <span style={styles.costExtra}>
                +{formatKoreanAmount(item.estExtraCost)}
              </span>
            </div>
            <div style={styles.costItem}>
              <span style={styles.costLabel}>총 매입 예상액</span>
              <span style={styles.costTotal}>
                {formatKoreanAmount(item.totalCost)}
              </span>
            </div>
          </div>

          <div
            style={styles.toggleGroup}
            role="group"
            aria-label="지도 검색 기준 선택"
          >
            <button
              id="map-mode-apt"
              type="button"
              style={styles.toggleBtn(mode === "apt")}
              aria-pressed={mode === "apt"}
              onClick={() => handleChangeMode("apt")}
            >
              단지명 기준
            </button>
            <button
              id="map-mode-jibun"
              type="button"
              style={styles.toggleBtn(mode === "jibun")}
              aria-pressed={mode === "jibun"}
              onClick={() => handleChangeMode("jibun")}
            >
              지번 기준
            </button>
          </div>
        </div>

        {/* 4. Google Maps iframe 영역 */}
        <div style={styles.mapContainer}>
          <iframe
            key={embedUrl}
            src={embedUrl}
            title={`${item.aptNm} 위치 지도 (${
              mode === "apt" ? "단지명 기준" : "지번 기준"
            })`}
            loading="lazy"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
            style={styles.iframe}
          />
        </div>

        {/* 5. 하단 푸터 */}
        <div style={styles.footer}>
          <span id="map-modal-query" style={styles.queryText}>
            <MapPin size={14} color="#768092" />
            <span>검색 위치: {query}</span>
          </span>
          <a
            id="map-modal-external-link"
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={styles.externalLink}
          >
            <span>Google 지도 새 탭에서 크게 보기</span>
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </div>
  );
}
