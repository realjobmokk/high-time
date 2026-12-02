// =============================================================================
// HighTime - 크로스플랫폼 푸시 알림 서비스 (웹 Notification API + 네이티브 expo-notifications)
// - 일정 다가옴, 댓글 달림, 인기 게시글 달성, 1:1 채팅 도착 시 OS 푸시 알림 발송
// =============================================================================

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

// 네이티브(iOS/Android) 포그라운드에서도 OS 상단 알림 배너 & 소리 표시 설정
if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // 무시
  }
}

/** 현재 환경의 푸시 알림 권한 상태 확인 (동기 조회, 네이티브는 기본 'default' 반환) */
export function getPushPermissionStatus(): PushPermissionState {
  if (Platform.OS !== 'web') return 'default';
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission as PushPermissionState;
}

/** 비동기 푸시 권한 상태 확인 (네이티브/웹 공통) */
export async function getPushPermissionStatusAsync(): Promise<PushPermissionState> {
  if (Platform.OS !== 'web') {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status === 'granted') return 'granted';
      if (status === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getPushPermissionStatus();
}

/** 사용자에게 OS/브라우저 푸시 알림 권한 요청 */
export async function requestPushPermission(): Promise<PushPermissionState> {
  if (Platform.OS !== 'web') {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') return 'granted';
      if (status === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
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

/** OS/브라우저 시스템 푸시 알림 발송 (웹 + iOS/Android 네이티브 통합) */
export function sendBrowserPushNotification(
  title: string,
  body: string,
  tag?: string
): boolean {
  if (Platform.OS !== 'web') {
    Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
      },
      trigger: null,
    }).catch(() => {});
    return true;
  }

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
