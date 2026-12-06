// =============================================================================
// HighTime - 포트원(PortOne) V2 본인인증 클라이언트 서비스
// - 웹: 공식 PortOne V2 Browser SDK CDN 동적 로드 후 팝업 인증
// - 네이티브(iOS/Android): expo-web-browser로 호스팅 브리지 페이지(portone-verify.html) 호출
// - 완료 후 Vercel 서버(/api/verify-identity)에서 PORTONE_API_SECRET으로 최종 실명·생년월일 검증
// =============================================================================

import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

export interface VerifiedIdentityResult {
  ok: boolean;
  name?: string;
  birthDate?: string; // YYMMDD (6자리)
  phoneNumber?: string;
  operator?: string;
  identityVerificationId?: string;
  errorMessage?: string;
}

const PORTONE_STORE_ID = (process.env.EXPO_PUBLIC_PORTONE_STORE_ID || '').trim();
const PORTONE_CHANNEL_KEY = (process.env.EXPO_PUBLIC_PORTONE_CHANNEL_KEY || '').trim();
const DEPLOYED_ORIGIN = 'https://high-time26.vercel.app';

export function isPortOneConfigured(): boolean {
  return Boolean(PORTONE_STORE_ID && PORTONE_CHANNEL_KEY);
}

/** 웹 환경에서 PortOne V2 브라우저 SDK 스크립트 동적 로드 */
function loadPortOneBrowserSdk(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('브라우저 환경이 아닙니다.'));
      return;
    }
    const w = window as any;
    if (w.PortOne && typeof w.PortOne.requestIdentityVerification === 'function') {
      resolve(w.PortOne);
      return;
    }
    const existing = document.querySelector('script[data-portone-v2="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).PortOne));
      existing.addEventListener('error', () => reject(new Error('포트원 SDK 로드 실패')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.portone.io/v2/browser-sdk.js';
    script.async = true;
    script.setAttribute('data-portone-v2', 'true');
    script.onload = () => resolve((window as any).PortOne);
    script.onerror = () => reject(new Error('포트원 SDK 스크립트를 불러오지 못했습니다.'));
    document.head.appendChild(script);
  });
}

/** Vercel 서버(/api/verify-identity)를 통해 인증 완료된 실제 인적사항 조회 */
async function verifyOnServer(identityVerificationId: string): Promise<VerifiedIdentityResult> {
  const isLocalHost =
    typeof window !== 'undefined' &&
    Boolean(window.location?.hostname) &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const endpoint =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin && !isLocalHost
      ? '/api/verify-identity'
      : `${DEPLOYED_ORIGIN}/api/verify-identity`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identityVerificationId }),
    });
    const data = await res.json();
    if (!res.ok || !data?.verified) {
      return {
        ok: false,
        errorMessage: data?.error || '서버 본인인증 검증에 실패했습니다.',
      };
    }
    return {
      ok: true,
      identityVerificationId,
      name: data.name || '',
      birthDate: data.birthDate || '',
      phoneNumber: data.phoneNumber || '',
      operator: data.operator || '',
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : '본인인증 검증 서버 연결에 실패했습니다.',
    };
  }
}

/** 포트원 V2 통합 본인인증(KG이니시스: PASS·카카오·토스·네이버) 실행 */
export async function requestPortOneIdentityVerification(): Promise<VerifiedIdentityResult> {
  if (!PORTONE_STORE_ID || !PORTONE_CHANNEL_KEY) {
    return {
      ok: false,
      errorMessage:
        '포트원 Store ID 또는 Channel Key가 설정되지 않았습니다. (.env.local / Vercel 환경변수 확인)',
    };
  }

  const identityVerificationId = `ht-idv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    if (Platform.OS === 'web') {
      const PortOne = await loadPortOneBrowserSdk();
      if (!PortOne || typeof PortOne.requestIdentityVerification !== 'function') {
        return { ok: false, errorMessage: '포트원 SDK 초기화에 실패했습니다.' };
      }

      const response = await PortOne.requestIdentityVerification({
        storeId: PORTONE_STORE_ID,
        channelKey: PORTONE_CHANNEL_KEY,
        identityVerificationId,
      });

      if (response?.code != null) {
        return {
          ok: false,
          errorMessage: response.message || '본인인증이 취소되었거나 실패했습니다.',
        };
      }

      const finalId = response?.identityVerificationId || identityVerificationId;
      return await verifyOnServer(finalId);
    }

    // 네이티브(iOS/Android): expo-web-browser로 호스팅 브리지 페이지 열기
    const redirectUri = Linking.createURL('identity-verified');
    const authUrl = `${DEPLOYED_ORIGIN}/portone-verify.html?storeId=${encodeURIComponent(
      PORTONE_STORE_ID
    )}&channelKey=${encodeURIComponent(PORTONE_CHANNEL_KEY)}&id=${encodeURIComponent(
      identityVerificationId
    )}&redirect=${encodeURIComponent(redirectUri)}`;

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
    if (result.type !== 'success' || !result.url) {
      return { ok: false, errorMessage: '본인인증이 취소되었습니다.' };
    }

    const parsed = Linking.parse(result.url);
    const status = String(parsed.queryParams?.status || '');
    if (status !== 'verified') {
      return {
        ok: false,
        errorMessage: String(parsed.queryParams?.message || '본인인증에 실패했습니다.'),
      };
    }

    const finalId = String(
      parsed.queryParams?.identityVerificationId || identityVerificationId
    );
    return await verifyOnServer(finalId);
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : '본인인증 진행 중 오류가 발생했습니다.',
    };
  }
}
