// =============================================================================
// HighTime - 게시글 신고 저장 및 숨김 처리 서비스
// - 전공게시판(주제 부적합·잡담 등) 및 우리학교(자유게시판 부적절 글) 신고 접수
// - 로컬 스토리지 즉시 반영(신고한 글 바로 숨김) + Supabase post_reports 테이블 비동기 저장
// =============================================================================

import { supabase } from './supabaseService';

export type ReportBoardType = 'major' | 'school';

export interface PostReportPayload {
  boardType: ReportBoardType;
  postId: string;
  postTitle: string;
  reason: string;
  detail?: string;
  reporterKey: string;
  hideForMe: boolean;
}

const HIDDEN_POSTS_PREFIX = 'hightime_hidden_posts_v1_';
const REPORTS_LOG_KEY = 'hightime_post_reports_v1';

export function loadHiddenPostIds(reporterKey: string): Set<string> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${HIDDEN_POSTS_PREFIX}${reporterKey || 'guest'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed.map(String));
      }
    }
  } catch {}
  return new Set();
}

export function addHiddenPostId(reporterKey: string, postId: string): Set<string> {
  const next = loadHiddenPostIds(reporterKey);
  next.add(postId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        `${HIDDEN_POSTS_PREFIX}${reporterKey || 'guest'}`,
        JSON.stringify(Array.from(next))
      );
    }
  } catch {}
  return next;
}

export function hasReportedPost(reporterKey: string, postId: string): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(REPORTS_LOG_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          return list.some(
            (r: any) => r?.postId === postId && r?.reporterKey === (reporterKey || 'guest')
          );
        }
      }
    }
  } catch {}
  return false;
}

/** 게시글 신고 접수 (로컬 저장 + 숨김 처리 + Supabase post_reports 비동기 기록) */
export async function submitPostReport(payload: PostReportPayload): Promise<{
  ok: boolean;
  alreadyReported?: boolean;
}> {
  const key = payload.reporterKey || 'guest';
  const already = hasReportedPost(key, payload.postId);

  if (payload.hideForMe) {
    addHiddenPostId(key, payload.postId);
  }

  if (already) {
    return { ok: true, alreadyReported: true };
  }

  // 1) 로컬 신고 내역 저장
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(REPORTS_LOG_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const next = Array.isArray(list) ? list : [];
      next.unshift({
        ...payload,
        reporterKey: key,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(REPORTS_LOG_KEY, JSON.stringify(next.slice(0, 200)));
    }
  } catch {}

  // 2) Supabase post_reports 테이블 저장 시도 (테이블 미생성 환경에서도 오류 없이 통과)
  if (supabase) {
    try {
      await supabase.from('post_reports').insert({
        board_type: payload.boardType,
        post_id: payload.postId,
        post_title: payload.postTitle,
        reason: payload.reason,
        detail: (payload.detail || '').trim() || null,
        reporter_key: key,
      });
    } catch {}
  }

  return { ok: true };
}
