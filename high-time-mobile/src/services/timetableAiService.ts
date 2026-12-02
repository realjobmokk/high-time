// =============================================================================
// HighTime - 시간표 사진 AI 자동 인식 서비스 (Gemini Vision 연동)
// - 1순위: Supabase Edge Function('parse-timetable') 호출 (배포 시 API 키 보안 유지)
// - 2순위: EXPO_PUBLIC_GEMINI_API_KEY가 설정된 경우 Gemini REST API 직접 호출
// =============================================================================

import { CustomTimetableBlock, WeekdayKey } from '../types';
import { supabase } from './supabaseService';

export interface ParsedTimetableItem {
  day: WeekdayKey;
  period: number; // 1 ~ 10교시
  subject: string;
  room?: string;
}

const VALID_DAYS = new Set<WeekdayKey>(['월', '화', '수', '목', '금']);

const TIMETABLE_PROMPT = `당신은 한국 고등학교 주간 시간표 이미지를 정확하게 판독하는 AI입니다.
첨부된 시간표 이미지에서 월요일~금요일(월, 화, 수, 목, 금)과 1교시~10교시까지의 수업 과목명 및 강의실(표시된 경우)을 모두 추출하세요.

규칙:
1. day는 반드시 "월", "화", "수", "목", "금" 중 하나여야 합니다.
2. period는 1부터 10 사이의 정수(교시 번호)여야 합니다.
3. 빈 칸, 점심시간, 공강은 제외하고 실제 수업이 있는 칸만 포함하세요.
4. subject에는 과목명을 간결하고 정확하게 적으세요(예: "문학", "수학Ⅰ", "영어", "통합과학").
5. 교실/장소 정보가 없으면 room은 빈 문자열("")로 두세요.
6. 시간표가 아닌 이미지이거나 판독이 불가능하면 items를 빈 배열([])로 반환하세요.`;

/** AI가 반환한 원시 배열을 검증 및 정제 */
function sanitizeParsedItems(rawItems: any[]): ParsedTimetableItem[] {
  if (!Array.isArray(rawItems)) return [];
  const dedup = new Map<string, ParsedTimetableItem>();

  for (const item of rawItems) {
    const day = String(item?.day || '').trim() as WeekdayKey;
    const period = Number(item?.period);
    const subject = String(item?.subject || '').trim();
    const room = String(item?.room || '').trim();

    if (!VALID_DAYS.has(day)) continue;
    if (!Number.isInteger(period) || period < 1 || period > 10) continue;
    if (!subject) continue;

    // 동일 요일·교시 중복 방지
    dedup.set(`${day}-${period}`, { day, period, subject, room });
  }

  const dayOrder: Record<WeekdayKey, number> = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5 };
  return Array.from(dedup.values()).sort(
    (a, b) => dayOrder[a.day] - dayOrder[b.day] || a.period - b.period
  );
}

// 가장 빠른 응답 속도를 위해 flash-lite를 1순위로 두고, 실패 시 상위 모델로 자동 폴백
const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-3.8-flash',
];

/** Gemini REST API 직접 호출 (로컬 테스트/EXPO_PUBLIC_GEMINI_API_KEY 설정 시 사용) */
async function callGeminiDirect(
  apiKey: string,
  imageBase64: string,
  mimeType: string
): Promise<ParsedTimetableItem[]> {
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const payload = JSON.stringify({
    contents: [
      {
        parts: [
          { text: TIMETABLE_PROMPT },
          {
            inlineData: {
              mimeType: mimeType || 'image/jpeg',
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

  let lastErrorMsg = 'Gemini API 호출에 실패했습니다.';

  for (const model of GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      lastErrorMsg = `Gemini API 오류 (${model}, ${res.status}): ${errText}`;
      // 일시적 혼잡(503/429) 또는 모델 미지원(404) 시 다음 모델로 자동 재시도
      if (res.status === 503 || res.status === 429 || res.status === 404) {
        continue;
      }
      throw new Error(lastErrorMsg);
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{"items":[]}';
    const parsed = JSON.parse(rawText);
    return sanitizeParsedItems(parsed?.items || []);
  }

  throw new Error(lastErrorMsg);
}

/** Vercel 서버리스 API(/api/parse-timetable) 호출 (API 키 서버 보관) */
async function callVercelParseTimetable(
  imageBase64: string,
  mimeType: string
): Promise<ParsedTimetableItem[] | null> {
  const isBrowser = typeof window !== 'undefined' && typeof window.location !== 'undefined';
  const isLocalhost =
    isBrowser &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  // 배포된 웹에서는 동일 오리진(/api/parse-timetable), 네이티브 앱에서는 배포 도메인 호출
  const endpoint =
    isBrowser && !isLocalhost
      ? '/api/parse-timetable'
      : 'https://high-time26.vercel.app/api/parse-timetable';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error || `시간표 분석 서버 오류 (${res.status})`);
  }

  if (Array.isArray(json?.items)) {
    return sanitizeParsedItems(json.items);
  }
  return null;
}

/** 시간표 이미지를 AI로 분석해 요일·교시·과목 목록 반환 */
export async function parseTimetableImageWithAi(
  imageBase64: string,
  mimeType = 'image/jpeg'
): Promise<ParsedTimetableItem[]> {
  const publicGeminiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();

  // 1) 로컬/환경변수 Gemini API 키가 있으면 바로 호출 (개발·즉시 테스트용)
  if (publicGeminiKey) {
    return callGeminiDirect(publicGeminiKey, imageBase64, mimeType);
  }

  // 2) 1순위 배포 서버: Vercel Serverless Function (/api/parse-timetable)
  let vercelError: Error | null = null;
  try {
    const items = await callVercelParseTimetable(imageBase64, mimeType);
    if (items !== null) {
      return items;
    }
  } catch (err: any) {
    vercelError = err instanceof Error ? err : new Error(String(err?.message || err));
  }

  // 3) 2순위 폴백: Supabase Edge Function('parse-timetable')
  if (supabase) {
    const { data, error } = await supabase.functions.invoke('parse-timetable', {
      body: { imageBase64, mimeType },
    });
    if (!error && data && Array.isArray(data.items)) {
      return sanitizeParsedItems(data.items);
    }
    if (vercelError) {
      throw vercelError;
    }
    throw new Error(
      error?.message ||
        'AI 시간표 분석 서버에 연결할 수 없습니다. Vercel 환경변수(GEMINI_API_KEY)를 확인해 주세요.'
    );
  }

  if (vercelError) throw vercelError;

  throw new Error(
    'Gemini API 키가 설정되지 않았습니다. Vercel 환경변수에 GEMINI_API_KEY를 추가해 주세요.'
  );
}

/** 파싱된 시간표 항목을 HighTime 시간표 블록(CustomTimetableBlock) 배열로 변환 */
export function convertParsedItemsToBlocks(
  items: ParsedTimetableItem[],
  palette: string[]
): CustomTimetableBlock[] {
  const colorBySubject = new Map<string, string>();
  let colorIdx = 0;

  return items.map((item, idx) => {
    const key = item.subject.trim();
    if (!colorBySubject.has(key)) {
      colorBySubject.set(key, palette[colorIdx % palette.length]);
      colorIdx += 1;
    }
    const hourKey = item.period + 8; // 1교시 -> hourKey 9
    return {
      id: `ai-tt-${Date.now()}-${idx}-${item.day}-${item.period}`,
      day: item.day,
      startHour: hourKey,
      endHour: hourKey + 1,
      subject: key,
      room: item.room?.trim() || '',
      color: colorBySubject.get(key) || palette[0],
    };
  });
}
