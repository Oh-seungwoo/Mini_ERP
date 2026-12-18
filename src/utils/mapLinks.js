/**
 * Google Maps 임베드/외부 검색 링크 생성 유틸리티 (API 키 불필요)
 */

export const DAEGU_LAWD_CD_MAP = {
  27110: "대구광역시 중구",
  27140: "대구광역시 동구",
  27170: "대구광역시 서구",
  27200: "대구광역시 남구",
  27230: "대구광역시 북구",
  27260: "대구광역시 수성구",
  27290: "대구광역시 달서구",
  27710: "대구광역시 달성군",
  27720: "대구광역시 군위군",
};

/**
 * 매물 정보와 법정동코드를 조합해 Google Maps 검색 쿼리 생성
 * @param {object} item - 매물 항목
 * @param {string} [lawdCd='27260'] - 5자리 법정동 코드
 * @param {'apt'|'jibun'} [mode='apt'] - 검색 기준 ('apt': 단지명 기준, 'jibun': 지번 기준)
 */
export function buildGoogleMapQuery(item, lawdCd = "27260", mode = "apt") {
  const code = String(lawdCd || "27260").trim();
  const sigungu = DAEGU_LAWD_CD_MAP[code] || "";
  const umdNm = String(item?.umdNm || "").trim();
  const aptNm = String(item?.aptNm || "").trim();
  const jibun = String(item?.jibun || "").trim();

  const target = mode === "jibun" ? jibun || aptNm : aptNm || jibun;

  return [sigungu, umdNm, target].filter(Boolean).join(" ");
}

/**
 * Google Maps iframe 임베드 URL 반환
 */
export function getGoogleMapsEmbedUrl(
  item,
  lawdCd = "27260",
  mode = "apt",
  zoom = 16,
) {
  const query = buildGoogleMapQuery(item, lawdCd, mode);
  return `https://maps.google.com/maps?q=${encodeURIComponent(
    query,
  )}&hl=ko&z=${zoom}&ie=UTF8&output=embed`;
}

/**
 * Google 지도 새 탭 외부 검색 URL 반환
 */
export function getGoogleMapsExternalUrl(item, lawdCd = "27260", mode = "apt") {
  const query = buildGoogleMapQuery(item, lawdCd, mode);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query,
  )}`;
}
