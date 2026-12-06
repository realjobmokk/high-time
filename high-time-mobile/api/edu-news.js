// =============================================================================
// Vercel Serverless Function: 실시간 교육·입시 뉴스 RSS 파서
// - 엔드포인트: GET /api/edu-news?category=all|suneung|susi|policy
// - 무료 구글 뉴스(한국어) RSS를 서버에서 파싱해 JSON으로 반환 (15분 캐시)
// =============================================================================

const CATEGORY_QUERIES = {
  all: '(대입 OR 수능 OR 수시 OR 고교학점제 OR 교육부) when:7d',
  suneung: '(수능 OR 정시 OR 모의평가 OR 대학입시) when:14d',
  susi: '(수시 OR 학생부종합전형 OR 생기부 OR 내신) when:14d',
  policy: '(교육부 OR 고교학점제 OR 고등학교 정책) when:14d',
};

function decodeHtmlEntities(str) {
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

function formatRelativePubDate(pubDateStr) {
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

function parseRssXml(xml, category) {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  for (let i = 0; i < itemMatches.length && items.length < 20; i++) {
    const block = itemMatches[i];
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const rawPubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    const rawSource = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '';

    let title = decodeHtmlEntities(rawTitle);
    const source = decodeHtmlEntities(rawSource) || '교육 뉴스';
    const link = decodeHtmlEntities(rawLink);

    // 구글 뉴스 제목 끝의 " - 언론사명" 중복 제거
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`).length).trim();
    }

    if (!title || !link) continue;

    items.push({
      id: `news-${category}-${i}-${Date.parse(rawPubDate) || i}`,
      title,
      source,
      link,
      publishedAt: formatRelativePubDate(rawPubDate),
      category,
    });
  }

  return items;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const rawCat = String(req.query?.category || 'all').toLowerCase();
    const category = CATEGORY_QUERIES[rawCat] ? rawCat : 'all';
    const query = CATEGORY_QUERIES[category];
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      query
    )}&hl=ko&gl=KR&ceid=KR:ko`;

    const rssRes = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; HighTimeNewsBot/1.0)',
      },
    });

    if (!rssRes.ok) {
      return res.status(502).json({ error: '교육 뉴스 피드를 불러오지 못했습니다.', items: [] });
    }

    const xml = await rssRes.text();
    const items = parseRssXml(xml, category);

    return res.status(200).json({ items, category });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || '뉴스 서버 처리 중 오류가 발생했습니다.',
      items: [],
    });
  }
};
