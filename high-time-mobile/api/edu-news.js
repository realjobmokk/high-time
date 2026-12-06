// =============================================================================
// Vercel Serverless Function: 실시간 교육·입시 뉴스 RSS 파서 (썸네일·요약 포함)
// - 엔드포인트: GET /api/edu-news?category=all|suneung|susi|policy
// - 1순위: Bing News 한국어 RSS (기사 썸네일 <News:Image> + 본문 요약 + 언론사 포함)
// - 2순위: Google News 한국어 RSS 폴백
// =============================================================================

const BING_QUERIES = {
  all: '대학입시 수능 수시 고등학교',
  suneung: '수능 정시 모의평가 대학입시',
  susi: '수시 학생부종합전형 생기부 내신',
  policy: '교육부 고교학점제 고등학교 교육정책',
};

const GOOGLE_QUERIES = {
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

function extractOriginalLink(rawLink) {
  const decoded = decodeHtmlEntities(rawLink);
  try {
    const u = new URL(decoded);
    const target = u.searchParams.get('url');
    if (target && target.startsWith('http')) return target;
  } catch {}
  return decoded;
}

function parseBingRssXml(xml, category) {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  for (let i = 0; i < itemMatches.length && items.length < 20; i++) {
    const block = itemMatches[i];
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const rawDesc = (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '';
    const rawPubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '';
    const rawSource = (block.match(/<News:Source>([\s\S]*?)<\/News:Source>/) || [])[1] || '';
    const rawImage = (block.match(/<News:Image>([\s\S]*?)<\/News:Image>/) || [])[1] || '';

    const title = decodeHtmlEntities(rawTitle);
    const summary = decodeHtmlEntities(rawDesc);
    const source = decodeHtmlEntities(rawSource) || '교육 뉴스';
    const link = extractOriginalLink(rawLink);
    let thumbnailUrl = decodeHtmlEntities(rawImage);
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
      publishedAt: formatRelativePubDate(rawPubDate),
      category,
    });
  }

  return items;
}

function parseGoogleRssXml(xml, category) {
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
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`).length).trim();
    }
    if (!title || !link) continue;

    items.push({
      id: `gnews-${category}-${i}-${Date.parse(rawPubDate) || i}`,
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
    const category = BING_QUERIES[rawCat] ? rawCat : 'all';

    // 1순위: Bing News RSS (실제 기사 썸네일 이미지 + 요약 포함)
    try {
      const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
        BING_QUERIES[category]
      )}&format=rss&mkt=ko-KR`;
      const bingRes = await fetch(bingUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HighTimeNewsBot/1.0)' },
      });
      if (bingRes.ok) {
        const xml = await bingRes.text();
        const items = parseBingRssXml(xml, category);
        if (items.length > 0) {
          return res.status(200).json({ items, category });
        }
      }
    } catch {}

    // 2순위: Google News RSS 폴백
    const googleUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      GOOGLE_QUERIES[category]
    )}&hl=ko&gl=KR&ceid=KR:ko`;
    const gRes = await fetch(googleUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HighTimeNewsBot/1.0)' },
    });
    if (gRes.ok) {
      const xml = await gRes.text();
      const items = parseGoogleRssXml(xml, category);
      return res.status(200).json({ items, category });
    }

    return res.status(502).json({ error: '교육 뉴스 피드를 불러오지 못했습니다.', items: [] });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || '뉴스 서버 처리 중 오류가 발생했습니다.',
      items: [],
    });
  }
};
