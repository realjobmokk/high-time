// =============================================================================
// HighTime - Supabase 대학별 전공 연계 권장과목 직접 조회 & 충족률 계산 서비스
// - 별도 FastAPI 서버 없이 Supabase(university_electives)에서 직접 조회
// - 2022 개정 교육과정 표준 과목 사전(standardSubjects)으로 과목명 정규화
// =============================================================================

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseService';
import { normalizeStandardSubject, ElectiveCategory } from '../data/standardSubjects';

export interface DbUniversityElectiveRow {
  university: string;
  college?: string;
  department: string;
  major_track: string;
  admission_year: number;
  core_recommended: string[];
  recommended: string[];
  source_url?: string;
}

export interface NormalizedUniCurriculum {
  university: string;
  department: string;
  core: { name: string; category: ElectiveCategory; aliases: string[] }[];
  recommended: { name: string; category: ElectiveCategory; aliases: string[] }[];
  sourceUrl?: string;
}

export interface ElectiveMatchSummary {
  coreTotal: number;
  corePicked: number;
  corePercent: number;
  recTotal: number;
  recPicked: number;
  recPercent: number;
  missingCoreNames: string[];
}

/**
 * Supabase `university_electives` 테이블에서 선택한 대학·계열의 공식 권장과목 조회
 * (테이블 미생성·네트워크 오류 시 null/빈 맵 반환 → 내장 공식 데이터 폴백)
 */
export async function fetchUniversityElectivesFromDb(
  universities: string[],
  majorTrack: string
): Promise<Record<string, NormalizedUniCurriculum>> {
  if (!universities.length || !SUPABASE_URL || !SUPABASE_ANON_KEY) return {};

  try {
    const inList = universities
      .map((u) => `"${u.replace(/"/g, '')}"`)
      .join(',');
    const url =
      `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/university_electives` +
      `?university=in.(${encodeURIComponent(inList)})` +
      `&major_track=eq.${encodeURIComponent(majorTrack)}` +
      `&order=admission_year.desc`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Accept: 'application/json',
      },
    });

    if (!res.ok) return {};
    const rows = (await res.json()) as DbUniversityElectiveRow[];
    if (!Array.isArray(rows) || rows.length === 0) return {};

    const resultMap: Record<string, NormalizedUniCurriculum> = {};
    for (const row of rows) {
      if (!row.university) continue;
      // 같은 대학의 여러 학과 행이 있을 경우 핵심/권장 과목을 합집합으로 병합
      const existing = resultMap[row.university] || {
        university: row.university,
        department: row.department || '',
        core: [],
        recommended: [],
        sourceUrl: row.source_url,
      };

      const pushUnique = (
        arr: { name: string; category: ElectiveCategory; aliases: string[] }[],
        rawName: string
      ) => {
        const meta = normalizeStandardSubject(rawName);
        if (!arr.some((x) => x.name === meta.name)) {
          arr.push(meta);
        }
      };

      for (const c of row.core_recommended || []) pushUnique(existing.core, c);
      for (const r of row.recommended || []) pushUnique(existing.recommended, r);
      resultMap[row.university] = existing;
    }

    return resultMap;
  } catch {
    return {};
  }
}

/** 내가 담은 과목과 목표 대학 권장과목 비교해 충족률(%) 산출 */
export function computeElectiveMatchSummary(
  items: { id: string; name: string; level: 'core' | 'recommended'; picked: boolean }[]
): ElectiveMatchSummary {
  const coreItems = items.filter((i) => i.level === 'core');
  const recItems = items.filter((i) => i.level === 'recommended');

  const corePicked = coreItems.filter((i) => i.picked).length;
  const recPicked = recItems.filter((i) => i.picked).length;

  const corePercent =
    coreItems.length > 0 ? Math.round((corePicked / coreItems.length) * 100) : 0;
  const recPercent =
    recItems.length > 0 ? Math.round((recPicked / recItems.length) * 100) : 0;

  const missingCoreNames = coreItems.filter((i) => !i.picked).map((i) => i.name);

  return {
    coreTotal: coreItems.length,
    corePicked,
    corePercent,
    recTotal: recItems.length,
    recPicked,
    recPercent,
    missingCoreNames,
  };
}
