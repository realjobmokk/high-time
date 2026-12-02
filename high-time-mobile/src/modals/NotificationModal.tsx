// 알림 센터 모달 컴포넌트
import React, { useState, useEffect } from 'react';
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

export const NotificationModal: React.FC<NotificationModalProps> = ({
  visible,
  notifications,
  onClose,
  onMarkAllAsRead,
  onSelectNotification,
}) => {
  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'chat':
        return { name: 'chatbubble-ellipses', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'comment':
        return { name: 'chatbubble-ellipses', color: COLORS.ink, bg: COLORS.sageSurface };
      case 'question':
        return { name: 'heart', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'like':
        return { name: 'heart', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'hot':
        return { name: 'flame', color: COLORS.accent, bg: COLORS.accentSoft };
      case 'notice':
      default:
        return { name: 'shield-checkmark', color: COLORS.ink, bg: COLORS.sageCard };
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

          {/* 브라우저/OS 푸시 알림 권한 요청 배너 (미허용 시 표시) */}
          {pushPerm === 'default' && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: COLORS.sageCard,
                paddingHorizontal: 16,
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Ionicons name="notifications" size={16} color={COLORS.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: COLORS.ink, flex: 1 }}>
                  일정·댓글·인기글 푸시 알림 받기
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleEnablePush}
                style={{
                  backgroundColor: COLORS.accent,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 99,
                }}
                activeOpacity={0.8}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>허용</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 알림 목록 */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {notifications.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="notifications-off-outline" size={40} color="#cbd5e1" />
                <Text style={styles.emptyText}>도착한 알림이 없습니다.</Text>
              </View>
            ) : (
              notifications.map((item) => {
                const iconInfo = getIcon(item.type);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.itemCard, !item.isRead && styles.itemCardUnread]}
                    onPress={() => onSelectNotification(item)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.iconWrap, { backgroundColor: iconInfo.bg }]}>
                      <Ionicons name={iconInfo.name as any} size={16} color={iconInfo.color} />
                    </View>
                    <View style={styles.itemContent}>
                      <View style={styles.itemTop}>
                        <Text style={styles.itemTitle}>{item.title}</Text>
                        <Text style={styles.itemTime}>{item.time}</Text>
                      </View>
                      <Text style={styles.itemMessage} numberOfLines={2}>
                        {item.message}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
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
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '80%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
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
  list: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.muted,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  itemCardUnread: {
    backgroundColor: COLORS.accentSoft,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itemContent: {
    flex: 1,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemTime: {
    fontSize: 10,
    color: '#94a3b8',
  },
  itemMessage: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
});

