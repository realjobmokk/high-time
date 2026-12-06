// =============================================================================
// Vercel Serverless Function: 대학·전공별 공식 권장 선택과목 실시간 조회
// - 엔드포인트: POST /api/university-electives
// - Gemini + Google Search Grounding으로 실제 대학 입학처·어디가(2028 대입 / 2022 개정)
//   전공 연계 핵심·권장 이수 과목을 검색해 구조화된 JSON으로 반환합니다.
// =============================================================================

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-flash-latest'];

function buildPrompt(university, major) {
  return `당신은 대한민국 대입 진학 컨설팅 전문가입니다.
Google 검색을 사용해 "${university}"의 "${major}" 계열(또는 관련 학과)에서 발표·권장하는 고등학교 선택과목(2028 대입 / 2022 개정 교육과정 기준 전공 연계 교과이수과목)을 찾아 아래 JSON 형식으로만 답하세요.

규칙:
1. 반드시 순수 JSON 객체 하나만 출력하세요(마크다운 코드블록, 부가 설명 금지).
2. 2022 개정 교육과정 과목명(예: 대수, 미적분Ⅰ, 미적분Ⅱ, 확률과 통계, 기하, 물리학, 역학과 에너지, 화학, 생명과학, 세포와 물질대사, 지구과학, 경제, 사회와 문화, 법과 사회, 현대사회와 윤리, 정보, 인공지능 기초 등)으로 표기하세요.
3. 해당 대학이 공식적으로 핵심/권장 과목을 지정하지 않았거나 찾지 못한 경우, 해당 대학 입학처 기조와 동일 계열 주요 대학 공통 기준을 바탕으로 합리적으로 정리하고 sourceNote에 그 사실을 솔직히 명시하세요.
4. core는 2~4개, recommended는 2~4개로 간결하게 정리하세요.
5. category는 "일반선택", "진로선택", "융합선택" 중 하나로 적으세요.

출력 JSON 형식:
{
  "core": [
    { "name": "과목명", "category": "일반선택", "reason": "한 줄 추천 이유" }
  ],
  "recommended": [
    { "name": "과목명", "category": "진로선택", "reason": "한 줄 추천 이유" }
  ],
  "sourceNote": "출처 또는 기준 한 줄 요약"
}`;
}

function sanitizeList(arr) {
  if (!Array.isArray(arr)) return [];
  const validCats = new Set(['일반선택', '진로선택', '융합선택']);
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const name = String(item?.name || '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const cat = validCats.has(item?.category) ? item.category : '일반선택';
    const reason = String(item?.reason || '').trim() || '해당 대학·전공 연계 권장 교과';
    out.push({ name, category: cat, reason });
  }
  return out.slice(0, 5);
}

function extractJsonObject(rawText) {
  const cleaned = String(rawText || '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST 요청만 지원합니다.' });
  }

  try {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.EXPO_PUBLIC_GEMINI_API_KEY ||
      ''
    ).trim();

    if (!apiKey) {
      return res.status(500).json({
        error: '서버에 GEMINI_API_KEY 환경변수가 설정되지 않았습니다.',
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const university = String(body.university || '').trim();
    const major = String(body.major || '').trim() || '자유전공';

    if (!university) {
      return res.status(400).json({ error: '대학명(university)이 필요합니다.' });
    }

    const prompt = buildPrompt(university, major);
    let lastError = '대학 권장과목 조회에 실패했습니다.';

    for (const model of GEMINI_MODELS) {
      try {
        const payload = JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: {
            temperature: 0.2,
          },
        });

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
          }
        );

        const data = await response.json();
        if (!response.ok) {
          lastError = data?.error?.message || `Gemini HTTP ${response.status}`;
          continue;
        }

        const parts = data?.candidates?.[0]?.content?.parts || [];
        const rawText = parts.map((p) => p?.text || '').join('\n');
        const parsed = extractJsonObject(rawText);

        if (!parsed) {
          lastError = '응답 JSON 파싱 실패';
          continue;
        }

        const core = sanitizeList(parsed.core);
        const recommended = sanitizeList(parsed.recommended);
        if (core.length === 0 && recommended.length === 0) {
          lastError = '추출된 과목이 없습니다.';
          continue;
        }

        return res.status(200).json({
          university,
          major,
          core,
          recommended,
          sourceNote:
            String(parsed.sourceNote || '').trim() ||
            `${university} ${major} 계열 권장 이수 과목 검색 결과`,
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return res.status(502).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : '서버 내부 오류',
    });
  }
};
