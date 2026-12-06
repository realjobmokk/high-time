// =============================================================================
// HighTime - 대학·전공별 공식 권장 선택과목 실시간 조회 서비스
// - Vercel Serverless Function(/api/university-electives, Gemini + Google Search) 호출
// - 조회 결과를 로컬 스토리지에 캐싱해 중복 요청 없이 즉시 재사용
// =============================================================================

export interface DynamicUniSubjectItem {
  name: string;
  category: '일반선택' | '진로선택' | '융합선택';
  reason: string;
}

export interface DynamicUniElectiveResult {
  university: string;
  major: string;
  core: DynamicUniSubjectItem[];
  recommended: DynamicUniSubjectItem[];
  sourceNote: string;
  fetchedAt: number;
}

const CACHE_KEY = 'hightime_uni_elective_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14일 캐시 유지

function makeCacheKey(university: string, major: string): string {
  return `${university.trim()}__${major.trim()}`;
}

function readCacheMap(): Record<string, DynamicUniElectiveResult> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    }
  } catch {}
  return {};
}

function writeCacheEntry(key: string, entry: DynamicUniElectiveResult): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const map = readCacheMap();
      map[key] = entry;
      localStorage.setItem(CACHE_KEY, JSON.stringify(map));
    }
  } catch {}
}

export function getCachedUniversityElectives(
  university: string,
  major: string
): DynamicUniElectiveResult | null {
  const key = makeCacheKey(university, major);
  const entry = readCacheMap()[key];
  if (!entry) return null;
  if (Date.now() - (entry.fetchedAt || 0) > CACHE_TTL_MS) return null;
  return entry;
}

/** 서버리스 API(/api/university-electives)로 모든 대학·전공의 권장 선택과목 실시간 검색 */
export async function fetchUniversityElectives(
  university: string,
  major: string
): Promise<DynamicUniElectiveResult | null> {
  const uni = university.trim();
  const maj = major.trim() || '자유전공';
  if (!uni) return null;

  const cached = getCachedUniversityElectives(uni, maj);
  if (cached) return cached;

  const isLocalHost =
    typeof window !== 'undefined' &&
    Boolean(window.location?.hostname) &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const endpoint =
    typeof window !== 'undefined' && window.location?.origin && !isLocalHost
      ? '/api/university-electives'
      : 'https://high-time26.vercel.app/api/university-electives';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ university: uni, major: maj }),
    });

    if (!response.ok) return null;
    const data = await response.json();
    if (!data || (!Array.isArray(data.core) && !Array.isArray(data.recommended))) {
      return null;
    }

    const result: DynamicUniElectiveResult = {
      university: uni,
      major: maj,
      core: Array.isArray(data.core) ? data.core : [],
      recommended: Array.isArray(data.recommended) ? data.recommended : [],
      sourceNote: String(data.sourceNote || `${uni} ${maj} 권장 과목 검색 결과`),
      fetchedAt: Date.now(),
    };
    writeCacheEntry(makeCacheKey(uni, maj), result);
    return result;
  } catch {
    return null;
  }
}
