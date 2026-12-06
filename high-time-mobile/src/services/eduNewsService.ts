// =============================================================================
// HighTime - 실시간 교육·입시 뉴스 조회 서비스
// - 1순위: Vercel 서버리스 API (/api/edu-news) 호출
// - 2순위(네이티브 폴백): Google News 한국어 RSS 직접 파싱
// =============================================================================

import { Platform } from 'react-native';

export type EduNewsCategory = 'all' | 'suneung' | 'susi' | 'policy';

export interface EduNewsItem {
  id: string;
  title: string;
  source: string;
  link: string;
  publishedAt: string;
  category: EduNewsCategory;
}

const NATIVE_RSS_QUERIES: Record<EduNewsCategory, string> = {
  all: '(대입 OR 수능 OR 수시 OR 고교학점제 OR 교육부) when:7d',
  suneung: '(수능 OR 정시 OR 모의평가 OR 대학입시) when:14d',
  susi: '(수시 OR 학생부종합전형 OR 생기부 OR 내신) when:14d',
  policy: '(교육부 OR 고교학점제 OR 고등학교 정책) when:14d',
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

function parseRssDirect(xml: string, category: EduNewsCategory): EduNewsItem[] {
  const items: EduNewsItem[] = [];
  const matches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  for (let i = 0; i < matches.length && items.length < 20; i++) {
    const block = matches[i];
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const rawPubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    const rawSource = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';

    let title = decodeEntities(rawTitle);
    const source = decodeEntities(rawSource) || '교육 뉴스';
    const link = decodeEntities(rawLink);
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`).length).trim();
    }
    if (!title || !link) continue;

    items.push({
      id: `rss-${category}-${i}-${Date.parse(rawPubDate) || i}`,
      title,
      source,
      link,
      publishedAt: formatPubDate(rawPubDate),
      category,
    });
  }
  return items;
}

/** 교육·입시 최신 뉴스 목록 조회 */
export async function fetchEduNews(category: EduNewsCategory = 'all'): Promise<EduNewsItem[]> {
  const isBrowser = typeof window !== 'undefined' && typeof window.location !== 'undefined';
  const isLocalhost =
    isBrowser &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const endpoint =
    isBrowser && !isLocalhost
      ? `/api/edu-news?category=${category}`
      : `https://high-time26.vercel.app/api/edu-news?category=${category}`;

  // 1순위: Vercel 서버리스 API 호출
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
    // 폴백으로 진행
  }

  // 2순위(네이티브 전용 폴백): CORS 제약 없는 iOS/Android에서 구글 뉴스 RSS 직접 조회
  if (Platform.OS !== 'web') {
    try {
      const q = NATIVE_RSS_QUERIES[category];
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
        q
      )}&hl=ko&gl=KR&ceid=KR:ko`;
      const rssRes = await fetch(rssUrl);
      if (rssRes.ok) {
        const xml = await rssRes.text();
        return parseRssDirect(xml, category);
      }
    } catch {
      // 무시
    }
  }

  return [];
}
