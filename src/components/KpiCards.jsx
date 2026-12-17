import { AlertTriangle, CheckCircle2, ShieldAlert, Wallet } from 'lucide-react';
import {
  formatKoreanAmount,
  formatManwon,
  formatPercent,
} from '../utils/formatters';

export default function KpiCards({ config, items }) {
  const totalBudget = Number(config?.totalBudget) || 0;
  const warningThreshold = Number(config?.warningThreshold) || 0.8;
  const extraCostRate = Number(config?.extraCostRate) || 0.13;

  const confirmedItems = items.filter((item) => item.status === '매입확정');
  const confirmedDealSum = confirmedItems.reduce(
    (sum, item) => sum + (Number(item.dealAmount) || 0),
    0
  );
  const confirmedExtraSum = confirmedItems.reduce(
    (sum, item) => sum + (Number(item.estExtraCost) || 0),
    0
  );
  const confirmedTotal = confirmedItems.reduce(
    (sum, item) => sum + (Number(item.totalCost) || 0),
    0
  );

  const remainingBudget = totalBudget - confirmedTotal;
  const burnRate = totalBudget > 0 ? (confirmedTotal / totalBudget) * 100 : 0;

  const isOverBudget = remainingBudget < 0 || burnRate > 100;
  const isWarning = !isOverBudget && burnRate > warningThreshold * 100;

  const statusTone = isOverBudget ? 'danger' : isWarning ? 'warning' : 'healthy';
  const progressWidth = Math.min(Math.max(burnRate, 0), 100);
  const thresholdPercent = Math.min(Math.max(warningThreshold * 100, 0), 100);

  return (
    <section className="kpi-grid" aria-label="핵심 재무 지표">
      {/* 1. 총 매입 예산 */}
      <article className="kpi-card" id="kpi-total-budget">
        <div className="kpi-card-top">
          <span className="kpi-label">총 매입 예산</span>
          <span className="kpi-badge neutral">
            <Wallet size={12} />
            부대비용 {(extraCostRate * 100).toFixed(1)}%
          </span>
        </div>
        <div className="kpi-value tabular-nums">
          {formatKoreanAmount(totalBudget)}
        </div>
        <div className="kpi-sub tabular-nums">
          <span>기준 단가 단위</span>
          <span>{formatManwon(totalBudget)}</span>
        </div>
      </article>

      {/* 2. 확정 집행액 */}
      <article className="kpi-card" id="kpi-confirmed-spend">
        <div className="kpi-card-top">
          <span className="kpi-label">확정 집행액</span>
          <span className="kpi-badge healthy">
            <CheckCircle2 size={12} />
            매입확정 {confirmedItems.length}건
          </span>
        </div>
        <div className="kpi-value tabular-nums">
          {formatKoreanAmount(confirmedTotal)}
        </div>
        <div className="kpi-sub tabular-nums">
          <span>실거래 {formatKoreanAmount(confirmedDealSum)}</span>
          <span>부대비용 {formatKoreanAmount(confirmedExtraSum)}</span>
        </div>
      </article>

      {/* 3. 잔여 예산 */}
      <article
        className={`kpi-card ${isOverBudget ? 'is-danger' : ''}`}
        id="kpi-remaining-budget"
      >
        <div className="kpi-card-top">
          <span className="kpi-label">잔여 예산</span>
          {isOverBudget ? (
            <span className="kpi-badge danger">
              <ShieldAlert size={12} />
              예산 초과
            </span>
          ) : (
            <span className="kpi-badge neutral">집행 가능</span>
          )}
        </div>
        <div
          className={`kpi-value tabular-nums ${
            isOverBudget ? 'is-danger' : 'is-healthy'
          }`}
        >
          {formatKoreanAmount(remainingBudget)}
        </div>
        <div className="kpi-sub tabular-nums">
          <span>{isOverBudget ? '초과 집행 금액' : '예산 대비 여유분'}</span>
          <span>{formatManwon(remainingBudget)}</span>
        </div>
      </article>

      {/* 4. 예산 소진율(%) */}
      <article
        className={`kpi-card ${
          isOverBudget ? 'is-danger' : isWarning ? 'is-warning' : ''
        }`}
        id="kpi-burn-rate"
      >
        <div className="kpi-card-top">
          <span className="kpi-label">예산 소진율</span>
          {isOverBudget ? (
            <span className="kpi-badge danger">
              <ShieldAlert size={12} />
              100% 초과 경고
            </span>
          ) : isWarning ? (
            <span className="kpi-badge warning">
              <AlertTriangle size={12} />
              {thresholdPercent.toFixed(0)}% 초과 주의
            </span>
          ) : (
            <span className="kpi-badge healthy">정상 집행</span>
          )}
        </div>
        <div
          className={`kpi-value tabular-nums ${
            isOverBudget
              ? 'is-danger'
              : isWarning
              ? 'is-warning'
              : ''
          }`}
        >
          {formatPercent(burnRate, 1)}
        </div>
        <div className="burn-track-wrap">
          <div className="burn-track" role="progressbar" aria-valuenow={Math.round(burnRate)} aria-valuemin={0} aria-valuemax={100}>
            <div
              className={`burn-fill ${statusTone}`}
              style={{ width: `${progressWidth}%` }}
            />
          </div>
          <div
            className="burn-threshold-mark"
            style={{ left: `${thresholdPercent}%` }}
            title={`경고 기준선 ${thresholdPercent.toFixed(0)}%`}
          />
        </div>
        <div className="kpi-sub tabular-nums">
          <span>경고 기준 {thresholdPercent.toFixed(0)}%</span>
          <span>
            {confirmedItems.length} / {items.length}건 확정
          </span>
        </div>
      </article>
    </section>
  );
}
