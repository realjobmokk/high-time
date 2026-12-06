// =============================================================================
// HighTime - 실시간 교육·입시 뉴스 조회 서비스 (썸네일·요약 포함)
// - 1순위: Vercel 서버리스 API (/api/edu-news) 호출
// - 2순위(네이티브 폴백): Bing News 한국어 RSS 직접 파싱 (기사 썸네일 포함)
// =============================================================================

import { Platform } from 'react-native';

export type EduNewsCategory = 'all' | 'suneung' | 'susi' | 'policy';

export interface EduNewsItem {
  id: string;
  title: string;
  summary?: string;
  source: string;
  link: string;
  thumbnailUrl?: string;
  publishedAt: string;
  category: EduNewsCategory;
}

const BING_QUERIES: Record<EduNewsCategory, string> = {
  all: '대학입시 수능 수시 고등학교',
  suneung: '수능 정시 모의평가 대학입시',
  susi: '수시 학생부종합전형 생기부 내신',
  policy: '교육부 고교학점제 고등학교 교육정책',
};

function decodeEntities(str: string): string {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function formatPubDate(pubDateStr: string): string {
  const ts = Date.parse(pubDateStr);
  if (Number.isNaN(ts)) return '최근';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return '어제';
  if (diffDay < 7) return `${diffDay}일 전`;
  const d = new Date(ts);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function extractOriginalLink(rawLink: string): string {
  const decoded = decodeEntities(rawLink);
  try {
    const u = new URL(decoded);
    const target = u.searchParams.get('url');
    if (target && target.startsWith('http')) return target;
  } catch {}
  return decoded;
}

function parseBingRssDirect(xml: string, category: EduNewsCategory): EduNewsItem[] {
  const items: EduNewsItem[] = [];
  const matches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (let i = 0; i < matches.length && items.length < 20; i++) {
    const block = matches[i];
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const rawDesc = (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '';
    const rawPubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    const rawSource = (block.match(/<News:Source>([\s\S]*?)<\/News:Source>/) || [])[1] || '';
    const rawImage = (block.match(/<News:Image>([\s\S]*?)<\/News:Image>/) || [])[1] || '';

    const title = decodeEntities(rawTitle);
    const summary = decodeEntities(rawDesc);
    const source = decodeEntities(rawSource) || '교육 뉴스';
    const link = extractOriginalLink(rawLink);
    let thumbnailUrl = decodeEntities(rawImage);
    if (thumbnailUrl.startsWith('http://')) {
      thumbnailUrl = thumbnailUrl.replace(/^http:\/\//, 'https://');
    }

    if (!title || !link) continue;

    items.push({
      id: `bnews-${category}-${i}-${Date.parse(rawPubDate) || i}`,
      title,
      summary,
      source,
      link,
      thumbnailUrl: thumbnailUrl || undefined,
      publishedAt: formatPubDate(rawPubDate),
      category,
    });
  }
  return items;
}

/** 교육·입시 최신 뉴스 목록 조회 (썸네일·요약 포함) */
export async function fetchEduNews(category: EduNewsCategory = 'all'): Promise<EduNewsItem[]> {
  // 네이티브(iOS/Android)에서는 CORS 제약이 없으므로 Bing News RSS를 바로 조회해 썸네일 즉시 표시
  if (Platform.OS !== 'web') {
    try {
      const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
        BING_QUERIES[category]
      )}&format=rss&mkt=ko-KR`;
      const rssRes = await fetch(bingUrl);
      if (rssRes.ok) {
        const xml = await rssRes.text();
        const items = parseBingRssDirect(xml, category);
        if (items.length > 0) return items;
      }
    } catch {
      // Vercel API 폴백으로 진행
    }
  }

  const isBrowser = typeof window !== 'undefined' && typeof window.location !== 'undefined';
  const isLocalhost =
    isBrowser &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const endpoint =
    isBrowser && !isLocalhost
      ? `/api/edu-news?category=${category}`
      : `https://high-time26.vercel.app/api/edu-news?category=${category}`;

  try {
    const res = await fetch(endpoint);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const json = await res.json();
      if (Array.isArray(json?.items) && json.items.length > 0) {
        return json.items as EduNewsItem[];
      }
    }
  } catch {
    // 무시
  }

  return [];
}
