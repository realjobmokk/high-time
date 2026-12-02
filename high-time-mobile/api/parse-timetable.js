// =============================================================================
// Vercel Serverless Function: 시간표 이미지 AI 분석 (Gemini Vision API)
// - 엔드포인트: POST /api/parse-timetable
// - 보안: GEMINI_API_KEY는 Vercel 서버 환경변수에만 보관 (브라우저 미노출)
// =============================================================================

const VALID_DAYS = new Set(['월', '화', '수', '목', '금']);

const TIMETABLE_PROMPT = `당신은 한국 고등학교 주간 시간표 이미지를 정확하게 판독하는 AI입니다.
첨부된 시간표 이미지에서 월요일~금요일(월, 화, 수, 목, 금)과 1교시~10교시까지의 수업 과목명 및 강의실(표시된 경우)을 모두 추출하세요.

규칙:
1. day는 반드시 "월", "화", "수", "목", "금" 중 하나여야 합니다.
2. period는 1부터 10 사이의 정수(교시 번호)여야 합니다.
3. 빈 칸, 점심시간, 공강은 제외하고 실제 수업이 있는 칸만 포함하세요.
4. subject에는 과목명을 간결하고 정확하게 적으세요(예: "문학", "수학Ⅰ", "영어", "통합과학").
5. 교실/장소 정보가 없으면 room은 빈 문자열("")로 두세요.
6. 시간표가 아닌 이미지이거나 판독이 불가능하면 items를 빈 배열([])로 반환하세요.`;

const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash',
];

function sanitizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const dedup = new Map();

  for (const item of rawItems) {
    const day = String(item?.day || '').trim();
    const period = Number(item?.period);
    const subject = String(item?.subject || '').trim();
    const room = String(item?.room || '').trim();

    if (!VALID_DAYS.has(day)) continue;
    if (!Number.isInteger(period) || period < 1 || period > 10) continue;
    if (!subject) continue;

    dedup.set(`${day}-${period}`, { day, period, subject, room });
  }

  const dayOrder = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5 };
  return Array.from(dedup.values()).sort(
    (a, b) => dayOrder[a.day] - dayOrder[b.day] || a.period - b.period
  );
}

module.exports = async function handler(req, res) {
  // CORS 헤더 설정 (웹·모바일 앱 모두 허용)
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
        error:
          '서버에 GEMINI_API_KEY 환경변수가 설정되지 않았습니다. Vercel Settings → Environment Variables에 GEMINI_API_KEY를 추가해 주세요.',
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { imageBase64, mimeType } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: '이미지 데이터(imageBase64)가 필요합니다.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    const safeMimeType = typeof mimeType === 'string' && mimeType ? mimeType : 'image/jpeg';

    const payload = JSON.stringify({
      contents: [
        {
          parts: [
            { text: TIMETABLE_PROMPT },
            {
              inlineData: {
                mimeType: safeMimeType,
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            items: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  day: { type: 'STRING' },
                  period: { type: 'INTEGER' },
                  subject: { type: 'STRING' },
                  room: { type: 'STRING' },
                },
                required: ['day', 'period', 'subject'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    let lastErrMsg = 'Gemini AI 시간표 분석에 실패했습니다.';

    for (const model of GEMINI_MODELS) {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        }
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        lastErrMsg = `Gemini API 오류 (${model}, ${geminiRes.status}): ${errText}`;
        if (geminiRes.status === 503 || geminiRes.status === 429 || geminiRes.status === 404) {
          continue;
        }
        return res.status(geminiRes.status).json({ error: lastErrMsg });
      }

      const json = await geminiRes.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{"items":[]}';
      const parsed = JSON.parse(rawText);
      const items = sanitizeItems(parsed?.items || []);
      return res.status(200).json({ items });
    }

    return res.status(503).json({ error: lastErrMsg });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || '시간표 분석 서버 내부 오류가 발생했습니다.',
    });
  }
};
