import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatKoreanAmount,
  formatPercent,
  formatShortKoreanAmount,
} from '../utils/formatters';

function DonutTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0];
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{entry.name}</div>
      <div className="chart-tooltip-row tabular-nums">
        <span>금액</span>
        <strong>{formatKoreanAmount(entry.value)}</strong>
      </div>
    </div>
  );
}

function BarTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">
        {row?.fullLabel || label}
        {row?.count ? ` (${row.count}건 평균)` : ''}
      </div>
      <div className="chart-tooltip-row tabular-nums">
        <span>실거래가</span>
        <strong>{formatKoreanAmount(row?.dealAmount || 0)}</strong>
      </div>
      <div className="chart-tooltip-row tabular-nums">
        <span>예상 부대비용</span>
        <strong>{formatKoreanAmount(row?.estExtraCost || 0)}</strong>
      </div>
      <div
        className="chart-tooltip-row tabular-nums"
        style={{
          marginTop: 6,
          paddingTop: 6,
          borderTop: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        <span>총 매입 예상액</span>
        <strong>{formatKoreanAmount(row?.totalCost || 0)}</strong>
      </div>
    </div>
  );
}

export default function BudgetCharts({ config, items }) {
  const [barMode, setBarMode] = useState('dong'); // 'dong' | 'top8' | 'confirmed'

  const totalBudget = Number(config?.totalBudget) || 0;
  const warningThreshold = Number(config?.warningThreshold) || 0.8;
  const extraCostRate = Number(config?.extraCostRate) || 0.13;

  // 1. 예산 집행 현황 도넛 차트 데이터
  const donutSummary = useMemo(() => {
    const confirmed = items.filter((item) => item.status === '매입확정');
    const dealSum = confirmed.reduce((acc, i) => acc + (Number(i.dealAmount) || 0), 0);
    const extraSum = confirmed.reduce((acc, i) => acc + (Number(i.estExtraCost) || 0), 0);
    const totalSpent = confirmed.reduce((acc, i) => acc + (Number(i.totalCost) || 0), 0);
    const remaining = totalBudget - totalSpent;
    const burnRate = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
    const isOverBudget = remaining < 0;
    const isWarning = !isOverBudget && burnRate > warningThreshold * 100;

    const slices = isOverBudget
      ? [
          { name: '예산 내 집행액', value: Math.max(totalBudget, 0), color: '#14213D' },
          { name: '예산 초과액', value: Math.abs(remaining), color: '#C81E1E' },
        ]
      : [
          { name: '확정 실거래가', value: dealSum, color: '#14213D' },
          {
            name: `확정 부대비용 (${(extraCostRate * 100).toFixed(0)}%)`,
            value: extraSum,
            color: '#C96C24',
          },
          { name: '잔여 예산', value: Math.max(remaining, 0), color: '#E5DFD2' },
        ];

    const nonZeroSlices = slices.filter((s) => s.value > 0);
    return {
      dealSum,
      extraSum,
      totalSpent,
      remaining,
      burnRate,
      isOverBudget,
      isWarning,
      chartSlices:
        nonZeroSlices.length > 0
          ? nonZeroSlices
          : [{ name: '미배정', value: 1, color: '#E5DFD2' }],
    };
  }, [items, totalBudget, warningThreshold, extraCostRate]);

  // 2. 법정동별 평균 / 주요 매물별 비교 막대 차트 데이터
  const barData = useMemo(() => {
    if (barMode === 'dong') {
      const grouped = new Map();
      items.forEach((item) => {
        const key = item.umdNm || '기타';
        if (!grouped.has(key)) {
          grouped.set(key, { dealSum: 0, extraSum: 0, totalSum: 0, count: 0 });
        }
        const entry = grouped.get(key);
        entry.dealSum += Number(item.dealAmount) || 0;
        entry.extraSum += Number(item.estExtraCost) || 0;
        entry.totalSum += Number(item.totalCost) || 0;
        entry.count += 1;
      });

      return Array.from(grouped.entries())
        .map(([dong, stats]) => ({
          name: dong,
          fullLabel: dong,
          dealAmount: Math.round(stats.dealSum / stats.count),
          estExtraCost: Math.round(stats.extraSum / stats.count),
          totalCost: Math.round(stats.totalSum / stats.count),
          count: stats.count,
        }))
        .sort((a, b) => b.totalCost - a.totalCost)
        .slice(0, 9);
    }

    const source =
      barMode === 'confirmed'
        ? items.filter((item) => item.status === '매입확정')
        : items;

    return [...source]
      .sort((a, b) => (Number(b.totalCost) || 0) - (Number(a.totalCost) || 0))
      .slice(0, 8)
      .map((item) => ({
        name:
          item.aptNm.length > 8
            ? `${item.aptNm.slice(0, 8)}…`
            : item.aptNm,
        fullLabel: `${item.aptNm} (${item.umdNm} · ${item.id})`,
        dealAmount: Number(item.dealAmount) || 0,
        estExtraCost: Number(item.estExtraCost) || 0,
        totalCost: Number(item.totalCost) || 0,
      }));
  }, [items, barMode]);

  return (
    <section className="charts-grid" aria-label="예산 및 매물 시각화 차트">
      {/* 좌측: 예산 집행 현황 도넛 차트 */}
      <article className="panel" id="chart-budget-status">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">예산 집행 현황</h2>
            <p className="panel-desc">총 매입 예산 대비 확정 집행액 및 잔여 예산 비중</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="donut-wrap">
            <div className="donut-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutSummary.chartSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={94}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {donutSummary.chartSlices.map((slice) => (
                      <Cell key={slice.name} fill={slice.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<DonutTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center-label">
                <span className="donut-center-caption">예산 소진율</span>
                <span
                  className={`donut-center-value tabular-nums ${
                    donutSummary.isOverBudget
                      ? 'is-danger'
                      : donutSummary.isWarning
                      ? 'is-warning'
                      : ''
                  }`}
                >
                  {formatPercent(donutSummary.burnRate, 1)}
                </span>
              </div>
            </div>

            <div className="donut-legend-list tabular-nums">
              <div className="donut-legend-row">
                <span className="legend-left">
                  <span className="legend-swatch" style={{ background: '#14213D' }} />
                  확정 실거래가 합계
                </span>
                <span className="legend-right">
                  {formatKoreanAmount(donutSummary.dealSum)}
                </span>
              </div>
              <div className="donut-legend-row">
                <span className="legend-left">
                  <span className="legend-swatch" style={{ background: '#C96C24' }} />
                  확정 예상 부대비용 ({(extraCostRate * 100).toFixed(1)}%)
                </span>
                <span className="legend-right">
                  {formatKoreanAmount(donutSummary.extraSum)}
                </span>
              </div>
              <div className="donut-legend-row">
                <span className="legend-left">
                  <span
                    className="legend-swatch"
                    style={{
                      background: donutSummary.isOverBudget ? '#C81E1E' : '#D5CEBF',
                    }}
                  />
                  {donutSummary.isOverBudget ? '예산 초과 금액' : '잔여 가용 예산'}
                </span>
                <span
                  className="legend-right"
                  style={{
                    color: donutSummary.isOverBudget ? '#C81E1E' : '#0F766E',
                  }}
                >
                  {formatKoreanAmount(donutSummary.remaining)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* 우측: 매물별 / 법정동별 매입 예상액 비교 차트 */}
      <article className="panel" id="chart-property-comparison">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">매입 예상액 구성 비교</h2>
            <p className="panel-desc">
              실거래가 기준 단가 + 법인 부대비용({(extraCostRate * 100).toFixed(1)}%) 누적 비교
            </p>
          </div>
          <div className="segmented-control" role="tablist" aria-label="차트 기준 선택">
            <button
              type="button"
              role="tab"
              aria-selected={barMode === 'dong'}
              className={`segmented-btn ${barMode === 'dong' ? 'is-active' : ''}`}
              onClick={() => setBarMode('dong')}
            >
              법정동별 평균
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={barMode === 'top8'}
              className={`segmented-btn ${barMode === 'top8' ? 'is-active' : ''}`}
              onClick={() => setBarMode('top8')}
            >
              주요 매물 TOP 8
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={barMode === 'confirmed'}
              className={`segmented-btn ${barMode === 'confirmed' ? 'is-active' : ''}`}
              onClick={() => setBarMode('confirmed')}
            >
              매입확정
            </button>
          </div>
        </div>
        <div className="panel-body">
          {barData.length === 0 ? (
            <div className="empty-state">
              현재 조건에 해당하는 매물이 없습니다. 하단 표에서 매물 상태를{' '}
              <strong>매입확정</strong>으로 변경해 보세요.
            </div>
          ) : (
            <div className="bar-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barData}
                  margin={{ top: 10, right: 12, left: 4, bottom: 20 }}
                  barSize={26}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#ECE7DC"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#4A5568', fontSize: 12, fontWeight: 500 }}
                    axisLine={{ stroke: '#E5DFD2' }}
                    tickLine={false}
                    interval={0}
                    angle={barMode === 'dong' ? 0 : -15}
                    textAnchor={barMode === 'dong' ? 'middle' : 'end'}
                    height={barMode === 'dong' ? 32 : 48}
                  />
                  <YAxis
                    tickFormatter={(val) => formatShortKoreanAmount(val)}
                    tick={{ fill: '#768092', fontSize: 11.5 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip content={<BarTooltip />} cursor={{ fill: 'rgba(20, 33, 61, 0.04)' }} />
                  <Bar
                    dataKey="dealAmount"
                    name="실거래가"
                    stackId="cost"
                    fill="#14213D"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="estExtraCost"
                    name="예상 부대비용"
                    stackId="cost"
                    fill="#C96C24"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </article>
    </section>
  );
}
