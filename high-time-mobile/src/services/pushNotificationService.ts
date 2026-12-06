// =============================================================================
// HighTime - 크로스플랫폼 푸시 알림 서비스 (웹 Notification API + 네이티브 expo-notifications)
// - 일정 다가옴, 댓글 달림, 인기 게시글 달성, 1:1 채팅 도착 시 OS 푸시 알림 발송
// =============================================================================

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface NotificationSettings {
  comment: boolean;
  like: boolean;
  hot: boolean;
  chat: boolean;
  schedule: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  comment: true,
  like: true,
  hot: true,
  chat: true,
  schedule: true,
};

function getNotiSettingsKey(userKey?: string): string {
  return userKey
    ? `hightime_noti_settings_${encodeURIComponent(userKey)}`
    : 'hightime_noti_settings_default';
}

/** 사용자별 푸시 알림 항목별 ON/OFF 설정 불러오기 */
export function loadNotificationSettings(userKey?: string): NotificationSettings {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(getNotiSettingsKey(userKey));
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          comment: parsed.comment !== false,
          like: parsed.like !== false,
          hot: parsed.hot !== false,
          chat: parsed.chat !== false,
          schedule: parsed.schedule !== false,
        };
      }
    }
  } catch {}
  return { ...DEFAULT_NOTIFICATION_SETTINGS };
}

/** 사용자별 푸시 알림 설정 저장 */
export function saveNotificationSettings(
  settings: NotificationSettings,
  userKey?: string
): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getNotiSettingsKey(userKey), JSON.stringify(settings));
    }
  } catch {}
  if (!settings.schedule) {
    cancelNativeCalendarNotifications();
  }
}

/** 예약된 네이티브 일정 알림 모두 취소 (일정 알림 OFF 시 호출) */
export async function cancelNativeCalendarNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (req.content?.data?.kind === 'calendar_reminder') {
        await Notifications.cancelScheduledNotificationAsync(req.identifier);
      }
    }
  } catch {}
}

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

export interface CalendarReminderInput {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  isAllDay?: boolean;
  startTime?: string; // HH:MM
}

/**
 * 네이티브(iOS/Android) OS 스케줄러에 개인 일정 알림(D-1 / D-Day / 30분 전) 예약
 * - 앱을 완전히 종료해 놓아도 지정 시각에 아이폰 자체 알림으로 도착합니다.
 */
export async function syncNativeCalendarNotifications(
  events: CalendarReminderInput[],
  userKey?: string
): Promise<void> {
  if (Platform.OS === 'web') return;

  // 사용자가 일정 알림을 꺼둔 경우 예약된 알림 정리 후 중단
  const settings = loadNotificationSettings(userKey);
  if (!settings.schedule) {
    await cancelNativeCalendarNotifications();
    return;
  }

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    // 기존 예약된 캘린더 알림만 정리 후 최신 목록으로 재예약
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (req.content?.data?.kind === 'calendar_reminder') {
        await Notifications.cancelScheduledNotificationAsync(req.identifier);
      }
    }

    const nowMs = Date.now();

    for (const ev of events) {
      if (!ev?.id || !ev?.date || !ev?.title) continue;
      const parts = ev.date.split('-').map(Number);
      if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
      const [y, m, d] = parts;

      // 1) 전날 오후 6시 (D-1)
      const d1Date = new Date(y, m - 1, d - 1, 18, 0, 0);
      if (d1Date.getTime() > nowMs + 10_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: '내일 예정된 일정이 있어요 (D-1)',
            body: `"${ev.title}" 일정이 내일(${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}) 예정되어 있습니다.`,
            sound: true,
            data: { kind: 'calendar_reminder', eventId: ev.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: d1Date,
          },
        });
      }

      // 2) 당일 오전 8시 (D-Day)
      const d0Date = new Date(y, m - 1, d, 8, 0, 0);
      if (d0Date.getTime() > nowMs + 10_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: '오늘 예정된 일정이 있어요 (D-Day)',
            body: `"${ev.title}"${!ev.isAllDay && ev.startTime ? ` (${ev.startTime})` : ''} 일정이 오늘입니다!`,
            sound: true,
            data: { kind: 'calendar_reminder', eventId: ev.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: d0Date,
          },
        });
      }

      // 3) 시간 지정 일정은 시작 30분 전 알림
      if (!ev.isAllDay && typeof ev.startTime === 'string' && ev.startTime.includes(':')) {
        const [hh, mm] = ev.startTime.split(':').map(Number);
        if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
          const soonDate = new Date(y, m - 1, d, hh, mm - 30, 0);
          if (soonDate.getTime() > nowMs + 10_000) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: '곧 시작하는 일정이 있어요',
                body: `"${ev.title}" 일정이 30분 뒤(${ev.startTime}) 시작됩니다.`,
                sound: true,
                data: { kind: 'calendar_reminder', eventId: ev.id },
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: soonDate,
              },
            });
          }
        }
      }
    }
  } catch {
    // 무시
  }
}
