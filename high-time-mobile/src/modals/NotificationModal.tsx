// 알림 센터 모달 컴포넌트 (카테고리 탭 분리 + 새 알림/읽은 알림 구분)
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
  onSelectNotification: (item: NotificationItem) => void;
}

type NotiFilterTab = 'all' | 'activity' | 'chat' | 'schedule';

const FILTER_TABS: { id: NotiFilterTab; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'activity', label: '활동' },
  { id: 'chat', label: '채팅' },
  { id: 'schedule', label: '일정·공지' },
];

function matchNotiCategory(item: NotificationItem, tab: NotiFilterTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'chat') return item.type === 'chat';
  if (tab === 'schedule') return item.type === 'notice';
  // activity: 댓글, 좋아요, 인기글, 질문
  return (
    item.type === 'comment' ||
    item.type === 'like' ||
    item.type === 'hot' ||
    item.type === 'question'
  );
}

export const NotificationModal: React.FC<NotificationModalProps> = ({
  visible,
  notifications,
  onClose,
  onMarkAllAsRead,
  onSelectNotification,
}) => {
  const [activeFilter, setActiveFilter] = useState<NotiFilterTab>('all');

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

  // 탭별 읽지 않은 알림 개수 집계
  const unreadCounts = useMemo(() => {
    const counts: Record<NotiFilterTab, number> = {
      all: 0,
      activity: 0,
      chat: 0,
      schedule: 0,
    };
    for (const n of notifications) {
      if (n.isRead) continue;
      counts.all += 1;
      if (matchNotiCategory(n, 'activity')) counts.activity += 1;
      else if (matchNotiCategory(n, 'chat')) counts.chat += 1;
      else if (matchNotiCategory(n, 'schedule')) counts.schedule += 1;
    }
    return counts;
  }, [notifications]);

  // 현재 선택된 카테고리의 알림을 새 알림 / 읽은 알림으로 분리
  const filteredList = useMemo(
    () => notifications.filter((n) => matchNotiCategory(n, activeFilter)),
    [notifications, activeFilter]
  );
  const unreadItems = useMemo(() => filteredList.filter((n) => !n.isRead), [filteredList]);
  const readItems = useMemo(() => filteredList.filter((n) => n.isRead), [filteredList]);

  const renderNotiCard = (item: NotificationItem) => {
    const iconInfo = getIcon(item);
    return (
      <TouchableOpacity
        key={item.id}
        style={[styles.itemCard, !item.isRead && styles.itemCardUnread]}
        onPress={() => onSelectNotification(item)}
        activeOpacity={0.72}
      >
        <View style={[styles.iconWrap, { backgroundColor: iconInfo.bg }]}>
          <Ionicons name={iconInfo.name as any} size={16} color={iconInfo.color} />
        </View>
        <View style={styles.itemContent}>
          <View style={styles.itemTop}>
            <Text style={styles.itemTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.itemTime}>{item.time}</Text>
          </View>
          <Text style={styles.itemMessage} numberOfLines={2}>
            {item.message}
          </Text>
        </View>
        {!item.isRead && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  const emptyLabel =
    activeFilter === 'activity'
      ? '아직 댓글·좋아요·인기글 알림이 없습니다.'
      : activeFilter === 'chat'
        ? '아직 1:1 채팅 알림이 없습니다.'
        : activeFilter === 'schedule'
          ? '아직 일정·공지 알림이 없습니다.'
          : '도착한 알림이 없습니다.';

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
                <TouchableOpacity onPress={closeWithSlide} style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* 카테고리 분류 탭 (전체 | 활동 | 채팅 | 일정·공지) */}
          <View style={styles.filterBar}>
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              const badge = unreadCounts[tab.id];
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.filterTab, isActive && styles.filterTabActive]}
                  onPress={() => setActiveFilter(tab.id)}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.filterTabText, isActive && styles.filterTabTextActive]}>
                    {tab.label}
                  </Text>
                  {badge > 0 && (
                    <View style={[styles.filterBadge, isActive && styles.filterBadgeActive]}>
                      <Text
                        style={[
                          styles.filterBadgeText,
                          isActive && styles.filterBadgeTextActive,
                        ]}
                      >
                        {badge > 99 ? '99+' : badge}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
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

          {/* 알림 목록 (새 알림 / 읽은 알림 섹션 분리) */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {filteredList.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="notifications-off-outline" size={38} color="#cbd5e1" />
                <Text style={styles.emptyText}>{emptyLabel}</Text>
              </View>
            ) : (
              <View style={{ paddingBottom: 16 }}>
                {unreadItems.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionHeader}>새 알림 ({unreadItems.length})</Text>
                    {unreadItems.map(renderNotiCard)}
                  </View>
                )}

                {readItems.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionHeader}>읽은 알림</Text>
                    {readItems.map(renderNotiCard)}
                  </View>
                )}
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
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
  },
  filterTabActive: {
    backgroundColor: COLORS.ink,
  },
  filterTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  filterTabTextActive: {
    color: '#ffffff',
  },
  filterBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeActive: {
    backgroundColor: COLORS.accent,
  },
  filterBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
  },
  filterBadgeTextActive: {
    color: '#ffffff',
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
    paddingTop: 10,
  },
  sectionBlock: {
    marginBottom: 12,
  },
  sectionHeader: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
    marginBottom: 6,
    marginTop: 4,
    paddingHorizontal: 4,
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
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  itemCardUnread: {
    backgroundColor: '#fffaf8',
    borderColor: '#f1d5cc',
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
  itemTime: {
    fontSize: 11,
    color: COLORS.muted,
  },
  itemMessage: {
    fontSize: 12,
    color: COLORS.muted,
    lineHeight: 17,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
    marginTop: 6,
  },
});
