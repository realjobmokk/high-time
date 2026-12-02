// =============================================================================
// HighTime - 브라우저/OS 푸시 알림 서비스 (Web Notifications API)
// - 일정 다가옴, 댓글 달림, 인기 게시글 달성, 1:1 채팅 도착 시 시스템 푸시 발송
// =============================================================================

import { Platform } from 'react-native';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

/** 현재 브라우저의 푸시 알림 권한 상태 확인 */
export function getPushPermissionStatus(): PushPermissionState {
  if (Platform.OS !== 'web') return 'unsupported';
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission as PushPermissionState;
}

/** 사용자에게 브라우저/OS 푸시 알림 권한 요청 */
export async function requestPushPermission(): Promise<PushPermissionState> {
  if (Platform.OS !== 'web') return 'unsupported';
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result as PushPermissionState;
  } catch {
    return getPushPermissionStatus();
  }
}

/** OS/브라우저 시스템 푸시 알림 발송 */
export function sendBrowserPushNotification(
  title: string,
  body: string,
  tag?: string
): boolean {
  if (Platform.OS !== 'web') return false;
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  try {
    const noti = new window.Notification(title, {
      body,
      tag: tag || `hightime-${Date.now()}`,
      silent: false,
    });
    noti.onclick = () => {
      try {
        window.focus();
      } catch {}
      noti.close();
    };
    return true;
  } catch {
    return false;
  }
}
