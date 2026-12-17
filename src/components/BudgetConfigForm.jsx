import { useState } from 'react';
import { Loader2, Save, SlidersHorizontal } from 'lucide-react';
import { formatKoreanAmount } from '../utils/formatters';

const BUDGET_PRESETS = [
  { label: '20억', value: 200000 },
  { label: '30억', value: 300000 },
  { label: '40억', value: 400000 },
  { label: '50억', value: 500000 },
];

export default function BudgetConfigForm({ config, onUpdateBudget }) {
  const currentBudget = Number(config?.totalBudget) || 300000;
  const [draftInput, setDraftInput] = useState(null);
  const [saving, setSaving] = useState(false);

  const inputValue = draftInput !== null ? draftInput : String(currentBudget);
  const parsedBudget = Math.round(Number(inputValue.replace(/,/g, '')));
  const isValid = Number.isFinite(parsedBudget) && parsedBudget > 0;
  const isChanged = isValid && parsedBudget !== currentBudget;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isValid || !isChanged || saving) return;

    setSaving(true);
    try {
      await onUpdateBudget(parsedBudget);
      setDraftInput(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="budget-form-panel" aria-label="총 매입 예산 설정">
      <form className="budget-form-layout" onSubmit={handleSubmit}>
        <div className="budget-form-info">
          <h2 className="budget-form-title">
            <SlidersHorizontal size={16} />
            법인 총 매입 예산 설정
          </h2>
          <span className="budget-form-meta">
            금액은 만 원 단위로 저장되며, 변경 즉시 KPI 및 예산 소진율 차트에 반영됩니다.
          </span>
        </div>

        <div className="budget-form-controls">
          <div className="preset-group" aria-label="예산 빠른 설정">
            {BUDGET_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                className="btn-preset"
                onClick={() => setDraftInput(String(preset.value))}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="budget-input-group">
            <input
              id="total-budget-input"
              type="number"
              min="1000"
              step="1000"
              className="budget-input tabular-nums"
              value={inputValue}
              onChange={(e) => setDraftInput(e.target.value)}
              aria-label="총 매입 예산(만 원)"
            />
            <span className="budget-unit">만 원</span>
          </div>

          <span className="budget-preview-chip tabular-nums" aria-live="polite">
            {isValid ? formatKoreanAmount(parsedBudget) : '유효한 금액 입력'}
          </span>

          <button
            id="btn-save-budget"
            type="submit"
            className="btn-primary"
            disabled={!isChanged || saving}
          >
            {saving ? (
              <>
                <Loader2 size={14} className="spin" />
                저장 중
              </>
            ) : (
              <>
                <Save size={14} />
                예산 반영
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
