/**
 * 금액 및 날짜 포맷팅, CSV(UTF-8 BOM) 내보내기 유틸리티
 * 모든 내부 금액 연산은 '만 원' 단위 정수로 유지하고, 표시 시에만 억/만 원으로 변환합니다.
 */

export function formatKoreanAmount(manwon) {
  const num = Number(manwon);
  if (!Number.isFinite(num) || num === 0) {
    return '0만 원';
  }

  const isNegative = num < 0;
  const abs = Math.round(Math.abs(num));
  const eok = Math.floor(abs / 10000);
  const remainder = abs % 10000;
  const prefix = isNegative ? '-' : '';

  if (eok > 0 && remainder > 0) {
    return `${prefix}${eok.toLocaleString('ko-KR')}억 ${remainder.toLocaleString('ko-KR')}만 원`;
  }
  if (eok > 0) {
    return `${prefix}${eok.toLocaleString('ko-KR')}억 원`;
  }
  return `${prefix}${remainder.toLocaleString('ko-KR')}만 원`;
}

export function formatShortKoreanAmount(manwon) {
  const num = Number(manwon);
  if (!Number.isFinite(num) || num === 0) return '0';

  const isNegative = num < 0;
  const abs = Math.abs(num);
  const prefix = isNegative ? '-' : '';

  if (abs >= 10000) {
    const eokVal = abs / 10000;
    const formatted =
      eokVal >= 100
        ? Math.round(eokVal).toLocaleString('ko-KR')
        : Number(eokVal.toFixed(1)).toLocaleString('ko-KR');
    return `${prefix}${formatted}억`;
  }
  return `${prefix}${Math.round(abs).toLocaleString('ko-KR')}만`;
}

export function formatManwon(manwon) {
  const num = Number(manwon);
  if (!Number.isFinite(num)) return '0만 원';
  return `${Math.round(num).toLocaleString('ko-KR')}만 원`;
}

export function formatPercent(value, digits = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0.0%';
  return `${num.toFixed(digits)}%`;
}

export function formatPyeong(sqm) {
  const num = Number(sqm);
  if (!Number.isFinite(num) || num <= 0) return '-';
  return `${(num / 3.305785).toFixed(1)}평`;
}

export function formatDealYmd(dealYmd) {
  const str = String(dealYmd || '').trim();
  if (str.length === 6) {
    return `${str.slice(0, 4)}년 ${Number(str.slice(4, 6))}월`;
  }
  return str || '-';
}

export function getRegionName(lawdCd) {
  const map = {
    '27260': '대구광역시 수성구',
    '11680': '서울특별시 강남구',
    '11650': '서울특별시 서초구',
    '11710': '서울특별시 송파구',
    '27200': '대구광역시 남구',
    '27110': '대구광역시 중구',
    '27290': '대구광역시 달서구',
  };
  return map[String(lawdCd)] || `법정동코드 ${lawdCd}`;
}

export function formatNowDateTime() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * 필터링된 매물 목록을 UTF-8 BOM 포함 CSV로 변환하여 즉시 다운로드
 * (Excel 한글 깨짐 방지)
 */
export function exportItemsToCsv(items, filePrefix = '부동산_매입예산_ERP') {
  const headers = [
    '기준키',
    '아파트 단지명',
    '법정동',
    '지번',
    '계약일자',
    '전용면적(㎡)',
    '층수',
    '건축년도',
    '실거래가(만원)',
    '예상 부대비용(만원)',
    '총 매입 예상액(만원)',
    '검토 상태',
    '검토 메모',
    '최종 수정일시',
  ];

  const rows = items.map((item) => [
    item.id,
    item.aptNm,
    item.umdNm,
    item.jibun,
    item.dealDate,
    item.excluUseAr,
    item.floor,
    item.buildYear,
    item.dealAmount,
    item.estExtraCost,
    item.totalCost,
    item.status,
    item.memo || '',
    item.updatedAt || '',
  ]);

  const csvBody = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const blob = new Blob(['\uFEFF' + csvBody], {
    type: 'text/csv;charset=utf-8;',
  });

  const now = new Date();
  const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filePrefix}_${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
