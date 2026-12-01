// =============================================================================
// Supabase Edge Function: 시간표 이미지 AI 분석 (Gemini Vision API)
// - 배포 방법: supabase secrets set GEMINI_API_KEY="your-key"
//              supabase functions deploy parse-timetable
// =============================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const VALID_DAYS = new Set(['월', '화', '수', '목', '금']);

serve(async (req) => {
  // 브라우저 CORS 사전 요청(Preflight) 처리
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: '서버에 GEMINI_API_KEY가 설정되어 있지 않습니다.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return new Response(
        JSON.stringify({ error: '이미지 데이터(imageBase64)가 필요합니다.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    const safeMimeType = typeof mimeType === 'string' && mimeType ? mimeType : 'image/jpeg';

    const prompt = `당신은 한국 고등학교 주간 시간표 이미지를 정확하게 판독하는 AI입니다.
첨부된 시간표 이미지에서 월요일~금요일(월, 화, 수, 목, 금)과 1교시~10교시까지의 수업 과목명 및 강의실(표시된 경우)을 모두 추출하세요.

규칙:
1. day는 반드시 "월", "화", "수", "목", "금" 중 하나여야 합니다.
2. period는 1부터 10 사이의 정수(교시 번호)여야 합니다.
3. 빈 칸, 점심시간, 공강은 제외하고 실제 수업이 있는 칸만 포함하세요.
4. subject에는 과목명을 간결하고 정확하게 적으세요(예: "문학", "수학Ⅰ", "영어", "통합과학").
5. 교실/장소 정보가 없으면 room은 빈 문자열("")로 두세요.
6. 시간표가 아닌 이미지이거나 판독이 불가능하면 items를 빈 배열([])로 반환하세요.`;

    const geminiModels = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.8-flash'];
    const payload = JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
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
        thinkingConfig: { thinkingLevel: 'minimal' },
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

    let geminiJson: any = null;
    let lastErrText = '';
    for (const model of geminiModels) {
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

      if (geminiRes.ok) {
        geminiJson = await geminiRes.json();
        break;
      }
      lastErrText = await geminiRes.text();
      if (geminiRes.status !== 503 && geminiRes.status !== 429 && geminiRes.status !== 404) {
        break;
      }
    }

    if (!geminiJson) {
      return new Response(
        JSON.stringify({ error: `Gemini API 오류: ${lastErrText}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{"items":[]}';
    const parsed = JSON.parse(rawText);

    const items = Array.isArray(parsed?.items)
      ? parsed.items
          .filter(
            (item: any) =>
              VALID_DAYS.has(String(item?.day || '').trim()) &&
              Number.isInteger(Number(item?.period)) &&
              Number(item?.period) >= 1 &&
              Number(item?.period) <= 10 &&
              String(item?.subject || '').trim().length > 0
          )
          .map((item: any) => ({
            day: String(item.day).trim(),
            period: Number(item.period),
            subject: String(item.subject).trim(),
            room: String(item.room || '').trim(),
          }))
      : [];

    return new Response(JSON.stringify({ items }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || '시간표 분석 중 오류가 발생했습니다.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
