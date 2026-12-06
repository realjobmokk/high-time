// 알림 센터 모달 컴포넌트 (날짜 기준 그룹화: 오늘 / 어제 / 이번 주 / 이전 알림)
import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NotificationItem } from '../types';
import { PhoneModal } from '../components/PhoneModal';
import { COLORS } from '../theme/colors';
import { useSwipeDownDismiss } from '../hooks/useSwipeDismiss';
import {
  getPushPermissionStatus,
  getPushPermissionStatusAsync,
  requestPushPermission,
  PushPermissionState,
} from '../services/pushNotificationService';

interface NotificationModalProps {
  visible: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkAllAsRead: () => void;
  onDeleteNotification: (id: string) => void;
  onDeleteAllNotifications: () => void;
  onSelectNotification: (item: NotificationItem) => void;
}

type DateGroupKey = 'today' | 'yesterday' | 'thisWeek' | 'earlier';

const DATE_GROUP_ORDER: { key: DateGroupKey; label: string }[] = [
  { key: 'today', label: '오늘' },
  { key: 'yesterday', label: '어제' },
  { key: 'thisWeek', label: '이번 주' },
  { key: 'earlier', label: '이전 알림' },
];

/** 알림의 시간 표기(방금 전, N분 전, 어제, N일 전, MM/DD 등)를 날짜 그룹으로 분류 */
function getNotificationDateGroup(item: NotificationItem): DateGroupKey {
  const raw = String(item.time || '').trim();

  // 1) 오늘 표기
  if (
    !raw ||
    raw === '방금 전' ||
    raw === '오늘' ||
    raw.includes('초 전') ||
    raw.includes('분 전') ||
    raw.includes('시간 전') ||
    raw.startsWith('오전') ||
    raw.startsWith('오후') ||
    /^\d{1,2}:\d{2}$/.test(raw)
  ) {
    return 'today';
  }

  // 2) 어제 표기
  if (raw === '어제' || raw === '1일 전') {
    return 'yesterday';
  }

  // 3) N일 전 표기
  const daysAgoMatch = raw.match(/^(\d+)일\s*전$/);
  if (daysAgoMatch) {
    const days = Number(daysAgoMatch[1]);
    if (days <= 1) return 'yesterday';
    if (days <= 6) return 'thisWeek';
    return 'earlier';
  }

  // 4) MM/DD 또는 YYYY.MM.DD 날짜 표기
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const mdMatch = raw.match(/^(?:(\d{4})[./-])?(\d{1,2})[./-](\d{1,2})$/);
  if (mdMatch) {
    const year = mdMatch[1] ? Number(mdMatch[1]) : now.getFullYear();
    const month = Number(mdMatch[2]) - 1;
    const day = Number(mdMatch[3]);
    const itemDayMs = new Date(year, month, day).getTime();
    const diffDays = Math.floor((startOfToday - itemDayMs) / (24 * 60 * 60 * 1000));
    if (diffDays <= 0) return 'today';
    if (diffDays === 1) return 'yesterday';
    if (diffDays <= 6) return 'thisWeek';
    return 'earlier';
  }

  return 'earlier';
}

export const NotificationModal: React.FC<NotificationModalProps> = ({
  visible,
  notifications,
  onClose,
  onMarkAllAsRead,
  onDeleteNotification,
  onDeleteAllNotifications,
  onSelectNotification,
}) => {
  const getIcon = (item: NotificationItem) => {
    switch (item.type) {
      case 'chat':
        return { name: 'chatbubble-ellipses', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'comment':
        return { name: 'chatbox-ellipses-outline', color: COLORS.ink, bg: COLORS.sageSurface };
      case 'question':
        return { name: 'help-circle-outline', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'like':
        return { name: 'heart', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'hot':
        return { name: 'flame', color: '#d97706', bg: '#fef3c7' };
      case 'notice':
      default: {
        const isSched = item.id.startsWith('sched-') || item.title.includes('일정');
        return {
          name: isSched ? 'calendar-outline' : 'shield-checkmark-outline',
          color: isSched ? COLORS.accent : COLORS.ink,
          bg: isSched ? COLORS.accentSoft : COLORS.sageCard,
        };
      }
    }
  };

  const { overlayFade, sheetSlideY, closeWithSlide, dragHandlers } = useSwipeDownDismiss(
    visible,
    onClose
  );
  const [pushPerm, setPushPerm] = useState<PushPermissionState>(() => getPushPermissionStatus());

  useEffect(() => {
    if (visible) {
      getPushPermissionStatusAsync().then((status) => setPushPerm(status));
    }
  }, [visible]);

  const handleEnablePush = async () => {
    const next = await requestPushPermission();
    setPushPerm(next);
  };

  // 날짜별 그룹화 (오늘 / 어제 / 이번 주 / 이전 알림)
  const groupedSections = useMemo(() => {
    const buckets: Record<DateGroupKey, NotificationItem[]> = {
      today: [],
      yesterday: [],
      thisWeek: [],
      earlier: [],
    };
    for (const item of notifications) {
      const key = getNotificationDateGroup(item);
      buckets[key].push(item);
    }
    return DATE_GROUP_ORDER.filter((g) => buckets[g.key].length > 0).map((g) => ({
      ...g,
      items: buckets[g.key],
    }));
  }, [notifications]);

  const renderNotiCard = (item: NotificationItem) => {
    const iconInfo = getIcon(item);
    return (
      <View
        key={item.id}
        style={[
          styles.itemCard,
          !item.isRead ? styles.itemCardUnread : styles.itemCardRead,
        ]}
      >
        <TouchableOpacity
          style={styles.itemPressArea}
          onPress={() => onSelectNotification(item)}
          activeOpacity={0.72}
        >
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: iconInfo.bg, opacity: item.isRead ? 0.65 : 1 },
            ]}
          >
            <Ionicons name={iconInfo.name as any} size={16} color={iconInfo.color} />
          </View>
          <View style={styles.itemContent}>
            <View style={styles.itemTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
                {!item.isRead && <View style={styles.unreadDot} />}
                <Text
                  style={[styles.itemTitle, item.isRead && styles.itemTitleRead]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {item.isRead && <Text style={styles.readLabel}>읽음</Text>}
                <Text style={styles.itemTime}>{item.time}</Text>
              </View>
            </View>
            <Text
              style={[styles.itemMessage, item.isRead && styles.itemMessageRead]}
              numberOfLines={2}
            >
              {item.message}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.itemDeleteBtn}
          onPress={() => onDeleteNotification(item.id)}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
          activeOpacity={0.65}
          accessibilityLabel="알림 삭제"
        >
          <Ionicons name="trash-outline" size={15} color={COLORS.muted} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <PhoneModal visible={visible} animationType="none" transparent onRequestClose={closeWithSlide}>
      <Animated.View style={[styles.overlay, { opacity: overlayFade }]}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={closeWithSlide} />
        <Animated.View
          style={[styles.modalContainer, { transform: [{ translateY: sheetSlideY }] }]}
        >
          {/* 상단 드래그 핸들 + 헤더 (아래로 쓸어내리면 닫힘) */}
          <View {...dragHandlers}>
            <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
              <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#d2d6cc' }} />
            </View>
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <Ionicons name="notifications-outline" size={20} color={COLORS.ink} />
                <Text style={styles.headerTitle}>알림 센터</Text>
              </View>
              <View style={styles.headerRight}>
                <TouchableOpacity onPress={onMarkAllAsRead} style={styles.readAllBtn}>
                  <Text style={styles.readAllBtnText}>모두 읽음</Text>
                </TouchableOpacity>
                {notifications.length > 0 && (
                  <TouchableOpacity onPress={onDeleteAllNotifications} style={styles.deleteAllBtn}>
                    <Text style={styles.deleteAllBtnText}>전체 삭제</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={closeWithSlide} style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* 브라우저/OS 푸시 알림 권한 요청 배너 (미허용 시 표시) */}
          {pushPerm === 'default' && (
            <View style={styles.pushBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="notifications" size={16} color={COLORS.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: COLORS.ink, flex: 1 }}>
                  일정·댓글·인기글 푸시 알림 받기
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleEnablePush}
                style={styles.pushAllowBtn}
                activeOpacity={0.8}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>허용</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 날짜 기준 알림 목록 (오늘 / 어제 / 이번 주 / 이전 알림) */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {groupedSections.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="notifications-off-outline" size={38} color="#cbd5e1" />
                <Text style={styles.emptyText}>도착한 알림이 없습니다.</Text>
              </View>
            ) : (
              <View style={{ paddingBottom: 18 }}>
                {groupedSections.map((section) => (
                  <View key={section.key} style={styles.sectionBlock}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={styles.sectionHeader}>{section.label}</Text>
                      <Text style={styles.sectionCount}>{section.items.length}</Text>
                    </View>
                    {section.items.map(renderNotiCard)}
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </PhoneModal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(34, 39, 34, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    minHeight: '52%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.34,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  readAllBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: COLORS.sageButton,
  },
  readAllBtnText: {
    fontSize: 11,
    color: COLORS.ink,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 2,
  },
  pushBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  pushAllowBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sectionBlock: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingLeft: 11,
    paddingRight: 8,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  itemPressArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  itemCardUnread: {
    backgroundColor: '#fffaf8',
    borderColor: '#f1d5cc',
  },
  itemCardRead: {
    backgroundColor: COLORS.bg,
    borderColor: COLORS.border,
    opacity: 0.82,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  itemContent: {
    flex: 1,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemTitleRead: {
    fontWeight: '600',
    color: COLORS.muted,
  },
  readLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  itemTime: {
    fontSize: 11,
    color: COLORS.muted,
  },
  itemMessage: {
    fontSize: 12,
    color: COLORS.muted,
    lineHeight: 17,
  },
  itemMessageRead: {
    opacity: 0.85,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  itemDeleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },
  deleteAllBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
});
