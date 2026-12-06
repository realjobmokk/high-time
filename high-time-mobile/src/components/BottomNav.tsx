// 하단 4개 핵심 탭 내비게이션 바 컴포넌트 (Figma v2.0 에디토리얼 디자인 적용)
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Animated, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';

export type TabType = 'home' | 'board' | 'study' | 'chat' | 'profile';

interface BottomNavProps {
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
  unreadChatCount?: number;
}

const TABS: {
  id: TabType;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}[] = [
    {
      id: 'home',
      label: '홈',
      activeIcon: 'home',
      inactiveIcon: 'home-outline',
    },
    {
      id: 'board',
      label: '게시판',
      activeIcon: 'reader',
      inactiveIcon: 'reader-outline',
    },
    {
      id: 'study',
      label: '입시',
      activeIcon: 'school',
      inactiveIcon: 'school-outline',
    },
    {
      id: 'chat',
      label: '채팅',
      activeIcon: 'chatbubble-ellipses',
      inactiveIcon: 'chatbubble-ellipses-outline',
    },
    {
      id: 'profile',
      label: '내 정보',
      activeIcon: 'person',
      inactiveIcon: 'person-outline',
    },
  ];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  unreadChatCount = 0,
}) => {
  const insets = useSafeAreaInsets();
  // 아이폰 하단 홈바 바로 위까지 아이콘을 자연스럽게 밀착 배치 (과도한 하단 빈 여백 축소)
  const bottomPadding = Platform.OS === 'web' ? 12 : Math.max(14, insets.bottom - 16);
  // 탭 전환 시 아이콘 알약 영역에 쫀득한 스프링 바운스 적용
  const scaleMap = useRef<Record<TabType, Animated.Value>>({
    home: new Animated.Value(1),
    board: new Animated.Value(1),
    study: new Animated.Value(1),
    chat: new Animated.Value(1),
    profile: new Animated.Value(1),
  }).current;

  useEffect(() => {
    const anim = scaleMap[activeTab];
    if (!anim) return;
    anim.setValue(0.86);
    Animated.spring(anim, {
      toValue: 1,
      tension: 140,
      friction: 8,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [activeTab]);

  return (
    <View style={[styles.bottomNav, { paddingBottom: bottomPadding }]}>
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={styles.navItem}
            onPress={() => onChangeTab(tab.id)}
            activeOpacity={0.75}
            accessibilityLabel={tab.label}
          >
            <Animated.View
              style={[
                styles.iconPill,
                { transform: [{ scale: scaleMap[tab.id] }] },
              ]}
            >
              <Ionicons
                name={isActive ? tab.activeIcon : tab.inactiveIcon}
                size={22}
                color={isActive ? COLORS.accent : COLORS.navMuted}
              />
              {tab.id === 'chat' && unreadChatCount > 0 && (
                <View style={styles.chatBadge}>
                  <Text style={styles.chatBadgeText}>
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </Text>
                </View>
              )}
            </Animated.View>
            <Text
              style={[styles.tabLabel, isActive && styles.tabLabelActive]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.navBorder,
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  navItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconPill: {
    width: 44,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.navMuted,
    letterSpacing: -0.2,
  },
  tabLabelActive: {
    color: COLORS.accent,
    fontWeight: '800',
  },
  chatBadge: {
    position: 'absolute',
    top: -3,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  chatBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
  },
});
