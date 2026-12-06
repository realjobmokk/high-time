// 🎓 HighTime (고교타임) - 대한민국 고등학생 커뮤니티 & 학교생활 플랫폼
// React Native + Expo TypeScript 메인 앱 파일

import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  StatusBar,
  Alert,
  Platform,
  useWindowDimensions,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// 타입 정의
import {
  CurrentUser,
  School,
  SocialProvider,
  MajorPost,
  SchoolPost,
  DirectQuestion,
  ChatRoom,
  ChatMessage,
  NotificationItem,
  PostComment,
  CustomTimetableBlock,
} from './src/types';

// 초기 빈 데이터 및 랜딩페이지 체험 모드(?preview=1) 고정 데이터
import {
  INITIAL_MAJOR_POSTS,
  INITIAL_SCHOOL_POSTS,
  INITIAL_DIRECT_QUESTIONS,
  INITIAL_CHAT_ROOMS,
  INITIAL_NOTIFICATIONS,
} from './src/data/mockData';
import {
  PREVIEW_USER,
  PREVIEW_SCHOOL,
  PREVIEW_MAJOR_POSTS,
  PREVIEW_SCHOOL_POSTS,
  PREVIEW_CHAT_ROOMS,
  PREVIEW_NOTIFICATIONS,
  PREVIEW_TIMETABLE,
} from './src/data/previewData';

// 컴포넌트 임포트
import { Header } from './src/components/Header';
import { BottomNav, TabType } from './src/components/BottomNav';
import { COLORS } from './src/theme/colors';
import { HomeTab } from './src/components/tabs/HomeTab';
import { MajorBoardTab } from './src/components/tabs/MajorBoardTab';
import { SchoolBoardTab } from './src/components/tabs/SchoolBoardTab';
import { CounselingTab } from './src/components/tabs/CounselingTab';
import { StudyToolsPanel } from './src/components/StudyToolsPanel';
import { DirectChatTab } from './src/components/tabs/DirectChatTab';
import { ProfileTab } from './src/components/tabs/ProfileTab';
import { LoginScreen } from './src/components/LoginScreen';
import { PhoneModal } from './src/components/PhoneModal';

// 모달 임포트
import { AuthModal } from './src/modals/AuthModal';
import { NotificationModal } from './src/modals/NotificationModal';
import { WritePostModal } from './src/modals/WritePostModal';
import { PostDetailModal } from './src/modals/PostDetailModal';
import { AskQuestionModal } from './src/modals/AskQuestionModal';
import { ReportPostModal } from './src/modals/ReportPostModal';
import {
  loadHiddenPostIds,
  submitPostReport,
  ReportBoardType,
} from './src/services/reportService';
import { ChatRequestModal } from './src/modals/ChatRequestModal';

// Supabase (PostgreSQL on AWS) 데이터베이스 서비스 임포트
import {
  isSupabaseConfigured,
  fetchMajorPostsFromDb,
  insertMajorPostToDb,
  updateMajorPostInDb,
  deleteMajorPostFromDb,
  fetchSchoolPostsFromDb,
  insertSchoolPostToDb,
  deleteSchoolPostFromDb,
  updateSchoolPostInteractionInDb,
  fetchDirectQuestionsFromDb,
  insertDirectQuestionToDb,
  deleteDirectQuestionFromDb,
  deleteChatRoomFromDb,
  saveUserAvatarToDb,
  updateDirectQuestionAnswerInDb,
  saveVerifiedUserToDb,
  fetchLatestVerifiedUserFromDb,
  fetchUserTimetableFromDb,
  saveUserTimetableToDb,
  fetchUserCalendarEventsFromDb,
  fetchChatRoomsFromDb,
  upsertChatMessageToDb,
  markChatRoomReadInDb,
  subscribeChatRoomsRealtime,
  subscribePostsRealtime,
  buildUserChatKey,
  buildPairRoomId,
  supabase,
  getGoogleSessionUser,
  signOutSupabaseAuth,
  fetchUserByLoginId,
} from './src/services/supabaseService';
import { searchNeisHighSchools } from './src/services/neisService';
import {
  sendBrowserPushNotification,
  requestPushPermission,
  syncNativeCalendarNotifications,
  loadNotificationSettings,
} from './src/services/pushNotificationService';

export default function App() {
  // 랜딩페이지 임베드(?preview=1) 시 로그인 화면 없이 바로 체험 모드로 진입
  const isPreviewMode =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === '1';

  // =========================================================
  //  1. 로그인 여부 & 사용자 · 소속 학교 상태
  // =========================================================
  const [isLoggedIn, setIsLoggedIn] = useState(isPreviewMode);
  const [googlePendingUser, setGooglePendingUser] = useState<{
    provider?: 'google' | 'kakao';
    email: string;
    name: string;
    avatarUrl?: string;
  } | null>(null);
  const [googleLoginError, setGoogleLoginError] = useState<string | null>(null);
  const { width: windowWidth } = useWindowDimensions();
  const isSmallMobileWeb = Platform.OS === 'web' && windowWidth <= 520;

  // 웹/모바일 브라우저에서 바깥 배경 동기화 + 새 Supabase 프로젝트 전환 시 구 로컬 캐시 1회 초기화
  useEffect(() => {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const ACTIVE_PROJECT_TAG = 'caxkxzlvusyqywdixuhh';
        if (localStorage.getItem('hightime_db_project_id') !== ACTIVE_PROJECT_TAG) {
          Object.keys(localStorage).forEach((k) => {
            if (k.startsWith('hightime_') || k.startsWith('sb-')) {
              localStorage.removeItem(k);
            }
          });
          localStorage.setItem('hightime_db_project_id', ACTIVE_PROJECT_TAG);
        }
      } catch { }
    }

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const bg = isSmallMobileWeb ? '#ffffff' : '#0f172a';
      document.documentElement.style.backgroundColor = bg;
      document.body.style.backgroundColor = bg;
      document.body.style.margin = '0';
      document.body.style.minHeight = '100dvh';
    }
  }, [isSmallMobileWeb]);

  const [currentUser, setCurrentUser] = useState<CurrentUser>(
    isPreviewMode
      ? PREVIEW_USER
      : {
        socialProvider: 'kakao',
        email: '',
        name: '',
        nickname: '',
        bio: '',
        targetMajor: '컴퓨터·IT·인공지능',
        birthDate: '',
        telecom: 'SKT',
        phone: '',
        grade: '고2',
        certFileName: '',
        isVerified: false,
        passVerified: false,
        certVerified: false,
        verifiedAt: '',
      }
  );

  const [currentSchool, setCurrentSchool] = useState<School>(
    isPreviewMode
      ? PREVIEW_SCHOOL
      : {
        id: '',
        name: '',
        region: '',
      }
  );

  // =========================================================
  //  2. 탭 & UI 상태
  // =========================================================
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [boardSubTab, setBoardSubTab] = useState<'school' | 'major'>('school');
  // 한 번 방문한 탭/세부탭은 마운트 상태를 유지해 재전환 시 끊김(언마운트·재렌더 랙) 제거
  const [mountedTabs, setMountedTabs] = useState<Record<TabType, boolean>>({
    home: true,
    board: false,
    study: false,
    chat: false,
    profile: false,
  });
  const [mountedBoardSubs, setMountedBoardSubs] = useState<
    Record<'school' | 'major', boolean>
  >({
    school: true,
    major: false,
  });

  useEffect(() => {
    setMountedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  useEffect(() => {
    setMountedBoardSubs((prev) =>
      prev[boardSubTab] ? prev : { ...prev, [boardSubTab]: true }
    );
  }, [boardSubTab]);

  // 메인 5탭 좌우 스와이프 및 60/120fps 스프링 전환 애니메이션
  const TAB_ORDER: TabType[] = ['home', 'board', 'study', 'chat', 'profile'];
  const BOARD_SUB_ORDER: ('school' | 'major')[] = ['school', 'major'];
  const tabSlideAnim = React.useRef(new Animated.Value(0)).current;
  const tabFadeAnim = React.useRef(new Animated.Value(1)).current;
  const boardSubSlideAnim = React.useRef(new Animated.Value(0)).current;
  const boardSubFadeAnim = React.useRef(new Animated.Value(1)).current;
  const activeTabRef = React.useRef<TabType>(activeTab);
  activeTabRef.current = activeTab;
  const boardSubTabRef = React.useRef<'school' | 'major'>(boardSubTab);
  boardSubTabRef.current = boardSubTab;
  const isChatFullRef = React.useRef<boolean>(false);

  const switchTabWithMotion = React.useCallback((nextTab: TabType) => {
    const prevIdx = TAB_ORDER.indexOf(activeTabRef.current);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    if (prevIdx === nextIdx) return;

    const dir = nextIdx > prevIdx ? 1 : -1;
    setMountedTabs((prev) => (prev[nextTab] ? prev : { ...prev, [nextTab]: true }));
    setActiveTab(nextTab);

    tabSlideAnim.stopAnimation();
    tabFadeAnim.stopAnimation();
    tabSlideAnim.setValue(dir * 20);
    tabFadeAnim.setValue(0.76);

    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.spring(tabSlideAnim, {
          toValue: 0,
          damping: 28,
          stiffness: 310,
          mass: 0.85,
          overshootClamping: true,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(tabFadeAnim, {
          toValue: 1,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    });
  }, [tabSlideAnim, tabFadeAnim]);

  const switchBoardSubTabWithMotion = React.useCallback(
    (nextSub: 'school' | 'major') => {
      const prevIdx = BOARD_SUB_ORDER.indexOf(boardSubTabRef.current);
      const nextIdx = BOARD_SUB_ORDER.indexOf(nextSub);
      if (prevIdx === nextIdx) return;

      const dir = nextIdx > prevIdx ? 1 : -1;
      setMountedBoardSubs((prev) => (prev[nextSub] ? prev : { ...prev, [nextSub]: true }));
      setBoardSubTab(nextSub);

      boardSubSlideAnim.stopAnimation();
      boardSubFadeAnim.stopAnimation();
      boardSubSlideAnim.setValue(dir * 16);
      boardSubFadeAnim.setValue(0.8);

      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.spring(boardSubSlideAnim, {
            toValue: 0,
            damping: 28,
            stiffness: 330,
            mass: 0.8,
            overshootClamping: true,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(boardSubFadeAnim, {
            toValue: 1,
            duration: 170,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]).start();
      });
    },
    [boardSubSlideAnim, boardSubFadeAnim]
  );

  const tabSwipeResponder = React.useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (evt, gesture) => {
        if (isChatFullRef.current) return false;
        // 웹/모바일 브라우저에서 가로 스크롤 영역(태그 칩 등)이나 입력창 위를 드래그할 때는 탭 스와이프 차단
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          let node: any = evt?.nativeEvent?.target ?? evt?.target;
          while (node && node !== document.body) {
            const tagName = String(node.tagName || '').toUpperCase();
            if (tagName === 'INPUT' || tagName === 'TEXTAREA') {
              return false;
            }
            if (node.dataset?.noTabSwipe === 'true') {
              return false;
            }
            if (
              typeof node.scrollWidth === 'number' &&
              typeof node.clientWidth === 'number' &&
              node.scrollWidth > node.clientWidth + 2
            ) {
              try {
                const style = window.getComputedStyle(node);
                const ox = style.overflowX;
                if (ox === 'auto' || ox === 'scroll') {
                  return false;
                }
              } catch { }
            }
            node = node.parentElement;
          }
        }
        return (
          Math.abs(gesture.dx) > 22 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4
        );
      },
      onPanResponderMove: (_, gesture) => {
        const clamped = Math.max(-70, Math.min(70, gesture.dx * 0.35));
        tabSlideAnim.setValue(clamped);
      },
      onPanResponderRelease: (_, gesture) => {
        const curIdx = TAB_ORDER.indexOf(activeTabRef.current);
        if (gesture.dx < -55 && curIdx < TAB_ORDER.length - 1) {
          switchTabWithMotion(TAB_ORDER[curIdx + 1]);
          return;
        }
        if (gesture.dx > 55 && curIdx > 0) {
          switchTabWithMotion(TAB_ORDER[curIdx - 1]);
          return;
        }
        Animated.spring(tabSlideAnim, {
          toValue: 0,
          tension: 110,
          friction: 12,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(tabSlideAnim, {
          toValue: 0,
          tension: 110,
          friction: 12,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      },
    })
  ).current;

  // 통합 게시판 세부 탭(school/major) 및 입시·학습 탭 이동 헬퍼
  const handleNavigateTab = (
    tab: TabType | 'major' | 'school' | 'counseling'
  ) => {
    if (tab === 'major' || tab === 'school') {
      setBoardSubTab(tab);
      switchTabWithMotion('board');
    } else if (tab === 'counseling') {
      switchTabWithMotion('study');
    } else {
      switchTabWithMotion(tab);
    }
  };
  const [isChatRoomFullOpen, setIsChatRoomFullOpen] = useState(false);
  isChatFullRef.current = isChatRoomFullOpen;
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // 채팅 탭에서 벗어나면 전체화면 대화방 상태 초기화
  useEffect(() => {
    if (activeTab !== 'chat') {
      setIsChatRoomFullOpen(false);
    }
  }, [activeTab]);
  const [isNotiModalOpen, setIsNotiModalOpen] = useState(false);
  const [isProfileSettingsOpen, setIsProfileSettingsOpen] = useState(false);
  const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);
  const [writeTargetBoard, setWriteTargetBoard] = useState<'major' | 'school'>('major');
  const [isPostDetailOpen, setIsPostDetailOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<MajorPost | null>(null);
  const [isAskModalOpen, setIsAskModalOpen] = useState(false);
  const [askDefaultTarget, setAskDefaultTarget] = useState('');
  const [askDefaultTopic, setAskDefaultTopic] = useState('');
  const [activeChatRoomId, setActiveChatRoomId] = useState<string | null>(null);
  const [chatRequestPost, setChatRequestPost] = useState<MajorPost | null>(null);
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  // =========================================================
  //  3. 콘텐츠 상태 (전공게시판 / 우리학교 / 상담 / 채팅 / 알림)
  //  - 랜딩페이지 체험 모드(?preview=1)에서는 고정 데모 데이터로 시작
  // =========================================================
  const [majorPosts, setMajorPosts] = useState<MajorPost[]>(
    isPreviewMode ? PREVIEW_MAJOR_POSTS : INITIAL_MAJOR_POSTS
  );
  const [schoolPosts, setSchoolPosts] = useState<SchoolPost[]>(
    isPreviewMode ? PREVIEW_SCHOOL_POSTS : INITIAL_SCHOOL_POSTS
  );
  const [directQuestions, setDirectQuestions] = useState<DirectQuestion[]>(INITIAL_DIRECT_QUESTIONS);
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>(
    isPreviewMode ? PREVIEW_CHAT_ROOMS : INITIAL_CHAT_ROOMS
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    isPreviewMode ? PREVIEW_NOTIFICATIONS : INITIAL_NOTIFICATIONS
  );
  const notificationsLoadedKeyRef = React.useRef<string>('');
  const sentPushIdsRef = React.useRef<Set<string>>(new Set());

  // 네이티브(iOS/Android) 로그인 시 OS 시스템 푸시 알림 권한 요청
  React.useEffect(() => {
    if (isPreviewMode || !isLoggedIn || Platform.OS === 'web') return;
    requestPushPermission().catch(() => {});
  }, [isPreviewMode, isLoggedIn]);

  // OS 자체 푸시 알림(iOS/Android 네이티브 알림바 & 브라우저 시스템 알림) 즉시 발송 (React 19 배치 누락 방지)
  const dispatchPushNotifications = React.useCallback(
    (incoming: NotificationItem[]) => {
      if (isPreviewMode || incoming.length === 0) return;

      const freshToPush = incoming.filter((n) => !sentPushIdsRef.current.has(n.id));
      const notiSettings = loadNotificationSettings(myChatKey);

      for (const item of freshToPush) {
        sentPushIdsRef.current.add(item.id);

        // 사용자가 프로필 → 설정에서 꺼둔 알림 종류는 OS 푸시 발송 건너뛰기
        const isAllowed =
          item.type === 'comment' || item.type === 'question'
            ? notiSettings.comment
            : item.type === 'like'
              ? notiSettings.like
              : item.type === 'hot'
                ? notiSettings.hot
                : item.type === 'chat'
                  ? notiSettings.chat
                  : notiSettings.schedule;

        if (!isAllowed) continue;

        // 댓글 푸시 알림에는 작성자·댓글 본문을 숨겨 궁금증을 유발하고 잠금화면 프라이버시 보호
        if (item.type === 'comment') {
          const isQuestion = item.id.startsWith('q-comment-noti-');
          sendBrowserPushNotification(
            isQuestion ? '내 입시 질문에 새 답변이 달렸어요' : '내 게시글에 새 댓글이 달렸어요',
            '지금 HighTime에서 어떤 댓글이 달렸는지 확인해 보세요.',
            item.id
          );
        } else {
          sendBrowserPushNotification(item.title, item.message, item.id);
        }
      }

      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const fresh = incoming.filter((n) => !existingIds.has(n.id));
        if (fresh.length === 0) return prev;
        return [...fresh.reverse(), ...prev];
      });
    },
    [isPreviewMode]
  );

  // 로그인한 사용자별 알림 내역 로컬 저장소 복원 (새로고침 시에도 읽음/알림 유지)
  React.useEffect(() => {
    if (isPreviewMode) return;
    if (typeof window === 'undefined' || !window.localStorage) return;
    const userKey = buildUserChatKey(currentUser.username, currentUser.name, currentSchool.name);
    const storageKey = `hightime_notifications_${encodeURIComponent(userKey)}`;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          parsed.forEach((n: any) => {
            if (n?.id) sentPushIdsRef.current.add(String(n.id));
          });
          setNotifications(parsed);
        }
      } else {
        setNotifications(INITIAL_NOTIFICATIONS);
      }
    } catch {
      setNotifications(INITIAL_NOTIFICATIONS);
    }
    notificationsLoadedKeyRef.current = storageKey;
  }, [isPreviewMode, currentUser.username, currentUser.name, currentSchool.name]);

  // 알림 목록이 변경될 때마다 로컬 저장소에 자동 저장
  React.useEffect(() => {
    if (isPreviewMode) return;
    if (typeof window === 'undefined' || !window.localStorage) return;
    const userKey = buildUserChatKey(currentUser.username, currentUser.name, currentSchool.name);
    const storageKey = `hightime_notifications_${encodeURIComponent(userKey)}`;
    if (notificationsLoadedKeyRef.current !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(notifications.slice(0, 50)));
    } catch {
      // 무시
    }
  }, [isPreviewMode, notifications, currentUser.username, currentUser.name, currentSchool.name]);

  // 로그인한 사용자별 고유 시간표 스토리지 키 생성 (다른 사용자와 절대 공유되지 않음)
  const getUserTimetableStorageKey = (
    userName: string,
    schoolName: string,
    username?: string
  ) =>
    username && username.trim()
      ? `hightime_user_timetable_id_${encodeURIComponent(username.trim())}`
      : `hightime_user_timetable_${encodeURIComponent(schoolName.trim())}_${encodeURIComponent(
        userName.trim()
      )}`;

  // 현재 로그인한 사용자가 직접 추가/편집하는 주간 시간표 블록 목록
  const [customTimetable, setCustomTimetable] = useState<CustomTimetableBlock[]>(
    isPreviewMode ? PREVIEW_TIMETABLE : []
  );

  // 로그인한 학생(계정)이 바뀔 때마다 로컬 + Supabase DB에서 해당 계정 전용 시간표 불러오기
  React.useEffect(() => {
    if (isPreviewMode) {
      setCustomTimetable(PREVIEW_TIMETABLE);
      return;
    }
    if (!isLoggedIn || !currentUser.name) {
      setCustomTimetable([]);
      return;
    }

    let isMounted = true;
    const key = getUserTimetableStorageKey(
      currentUser.name,
      currentSchool.name,
      currentUser.username
    );

    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(key);
        setCustomTimetable(saved ? JSON.parse(saved) : []);
      }
    } catch {
      setCustomTimetable([]);
    }

    // 다른 기기에서도 동일한 시간표가 뜨도록 DB에서 계정별 시간표 동기화
    (async () => {
      if (!isSupabaseConfigured()) return;
      const userKey = buildUserChatKey(
        currentUser.username,
        currentUser.name,
        currentSchool.name
      );
      const dbTimetable = await fetchUserTimetableFromDb(
        userKey,
        currentUser.username,
        currentUser.name,
        currentSchool.name
      );
      if (isMounted && Array.isArray(dbTimetable)) {
        setCustomTimetable(dbTimetable);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(key, JSON.stringify(dbTimetable));
          }
        } catch { }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isLoggedIn, isPreviewMode, currentUser.name, currentUser.username, currentSchool.name]);

  // 현재 로그인한 사용자의 시간표에 블록 추가 또는 수정 핸들러 (로컬 + DB 동시 저장)
  const handleAddOrUpdateTimetableBlock = (block: CustomTimetableBlock) => {
    setCustomTimetable((prev) => {
      const exists = prev.some((b) => b.id === block.id);
      const next = exists
        ? prev.map((b) => (b.id === block.id ? block : b))
        : [...prev, block];
      try {
        if (!isPreviewMode && typeof localStorage !== 'undefined' && currentUser.name) {
          const key = getUserTimetableStorageKey(
            currentUser.name,
            currentSchool.name,
            currentUser.username
          );
          localStorage.setItem(key, JSON.stringify(next));
        }
      } catch { }
      if (!isPreviewMode && currentUser.name && isSupabaseConfigured()) {
        const userKey = buildUserChatKey(
          currentUser.username,
          currentUser.name,
          currentSchool.name
        );
        saveUserTimetableToDb(
          userKey,
          next,
          currentUser.username,
          currentUser.name,
          currentSchool.name
        );
      }
      return next;
    });
  };

  // 현재 로그인한 사용자의 시간표에서 블록 삭제 핸들러 (로컬 + DB 동시 반영)
  const handleDeleteTimetableBlock = (blockId: string) => {
    setCustomTimetable((prev) => {
      const next = prev.filter((b) => b.id !== blockId);
      try {
        if (!isPreviewMode && typeof localStorage !== 'undefined' && currentUser.name) {
          const key = getUserTimetableStorageKey(
            currentUser.name,
            currentSchool.name,
            currentUser.username
          );
          localStorage.setItem(key, JSON.stringify(next));
        }
      } catch { }
      if (!isPreviewMode && currentUser.name && isSupabaseConfigured()) {
        const userKey = buildUserChatKey(
          currentUser.username,
          currentUser.name,
          currentSchool.name
        );
        saveUserTimetableToDb(
          userKey,
          next,
          currentUser.username,
          currentUser.name,
          currentSchool.name
        );
      }
      return next;
    });
  };

  // AI 사진 인식으로 생성된 시간표 전체 교체/일괄 반영 핸들러 (로컬 + DB 동시 반영)
  const handleReplaceTimetableBlocks = (blocks: CustomTimetableBlock[]) => {
    setCustomTimetable(blocks);
    try {
      if (!isPreviewMode && typeof localStorage !== 'undefined' && currentUser.name) {
        const key = getUserTimetableStorageKey(
          currentUser.name,
          currentSchool.name,
          currentUser.username
        );
        localStorage.setItem(key, JSON.stringify(blocks));
      }
    } catch { }
    if (!isPreviewMode && currentUser.name && isSupabaseConfigured()) {
      const userKey = buildUserChatKey(
        currentUser.username,
        currentUser.name,
        currentSchool.name
      );
      saveUserTimetableToDb(
        userKey,
        blocks,
        currentUser.username,
        currentUser.name,
        currentSchool.name
      );
    }
  };

  // 읽지 않은 알림 카운트
  const unreadNotiCount = notifications.filter((n) => !n.isRead).length;
  // 읽지 않은 채팅 카운트
  const unreadChatCount = chatRooms.reduce((sum, r) => sum + r.unreadCount, 0);

  // 현재 로그인한 사용자의 채팅 식별자
  const myChatKey = buildUserChatKey(currentUser.username, currentUser.name, currentSchool.name);

  // 게시글 신고 모달 및 신고 후 숨김 처리된 게시글 ID 목록
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(() =>
    loadHiddenPostIds(myChatKey)
  );
  const [reportTarget, setReportTarget] = useState<{
    boardType: ReportBoardType;
    postId: string;
    postTitle: string;
  } | null>(null);

  useEffect(() => {
    setHiddenPostIds(loadHiddenPostIds(myChatKey));
  }, [myChatKey]);

  const handleSubmitReport = async (reason: string, detail: string, hideForMe: boolean) => {
    if (!reportTarget) return;
    const target = reportTarget;
    setReportTarget(null);

    const res = await submitPostReport({
      boardType: target.boardType,
      postId: target.postId,
      postTitle: target.postTitle,
      reason,
      detail,
      reporterKey: myChatKey,
      hideForMe,
    });

    if (hideForMe) {
      setHiddenPostIds((prev) => {
        const next = new Set(prev);
        next.add(target.postId);
        return next;
      });
    }

    Alert.alert(
      '신고 접수 완료',
      res.alreadyReported
        ? '이미 신고하신 게시글입니다.'
        : hideForMe
        ? '신고가 접수되었으며, 해당 게시글을 내 화면에서 숨겼습니다.'
        : '신고가 정상적으로 접수되었습니다. 검토 후 조치하겠습니다.'
    );
  };
  // 이미 벨 알림으로 등록한 채팅 메시지 / 댓글 ID 기록 (중복 알림 방지 + 영구 저장)
  const seenChatNotiIdsRef = React.useRef<Set<string>>(new Set());
  const seenCommentNotiIdsRef = React.useRef<Set<string>>(new Set());

  const getSeenCommentStorageKey = (userKey: string) =>
    `hightime_seen_comment_notis_${userKey}`;

  // 사용자별 저장(스크랩) / 좋아요 게시글 ID 영구 저장/조회
  const getMyScrapsStorageKey = (userKey: string) => `hightime_my_scraps_${userKey}`;
  const getMyLikesStorageKey = (userKey: string) => `hightime_my_likes_${userKey}`;

  const loadStoredIdSet = (storageKey: string): Set<string> => {
    try {
      if (typeof localStorage !== 'undefined' && storageKey) {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set(parsed.map(String));
        }
      }
    } catch { }
    return new Set();
  };

  const toggleStoredId = (storageKey: string, postId: string, shouldAdd: boolean) => {
    try {
      if (typeof localStorage !== 'undefined' && storageKey && postId) {
        const ids = loadStoredIdSet(storageKey);
        if (shouldAdd) ids.add(postId);
        else ids.delete(postId);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(ids)));
      }
    } catch { }
  };

  const loadMyScrapIds = (userKey: string): Set<string> =>
    userKey ? loadStoredIdSet(getMyScrapsStorageKey(userKey)) : new Set();

  const loadMyLikeIds = (userKey: string): Set<string> =>
    userKey ? loadStoredIdSet(getMyLikesStorageKey(userKey)) : new Set();

  const toggleMyScrapIdStorage = (userKey: string, postId: string, nextScrapped: boolean) => {
    if (userKey) toggleStoredId(getMyScrapsStorageKey(userKey), postId, nextScrapped);
  };

  const toggleMyLikeIdStorage = (userKey: string, postId: string, nextLiked: boolean) => {
    if (userKey) toggleStoredId(getMyLikesStorageKey(userKey), postId, nextLiked);
  };

  const loadSeenCommentIds = (userKey: string): Set<string> => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        const raw = localStorage.getItem(getSeenCommentStorageKey(userKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set(parsed.map(String));
        }
      }
    } catch { }
    return new Set();
  };

  const saveSeenCommentIds = (userKey: string, ids: Set<string>) => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        localStorage.setItem(
          getSeenCommentStorageKey(userKey),
          JSON.stringify(Array.from(ids))
        );
      }
    } catch { }
  };

  // 내 게시글별 마지막 확인 좋아요 수 및 인기글 알림 발송 이력 저장/조회
  const getSeenLikeCountsKey = (userKey: string) => `hightime_seen_post_likes_${userKey}`;
  const getSeenHotPostsKey = (userKey: string) => `hightime_seen_hot_posts_${userKey}`;

  const loadSeenLikeCounts = (userKey: string): Record<string, number> => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        const raw = localStorage.getItem(getSeenLikeCountsKey(userKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch { }
    return {};
  };

  const saveSeenLikeCounts = (userKey: string, counts: Record<string, number>) => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        localStorage.setItem(getSeenLikeCountsKey(userKey), JSON.stringify(counts));
      }
    } catch { }
  };

  const loadSeenHotPostIds = (userKey: string): Set<string> => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        const raw = localStorage.getItem(getSeenHotPostsKey(userKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set(parsed.map(String));
        }
      }
    } catch { }
    return new Set();
  };

  const saveSeenHotPostIds = (userKey: string, ids: Set<string>) => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        localStorage.setItem(getSeenHotPostsKey(userKey), JSON.stringify(Array.from(ids)));
      }
    } catch { }
  };

  // 본인이 작성한 게시글 ID(익명 글 포함)를 사용자별로 저장/조회
  const getMyPostIdsStorageKey = (userKey: string) => `hightime_my_post_ids_${userKey}`;

  const loadMyPostIds = (userKey: string): Set<string> => {
    try {
      if (typeof localStorage !== 'undefined' && userKey) {
        const raw = localStorage.getItem(getMyPostIdsStorageKey(userKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return new Set(parsed.map(String));
        }
      }
    } catch { }
    return new Set();
  };

  const addMyPostId = (userKey: string, postId: string) => {
    try {
      if (typeof localStorage !== 'undefined' && userKey && postId) {
        const ids = loadMyPostIds(userKey);
        ids.add(postId);
        localStorage.setItem(
          getMyPostIdsStorageKey(userKey),
          JSON.stringify(Array.from(ids))
        );
      }
    } catch { }
  };

  const getChatRoomsStorageKey = (userKey: string) =>
    `hightime_chat_rooms_${encodeURIComponent(userKey)}`;

  // 로그인 중인 사용자의 채팅방 목록을 localStorage에도 백업해 새로고침 직후 즉시 복원
  React.useEffect(() => {
    if (isPreviewMode || !isLoggedIn || !myChatKey) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(getChatRoomsStorageKey(myChatKey), JSON.stringify(chatRooms));
      }
    } catch { }
  }, [isPreviewMode, isLoggedIn, myChatKey, chatRooms]);

  // 카카오톡 스타일 실시간 1:1 채팅방 동기화 (Supabase Realtime + 2초 주기 갱신)
  const refreshChatRooms = React.useCallback(async () => {
    if (isPreviewMode || !isLoggedIn || !currentUser.name || !isSupabaseConfigured()) return;
    const rooms = await fetchChatRoomsFromDb(myChatKey, currentUser.name, currentSchool.name);
    if (rooms) {
      setChatRooms((prev) => {
        const prevMap = new Map(prev.map((r) => [r.id, r]));
        const merged = rooms.map((dbRoom) => {
          const localRoom = prevMap.get(dbRoom.id);
          if (!localRoom) return dbRoom;
          // DB에 아직 반영 직전인 로컬 메시지가 있으면 누락되지 않도록 병합
          const dbMsgIds = new Set(dbRoom.messages.map((m) => m.id));
          const pendingLocalMsgs = localRoom.messages.filter((m) => !dbMsgIds.has(m.id));
          if (pendingLocalMsgs.length === 0) return dbRoom;
          const combinedMsgs = [...dbRoom.messages, ...pendingLocalMsgs];
          const lastCombined = combinedMsgs[combinedMsgs.length - 1];
          return {
            ...dbRoom,
            messages: combinedMsgs,
            lastMessage: lastCombined?.text || dbRoom.lastMessage,
            lastTime: lastCombined?.time || dbRoom.lastTime,
          };
        });
        const dbIds = new Set(rooms.map((r) => r.id));
        const localOnlyRooms = prev.filter(
          (r) => !dbIds.has(r.id) && (r.messages.length > 0 || activeChatRoomId === r.id)
        );
        return [...localOnlyRooms, ...merged];
      });

      // 상대방이 보낸 안 읽은 새 메시지가 있으면 상단 벨 알림 센터에도 추가
      const incomingNotis: NotificationItem[] = [];
      for (const room of rooms) {
        if (room.unreadCount <= 0) continue;
        // 현재 이 채팅방을 전체화면으로 보고 있는 중이면 알림 생략
        if (activeTab === 'chat' && isChatRoomFullOpen && activeChatRoomId === room.id) {
          continue;
        }
        const unreadPeerMsgs = room.messages.filter(
          (m) => m.sender === 'peer' && !m.isRead && !seenChatNotiIdsRef.current.has(m.id)
        );
        for (const msg of unreadPeerMsgs) {
          seenChatNotiIdsRef.current.add(msg.id);
          incomingNotis.push({
            id: `chat-noti-${msg.id}`,
            type: 'chat',
            title: `${room.peerName}님의 1:1 채팅`,
            message: msg.text,
            time: msg.time || '방금 전',
            isRead: false,
            roomId: room.id,
          });
        }
      }

      if (incomingNotis.length > 0) {
        dispatchPushNotifications(incomingNotis);
      }
    }
  }, [
    isLoggedIn,
    myChatKey,
    currentUser.name,
    currentSchool.name,
    activeTab,
    isChatRoomFullOpen,
    activeChatRoomId,
  ]);

  const refreshChatRoomsRef = React.useRef<() => void>(() => { });
  React.useEffect(() => {
    refreshChatRoomsRef.current = refreshChatRooms;
  }, [refreshChatRooms]);

  React.useEffect(() => {
    if (isPreviewMode) return;
    if (!isLoggedIn) {
      setChatRooms([]);
      return;
    }
    // DB 동기화 전 로컬 캐시에서 먼저 채팅 목록 복원
    if (myChatKey) {
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(getChatRoomsStorageKey(myChatKey));
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setChatRooms(parsed);
            }
          }
        }
      } catch { }
    }
    refreshChatRoomsRef.current();
    // 로그인 중 WebSocket 채널이 탭/대화방 전환으로 끊기지 않도록 ref를 통해 1회만 구독
    const unsubscribe = subscribeChatRoomsRealtime(() => {
      refreshChatRoomsRef.current();
    });
    const poll = setInterval(() => {
      refreshChatRoomsRef.current();
    }, 20000);
    return () => {
      unsubscribe();
      clearInterval(poll);
    };
  }, [isLoggedIn]);

  // Supabase (AWS PostgreSQL) 연결 시 DB 데이터 로드 + 내 글 댓글 실시간 알림 감지
  const syncMajorPostsAndCommentNotis = React.useCallback(async () => {
    if (isPreviewMode || !isSupabaseConfigured()) return;
    const dbMajorRaw = await fetchMajorPostsFromDb();
    if (!dbMajorRaw) return;
    const myPostIds = loadMyPostIds(myChatKey);
    const myScrapIds = loadMyScrapIds(myChatKey);
    const myLikeIds = loadMyLikeIds(myChatKey);
    const dbMajor = dbMajorRaw.map((post) => ({
      ...post,
      isMine: myPostIds.has(post.id) ? true : post.isMine,
      isScrappedByUser: myScrapIds.has(post.id),
      isLikedByUser: myLikeIds.has(post.id),
    }));
    // 실제 DB 게시글을 최상단에 유지하고, 전공별 기본 익명 시드 게시글을 하단에 병합
    const dbIds = new Set(dbMajor.map((p) => p.id));
    setMajorPosts((prev) => {
      const prevById = new Map(prev.map((p) => [p.id, p]));
      const mergedSeeds = INITIAL_MAJOR_POSTS.filter((p) => !dbIds.has(p.id)).map((seed) => {
        const existing = prevById.get(seed.id);
        const liked = myLikeIds.has(seed.id);
        const scrapped = myScrapIds.has(seed.id);
        return {
          ...seed,
          likes: existing ? existing.likes : seed.likes + (liked ? 1 : 0),
          scraps: existing ? existing.scraps : seed.scraps + (scrapped ? 1 : 0),
          comments: existing ? existing.comments : seed.comments,
          commentCount: existing ? existing.commentCount : seed.commentCount,
          isLikedByUser: liked,
          isScrappedByUser: scrapped,
        };
      });
      const nextList = [...dbMajor, ...mergedSeeds];
      // 변경 사항이 없으면 이전 배열 참조를 그대로 반환해 불필요한 전체 리렌더 방지
      if (
        prev.length === nextList.length &&
        prev.every(
          (p, i) =>
            p.id === nextList[i].id &&
            p.likes === nextList[i].likes &&
            p.commentCount === nextList[i].commentCount &&
            p.scraps === nextList[i].scraps &&
            p.title === nextList[i].title &&
            p.isLikedByUser === nextList[i].isLikedByUser &&
            p.isScrappedByUser === nextList[i].isScrappedByUser
        )
      ) {
        return prev;
      }
      return nextList;
    });

    if (!isLoggedIn || !currentUser.name) return;
    // 스토리지에 저장된 이미 확인한 댓글/좋아요/인기글 상태 동기화 (재알림 방지)
    const storedSeen = loadSeenCommentIds(myChatKey);
    storedSeen.forEach((id) => seenCommentNotiIdsRef.current.add(id));
    const seenLikeCounts = loadSeenLikeCounts(myChatKey);
    const seenHotIds = loadSeenHotPostIds(myChatKey);

    // 전체 전공 게시글 중 실시간 인기 1위(좋아요 3개 이상 최다) 계산
    const maxMajorLikes = dbMajor.reduce((max, p) => Math.max(max, p.likes || 0), 0);

    const incomingPostNotis: NotificationItem[] = [];
    let addedSeenComment = false;
    let updatedLikeCounts = false;
    let updatedHotIds = false;

    for (const post of dbMajor) {
      const isMyPost =
        Boolean(post.isMine) ||
        (post.author.school === currentSchool.name &&
          (post.author.nickname === currentUser.name ||
            (Boolean(currentUser.nickname) && post.author.nickname === currentUser.nickname)));
      if (!isMyPost) continue;

      // 1) 내 게시글에 새 댓글이 달렸을 때
      for (const c of post.comments || []) {
        const commentAuthorName = c.author?.nickname || '';
        const isMyComment =
          c.author?.school === currentSchool.name &&
          (commentAuthorName === currentUser.name ||
            (Boolean(currentUser.nickname) && commentAuthorName === currentUser.nickname));
        if (isMyComment) continue;
        if (seenCommentNotiIdsRef.current.has(c.id)) continue;

        seenCommentNotiIdsRef.current.add(c.id);
        addedSeenComment = true;
        incomingPostNotis.push({
          id: `comment-noti-${c.id}`,
          type: 'comment',
          title: `${commentAuthorName || '학생'}님이 내 글에 댓글을 남겼어요`,
          message: c.content,
          time: c.createdAt || '방금 전',
          isRead: false,
          postId: post.id,
          boardType: 'major',
        });
      }

      // 2) 내 게시글에 좋아요가 새로 달렸을 때
      const currentLikes = post.likes || 0;
      const prevLikes = seenLikeCounts[post.id];
      if (prevLikes === undefined) {
        seenLikeCounts[post.id] = currentLikes;
        updatedLikeCounts = true;
      } else if (currentLikes > prevLikes) {
        const diff = currentLikes - prevLikes;
        seenLikeCounts[post.id] = currentLikes;
        updatedLikeCounts = true;
        incomingPostNotis.push({
          id: `like-noti-${post.id}-${currentLikes}`,
          type: 'like',
          title: '내 게시글에 좋아요가 달렸어요',
          message: `"${post.title}" 글에 좋아요 ${diff > 1 ? `+${diff}` : '1개'}가 추가됐어요 (총 ${currentLikes}개)`,
          time: '방금 전',
          isRead: false,
          postId: post.id,
          boardType: 'major',
        });
      } else if (currentLikes < prevLikes) {
        seenLikeCounts[post.id] = currentLikes;
        updatedLikeCounts = true;
      }

      // 3) 내 게시글이 인기 게시글(좋아요 5개 이상 또는 실시간 인기 1위)이 되었을 때
      const isHotPost =
        currentLikes >= 5 || (maxMajorLikes >= 3 && currentLikes === maxMajorLikes);
      if (isHotPost && !seenHotIds.has(post.id)) {
        seenHotIds.add(post.id);
        updatedHotIds = true;
        incomingPostNotis.push({
          id: `hot-noti-${post.id}`,
          type: 'hot',
          title: '내 글이 인기 게시글에 올랐어요!',
          message: `"${post.title}" 글이 많은 친구들의 공감을 받고 있어요.`,
          time: '방금 전',
          isRead: false,
          postId: post.id,
          boardType: 'major',
        });
      }
    }

    if (addedSeenComment) {
      saveSeenCommentIds(myChatKey, seenCommentNotiIdsRef.current);
    }
    if (updatedLikeCounts) {
      saveSeenLikeCounts(myChatKey, seenLikeCounts);
    }
    if (updatedHotIds) {
      saveSeenHotPostIds(myChatKey, seenHotIds);
    }

    if (incomingPostNotis.length > 0) {
      dispatchPushNotifications(incomingPostNotis);
    }
  }, [isLoggedIn, myChatKey, currentUser.name, currentUser.nickname, currentSchool.name]);

  const syncMajorRef = React.useRef<() => void>(() => { });
  React.useEffect(() => {
    syncMajorRef.current = syncMajorPostsAndCommentNotis;
  }, [syncMajorPostsAndCommentNotis]);

  React.useEffect(() => {
    if (isPreviewMode || !isSupabaseConfigured()) return;

    const markMySchoolPosts = (posts: SchoolPost[]) => {
      const myPostIds = loadMyPostIds(myChatKey);
      const myLikeIds = loadMyLikeIds(myChatKey);
      return posts.map((post) => ({
        ...post,
        isMine: myPostIds.has(post.id) ? true : post.isMine,
        isLikedByUser: myLikeIds.has(post.id),
      }));
    };

    const refreshSchoolPosts = async () => {
      const dbSchool = await fetchSchoolPostsFromDb(currentSchool.id);
      if (!dbSchool) return;
      const marked = markMySchoolPosts(dbSchool);
      setSchoolPosts(marked);

      if (!isLoggedIn || !currentUser.name) return;
      const storedSeen = loadSeenCommentIds(myChatKey);
      storedSeen.forEach((id) => seenCommentNotiIdsRef.current.add(id));
      const seenLikeCounts = loadSeenLikeCounts(myChatKey);
      const seenHotIds = loadSeenHotPostIds(myChatKey);
      const maxSchoolLikes = marked.reduce((max, p) => Math.max(max, p.likes || 0), 0);

      const incomingSchoolNotis: NotificationItem[] = [];
      let addedSeenComment = false;
      let updatedLikeCounts = false;
      let updatedHotIds = false;

      for (const post of marked) {
        const isMyPost =
          Boolean(post.isMine) ||
          post.author === currentUser.name ||
          (Boolean(currentUser.nickname) && post.author === currentUser.nickname);
        if (!isMyPost) continue;

        // 1) 우리학교 내 글에 새 댓글
        for (const c of post.comments || []) {
          const isMyComment =
            c.author === currentUser.name ||
            (Boolean(currentUser.nickname) && c.author === currentUser.nickname);
          if (isMyComment) continue;
          if (seenCommentNotiIdsRef.current.has(c.id)) continue;
          seenCommentNotiIdsRef.current.add(c.id);
          addedSeenComment = true;
          incomingSchoolNotis.push({
            id: `school-comment-noti-${c.id}`,
            type: 'comment',
            title: `${c.isAnonymous ? '익명' : c.author || '학생'}님이 내 글에 댓글을 남겼어요`,
            message: c.content,
            time: c.createdAt || '방금 전',
            isRead: false,
            postId: post.id,
            boardType: 'school',
          });
        }

        // 2) 우리학교 내 글에 새 좋아요
        const currentLikes = post.likes || 0;
        const prevLikes = seenLikeCounts[post.id];
        if (prevLikes === undefined) {
          seenLikeCounts[post.id] = currentLikes;
          updatedLikeCounts = true;
        } else if (currentLikes > prevLikes) {
          const diff = currentLikes - prevLikes;
          seenLikeCounts[post.id] = currentLikes;
          updatedLikeCounts = true;
          incomingSchoolNotis.push({
            id: `school-like-noti-${post.id}-${currentLikes}`,
            type: 'like',
            title: '우리학교 내 글에 좋아요가 달렸어요',
            message: `"${post.title}" 글에 좋아요 ${diff > 1 ? `+${diff}` : '1개'}가 추가됐어요 (총 ${currentLikes}개)`,
            time: '방금 전',
            isRead: false,
            postId: post.id,
            boardType: 'school',
          });
        } else if (currentLikes < prevLikes) {
          seenLikeCounts[post.id] = currentLikes;
          updatedLikeCounts = true;
        }

        // 3) 우리학교 인기 게시글 달성
        const isHotSchoolPost =
          currentLikes >= 5 || (maxSchoolLikes >= 3 && currentLikes === maxSchoolLikes);
        if (isHotSchoolPost && !seenHotIds.has(post.id)) {
          seenHotIds.add(post.id);
          updatedHotIds = true;
          incomingSchoolNotis.push({
            id: `school-hot-noti-${post.id}`,
            type: 'hot',
            title: '우리학교 인기 게시글에 올랐어요!',
            message: `"${post.title}" 글이 많은 친구들의 공감을 받고 있어요.`,
            time: '방금 전',
            isRead: false,
            postId: post.id,
            boardType: 'school',
          });
        }
      }

      if (addedSeenComment) saveSeenCommentIds(myChatKey, seenCommentNotiIdsRef.current);
      if (updatedLikeCounts) saveSeenLikeCounts(myChatKey, seenLikeCounts);
      if (updatedHotIds) saveSeenHotPostIds(myChatKey, seenHotIds);

      if (incomingSchoolNotis.length > 0) {
        dispatchPushNotifications(incomingSchoolNotis);
      }
    };

    (async () => {
      const [, dbSchool, dbQuestions] = await Promise.all([
        syncMajorRef.current(),
        fetchSchoolPostsFromDb(currentSchool.id),
        fetchDirectQuestionsFromDb(),
      ]);

      if (dbSchool) setSchoolPosts(markMySchoolPosts(dbSchool));
      if (dbQuestions) setDirectQuestions(dbQuestions);
    })();

    if (!isLoggedIn) return;
    const unsubscribePosts = subscribePostsRealtime(
      () => syncMajorRef.current(),
      () => refreshSchoolPosts()
    );
    const poll = setInterval(async () => {
      syncMajorRef.current();
      refreshSchoolPosts();
      const dbQuestions = await fetchDirectQuestionsFromDb();
      if (dbQuestions) {
        setDirectQuestions(dbQuestions);
        // 내가 올린 입시 질문에 새 댓글이 달렸을 때 푸시 알림 발송
        const myPostIds = loadMyPostIds(myChatKey);
        const incomingQNotis: NotificationItem[] = [];
        let addedQSeen = false;
        for (const q of dbQuestions) {
          if (!myPostIds.has(q.id) || !q.answer) continue;
          let parsedComments: any[] = [];
          try {
            const p = JSON.parse(q.answer);
            if (Array.isArray(p)) parsedComments = p;
          } catch { }
          for (const c of parsedComments) {
            if (!c?.id || seenCommentNotiIdsRef.current.has(c.id)) continue;
            const isSelf =
              c.author === currentUser.name ||
              (Boolean(currentUser.nickname) && c.author === currentUser.nickname);
            if (isSelf) {
              seenCommentNotiIdsRef.current.add(c.id);
              addedQSeen = true;
              continue;
            }
            seenCommentNotiIdsRef.current.add(c.id);
            addedQSeen = true;
            incomingQNotis.push({
              id: `q-comment-noti-${c.id}`,
              type: 'comment',
              title: '내 입시 질문에 새 답변이 달렸어요',
              message: `${c.isAnonymous ? '익명' : c.author}: ${c.content}`,
              time: c.createdAt || '방금 전',
              isRead: false,
            });
          }
        }
        if (addedQSeen) saveSeenCommentIds(myChatKey, seenCommentNotiIdsRef.current);
        if (incomingQNotis.length > 0) dispatchPushNotifications(incomingQNotis);
      }
    }, 30000);
    return () => {
      unsubscribePosts();
      clearInterval(poll);
    };
  }, [currentSchool.id, isLoggedIn]);

  // 설정한 개인 캘린더 일정이 다가올 때(D-1 / 오늘 / 시작 30분 전) 푸시 알림 자동 발송
  React.useEffect(() => {
    if (isPreviewMode || !isLoggedIn) return;

    const checkUpcomingCalendarEvents = async () => {
      const storageKey = `hightime_custom_calendar_${currentSchool.id}_${currentUser.name || 'student'}`;
      let events: any[] = [];

      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) events = parsed;
          }
        }
      } catch { }

      if (events.length === 0 && myChatKey) {
        const dbEvents = await fetchUserCalendarEventsFromDb(myChatKey);
        if (dbEvents && dbEvents.length > 0) events = dbEvents;
      }
      if (events.length === 0) return;
      // 네이티브 OS 스케줄러에도 예약 동기화 (앱 종료 상태에서도 정시에 알림 발송)
      syncNativeCalendarNotifications(events, myChatKey);

      const sentKey = `hightime_sent_schedule_notis_${encodeURIComponent(myChatKey)}`;
      const sentSet = new Set<string>();
      try {
        if (typeof localStorage !== 'undefined') {
          const rawSent = localStorage.getItem(sentKey);
          if (rawSent) {
            const parsed = JSON.parse(rawSent);
            if (Array.isArray(parsed)) parsed.forEach((id) => sentSet.add(String(id)));
          }
        }
      } catch { }

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(tomorrow.getDate()).padStart(2, '0')}`;
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      const upcomingNotis: NotificationItem[] = [];
      let changedSent = false;

      for (const ev of events) {
        if (!ev?.id || !ev?.date || !ev?.title) continue;

        // 1) 내일 예정된 일정 (D-1)
        if (ev.date === tomorrowStr) {
          const notiId = `sched-d1-${ev.id}-${tomorrowStr}`;
          if (!sentSet.has(notiId)) {
            sentSet.add(notiId);
            changedSent = true;
            upcomingNotis.push({
              id: notiId,
              type: 'notice',
              title: '내일 예정된 일정이 있어요 (D-1)',
              message: `"${ev.title}" 일정이 내일(${ev.date.slice(5).replace('-', '/')}) 예정되어 있습니다.`,
              time: '방금 전',
              isRead: false,
            });
          }
        }

        // 2) 오늘 예정된 일정 (D-Day & 시작 30분 전)
        if (ev.date === todayStr) {
          if (!ev.isAllDay && typeof ev.startTime === 'string' && ev.startTime.includes(':')) {
            const [hh, mm] = ev.startTime.split(':').map(Number);
            const evMinutes = hh * 60 + mm;
            const diffMin = evMinutes - nowMinutes;
            if (diffMin > 0 && diffMin <= 30) {
              const soonId = `sched-soon-${ev.id}-${todayStr}`;
              if (!sentSet.has(soonId)) {
                sentSet.add(soonId);
                changedSent = true;
                upcomingNotis.push({
                  id: soonId,
                  type: 'notice',
                  title: '곧 시작하는 일정이 있어요',
                  message: `"${ev.title}" 일정이 약 ${diffMin}분 뒤(${ev.startTime}) 시작됩니다.`,
                  time: '방금 전',
                  isRead: false,
                });
              }
            }
          }

          const ddayId = `sched-d0-${ev.id}-${todayStr}`;
          if (!sentSet.has(ddayId)) {
            sentSet.add(ddayId);
            changedSent = true;
            upcomingNotis.push({
              id: ddayId,
              type: 'notice',
              title: '오늘 예정된 일정이 있어요 (D-Day)',
              message: `"${ev.title}"${!ev.isAllDay && ev.startTime ? ` (${ev.startTime})` : ''} 일정이 오늘입니다!`,
              time: '방금 전',
              isRead: false,
            });
          }
        }
      }

      if (changedSent) {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(sentKey, JSON.stringify(Array.from(sentSet).slice(-120)));
          }
        } catch { }
      }
      if (upcomingNotis.length > 0) {
        dispatchPushNotifications(upcomingNotis);
      }
    };

    checkUpcomingCalendarEvents();
    const timer = setInterval(checkUpcomingCalendarEvents, 60000);
    return () => clearInterval(timer);
  }, [isPreviewMode, isLoggedIn, currentSchool.id, currentUser.name, myChatKey, dispatchPushNotifications]);

  // =========================================================
  //  4. 핸들러 함수들
  // =========================================================

  /** 소속 학교 인증 뱃지 클릭 → 4단계 로그인/인증 모달 즉시 열기 */
  const handlePressSchoolBadge = () => {
    setIsAuthModalOpen(true);
  };

  /** 학생 로그인(DB 조회 완료) 또는 신규 4단계 회원가입 완료 핸들러 */
  const handleCompleteAuth = async (
    authData: {
      username?: string;
      socialProvider: SocialProvider;
      email: string;
      name: string;
      nickname?: string;
      birthDate: string;
      telecom: string;
      phone: string;
      grade: string;
      school: School;
      certFileName: string;
      passVerified: boolean;
      certVerified: boolean;
      verifiedAt: string;
    },
    isNewSignup = true
  ) => {
    let savedProfileImage: string | undefined;
    try {
      if (typeof localStorage !== 'undefined') {
        const imgKey = `hightime_profile_image_${encodeURIComponent(
          authData.username || `${authData.school.name}_${authData.name}`
        )}`;
        savedProfileImage = localStorage.getItem(imgKey) || undefined;
      }
    } catch { }

    const updatedUser: CurrentUser = {
      ...currentUser,
      username: authData.username || currentUser.username,
      socialProvider: authData.socialProvider,
      email: authData.email,
      name: authData.name,
      nickname: authData.nickname || `${authData.name}학생`,
      birthDate: authData.birthDate,
      telecom: authData.telecom,
      phone: authData.phone,
      grade: authData.grade,
      profileImage: savedProfileImage || currentUser.profileImage,
      certFileName: authData.certFileName,
      isVerified: true,
      passVerified: authData.passVerified,
      certVerified: authData.certVerified,
      verifiedAt: authData.verifiedAt,
    };

    setCurrentUser(updatedUser);
    setCurrentSchool(authData.school);
    setIsLoggedIn(true);

    // 일반 아이디/비밀번호 로그인 사용자도 새로고침 시 로그인 유지되도록 로컬 세션 저장
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          'hightime_local_auth_session',
          JSON.stringify({ user: updatedUser, school: authData.school })
        );
      }
    } catch { }

    // 신규 회원가입이거나 학교 재인증인 경우에만 Supabase(AWS PostgreSQL) users 테이블에 INSERT 저장
    if (isNewSignup) {
      await saveVerifiedUserToDb(updatedUser, authData.school);
    }
  };

  /** 하단 [프로필] 탭에서 내 프로필 수정 시 앱 전체 및 DB 즉시 업데이트 */
  const handleUpdateProfile = async (updated: {
    name: string;
    nickname: string;
    grade: string;
    targetMajor: string;
    bio: string;
    phone: string;
    profileImage?: string;
  }) => {
    const nextProfileImage =
      updated.profileImage !== undefined ? updated.profileImage : currentUser.profileImage;
    try {
      if (typeof localStorage !== 'undefined') {
        const imgKey = `hightime_profile_image_${encodeURIComponent(
          currentUser.username || `${currentSchool.name}_${updated.name}`
        )}`;
        if (nextProfileImage) {
          localStorage.setItem(imgKey, nextProfileImage);
        } else {
          localStorage.removeItem(imgKey);
        }
      }
    } catch { }

    const nextUser: CurrentUser = {
      ...currentUser,
      name: updated.name,
      nickname: updated.nickname,
      grade: updated.grade,
      targetMajor: updated.targetMajor,
      bio: updated.bio,
      phone: updated.phone,
      profileImage: nextProfileImage,
    };
    setCurrentUser(nextUser);
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('hightime_local_auth_session');
        if (raw) {
          localStorage.setItem(
            'hightime_local_auth_session',
            JSON.stringify({ user: nextUser, school: currentSchool })
          );
        }
      }
    } catch { }
    await saveVerifiedUserToDb(nextUser, currentSchool);
    if (nextUser.username) {
      saveUserAvatarToDb(nextUser.username, nextProfileImage || null);
    }
  };

  // 새로고침 시 일반 로그인 세션 및 Google OAuth 세션 자동 복원 (체험 모드에서는 차단)
  useEffect(() => {
    if (isPreviewMode) return;
    let isMounted = true;
    let isSyncing = false;

    try {
      if (typeof localStorage !== 'undefined') {
        const savedSession = localStorage.getItem('hightime_local_auth_session');
        if (savedSession) {
          const parsed = JSON.parse(savedSession);
          if (parsed?.user?.name && parsed?.school?.name) {
            setCurrentUser(parsed.user);
            setCurrentSchool(parsed.school);
            setIsLoggedIn(true);
          }
        }
      }
    } catch { }

    const syncGoogleUser = async () => {
      if (isSyncing) return;
      isSyncing = true;
      try {
        const gUser = await getGoogleSessionUser();
        if (!isMounted || !gUser) return;

        const socialProvider = gUser.provider;
        const providerLabel = socialProvider === 'kakao' ? '카카오톡' : 'Google';
        const socialUsername = `${socialProvider}_${(gUser.email || gUser.id).trim().toLowerCase()}`;
        const existingDbUser = await fetchUserByLoginId(socialUsername);

        if (!isMounted) return;

        // 1) 이미 학생 인증까지 마친 소셜(Google/Kakao) 기존 회원 -> DB 정보 불러와서 바로 로그인
        if (existingDbUser && existingDbUser.schoolName) {
          const neisList = await searchNeisHighSchools(existingDbUser.schoolName);
          const matchedSchool: School =
            neisList.find((s) => s.name === existingDbUser.schoolName) ||
            neisList[0] || {
              id: existingDbUser.schoolId || 'school',
              name: existingDbUser.schoolName,
              region: '대한민국',
            };

          if (!isMounted) return;
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.removeItem('hightime_google_oauth_intent');
            }
          } catch { }
          setGoogleLoginError(null);
          setGooglePendingUser(null);
          setCurrentSchool(matchedSchool);
          setCurrentUser((prev) => ({
            ...prev,
            id: gUser.id,
            username: existingDbUser.username,
            socialProvider,
            email: gUser.email,
            name: existingDbUser.name || gUser.name,
            nickname: `${existingDbUser.name || gUser.name}학생`,
            grade: existingDbUser.grade || '고2',
            profileImage: prev.profileImage || gUser.avatarUrl,
            isVerified: true,
            passVerified: existingDbUser.passVerified,
            certVerified: existingDbUser.certVerified,
            verifiedAt: existingDbUser.verifiedAt,
          }));
          setIsLoggedIn(true);
          return;
        }

        // 2) 미가입 소셜(Google/Kakao) 계정인 경우:
        // - [로그인] 화면에서 시도했으면 -> 세션 정리 후 로그인 창으로 돌려보내고 안내 알림 표시
        // - [회원가입] 화면에서 시도했으면 -> 아이디/비밀번호 생성 및 학생 인증 진행
        let oauthIntent = 'login';
        try {
          if (typeof localStorage !== 'undefined') {
            oauthIntent = localStorage.getItem('hightime_google_oauth_intent') || 'login';
            localStorage.removeItem('hightime_google_oauth_intent');
          }
        } catch { }

        if (oauthIntent !== 'signup') {
          await signOutSupabaseAuth();
          if (!isMounted) return;
          const errText = `가입된 ${providerLabel} 계정 정보가 없습니다. 먼저 회원가입에서 ${providerLabel} 계정을 연동해 주세요.`;
          setGooglePendingUser(null);
          setGoogleLoginError(errText);
          setIsLoggedIn(false);
          Alert.alert('로그인 정보 없음', errText);
          return;
        }

        setGoogleLoginError(null);
        setGooglePendingUser({
          provider: socialProvider,
          email: gUser.email,
          name: gUser.name,
          avatarUrl: gUser.avatarUrl,
        });
        setIsLoggedIn(false);
      } finally {
        isSyncing = false;
      }
    };

    // OAuth 리다이렉트 복귀 시 URL에 오류 파라미터가 있으면 로그인 화면에 즉시 표시
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const oauthErrDesc =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');
        if (oauthErrDesc) {
          setGoogleLoginError(`소셜 로그인 오류: ${oauthErrDesc}`);
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch { }
    }

    syncGoogleUser();

    if (supabase) {
      const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          syncGoogleUser();
        }
      });
      return () => {
        isMounted = false;
        authSub.subscription.unsubscribe();
      };
    }

    return () => {
      isMounted = false;
    };
  }, []);

  /** 로그아웃 (확인 모달 후 처음 로그인 화면으로 돌아가기) */
  const handleLogout = () => {
    setIsProfileSettingsOpen(false);
    setDeleteConfirmModal({
      title: '로그아웃',
      message: '정말 로그아웃하시겠습니까?',
      confirmLabel: '로그아웃',
      onConfirm: () => {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.removeItem('hightime_local_auth_session');
          }
        } catch { }
        // 네트워크 지연으로 로그아웃이 멈추지 않도록 백그라운드 로그아웃 처리
        signOutSupabaseAuth().catch(() => {});
        // iOS 확인 모달이 완전히 닫힌 뒤 로그인 화면으로 전환 (UIKit 모달 멈춤 방지)
        const finishLogout = () => {
          setGooglePendingUser(null);
          setIsLoggedIn(false);
          setActiveTab('home');
        };
        if (Platform.OS === 'web') {
          finishLogout();
        } else {
          setTimeout(finishLogout, 220);
        }
      },
    });
  };

  /** 알림 모두 읽음 처리 (삭제하지 않고 읽음 상태만 표시) */
  const handleMarkAllNotiRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  /** 개별 알림 삭제 */
  const handleDeleteNotification = (notiId: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notiId));
  };

  /** 알림 전체 삭제 */
  const handleDeleteAllNotifications = () => {
    setNotifications([]);
  };

  /** 글쓰기 모달 열기 */
  const [writeInitialSchoolCategory, setWriteInitialSchoolCategory] = useState('자유게시판');

  const handleOpenWriteModal = (
    targetBoard: 'major' | 'school',
    initialSchoolCategory?: string
  ) => {
    setWriteTargetBoard(targetBoard);
    setWriteInitialSchoolCategory(initialSchoolCategory || '자유게시판');
    setIsWriteModalOpen(true);
  };

  /** 전공게시판 글 등록 */
  const handleSubmitMajorPost = (post: MajorPost) => {
    addMyPostId(myChatKey, post.id);
    const counts = loadSeenLikeCounts(myChatKey);
    counts[post.id] = 0;
    saveSeenLikeCounts(myChatKey, counts);
    setMajorPosts((prev) => [{ ...post, isMine: true }, ...prev]);
    if (!isPreviewMode) insertMajorPostToDb(post);
  };

  /** 우리학교 글 등록 */
  const handleSubmitSchoolPost = (post: SchoolPost) => {
    addMyPostId(myChatKey, post.id);
    const counts = loadSeenLikeCounts(myChatKey);
    counts[post.id] = 0;
    saveSeenLikeCounts(myChatKey, counts);
    setSchoolPosts((prev) => [{ ...post, isMine: true }, ...prev]);
    if (!isPreviewMode) insertSchoolPostToDb(post, currentSchool.id);
  };

  /** 우리학교 글 좋아요 토글 */
  const handleToggleSchoolLike = (postId: string) => {
    setSchoolPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.isLikedByUser;
        const nextLikes = Math.max(0, post.likes + (nextLiked ? 1 : -1));
        if (!isPreviewMode) {
          toggleMyLikeIdStorage(myChatKey, postId, nextLiked);
          const counts = loadSeenLikeCounts(myChatKey);
          counts[postId] = nextLikes;
          saveSeenLikeCounts(myChatKey, counts);
          updateSchoolPostInteractionInDb(
            postId,
            nextLikes,
            (post.comments || []).length || post.commentCount,
            post.comments
          );
        }
        return { ...post, isLikedByUser: nextLiked, likes: nextLikes };
      })
    );
  };

  /** 우리학교 글 댓글 등록 */
  const handleAddSchoolComment = (postId: string, content: string, isAnonymous: boolean) => {
    const newComment = {
      id: `sc-${Date.now()}`,
      author: currentUser.name || '학생',
      grade: currentUser.grade || '고2',
      isAnonymous,
      content,
      createdAt: '방금 전',
    };
    setSchoolPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextComments = [...(post.comments || []), newComment];
        if (!isPreviewMode) {
          updateSchoolPostInteractionInDb(postId, post.likes, nextComments.length, nextComments);
        }
        return {
          ...post,
          comments: nextComments,
          commentCount: nextComments.length,
        };
      })
    );
  };

  /** 우리학교 글 댓글 삭제 (확인 모달 포함) */
  const handleDeleteSchoolComment = (postId: string, commentId: string) => {
    setDeleteConfirmModal({
      title: '댓글 삭제',
      message: '이 댓글을 삭제하시겠습니까?\n삭제된 댓글은 복구할 수 없습니다.',
      confirmLabel: '삭제',
      onConfirm: () => {
        setSchoolPosts((prev) =>
          prev.map((post) => {
            if (post.id !== postId) return post;
            const nextComments = (post.comments || []).filter((c) => c.id !== commentId);
            if (!isPreviewMode) {
              updateSchoolPostInteractionInDb(
                postId,
                post.likes,
                nextComments.length,
                nextComments
              );
            }
            return {
              ...post,
              comments: nextComments,
              commentCount: nextComments.length,
            };
          })
        );
      },
    });
  };

  /** 전공게시판 글 수정 (본인 글만) */
  const handleEditMajorPost = (postId: string, nextTitle: string, nextContent: string) => {
    setMajorPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, title: nextTitle, content: nextContent } : p))
    );
    if (selectedPost?.id === postId) {
      setSelectedPost((prev) =>
        prev ? { ...prev, title: nextTitle, content: nextContent } : null
      );
    }
    if (!isPreviewMode) {
      updateMajorPostInDb(postId, { title: nextTitle, content: nextContent });
    }
  };

  /** 입시 질문 게시글 삭제 (확인 모달 포함) */
  const handleDeleteDirectQuestion = (questionId: string) => {
    setDeleteConfirmModal({
      title: '입시 질문 삭제',
      message: '이 입시 질문을 삭제하시겠습니까?\n삭제된 질문은 복구할 수 없습니다.',
      confirmLabel: '삭제',
      onConfirm: () => {
        setDirectQuestions((prev) => prev.filter((q) => q.id !== questionId));
        if (!isPreviewMode) deleteDirectQuestionFromDb(questionId);
      },
    });
  };

  /** 1:1 채팅방 나가기 (확인 모달 포함) */
  const handleLeaveChatRoom = (roomId: string) => {
    setDeleteConfirmModal({
      title: '채팅방 나가기',
      message: '이 채팅방에서 나가시겠습니까?\n대화 내역이 목록에서 삭제됩니다.',
      confirmLabel: '나가기',
      onConfirm: () => {
        setChatRooms((prev) => prev.filter((r) => r.id !== roomId));
        setActiveChatRoomId(null);
        setIsChatRoomFullOpen(false);
        if (!isPreviewMode) deleteChatRoomFromDb(roomId);
      },
    });
  };

  /** 전공게시판 글 삭제 (익명 글 포함 본인 글만 삭제 가능) */
  const handleDeleteMajorPost = (postId: string, skipConfirm = false) => {
    const target = majorPosts.find((p) => p.id === postId);
    const isActuallyMine =
      target &&
      (Boolean(target.isMine) ||
        loadMyPostIds(myChatKey).has(target.id) ||
        (target.author.school === currentSchool.name &&
          (target.author.nickname === currentUser.name ||
            (Boolean(currentUser.nickname) && target.author.nickname === currentUser.nickname))));

    if (!isActuallyMine) {
      Alert.alert('권한 없음', '본인이 작성한 글만 삭제할 수 있습니다.');
      return;
    }

    const executeDelete = () => {
      setMajorPosts((prev) => prev.filter((p) => p.id !== postId));
      if (!isPreviewMode) deleteMajorPostFromDb(postId);
      if (selectedPost?.id === postId) {
        setSelectedPost(null);
        setIsPostDetailOpen(false);
      }
    };

    if (skipConfirm) {
      executeDelete();
      return;
    }

    setDeleteConfirmModal({
      title: '게시글 삭제',
      message: '삭제하시겠습니까?\n삭제된 글은 복구할 수 없습니다.',
      onConfirm: executeDelete,
    });
  };

  /** 우리학교 글 삭제 (익명 글 포함 본인 글만 삭제 가능) */
  const handleDeleteSchoolPost = (postId: string) => {
    const target = schoolPosts.find((p) => p.id === postId);
    const isActuallyMine =
      target &&
      (Boolean(target.isMine) ||
        loadMyPostIds(myChatKey).has(target.id) ||
        target.author === currentUser.name ||
        (Boolean(currentUser.nickname) && target.author === currentUser.nickname));
    if (!isActuallyMine) {
      Alert.alert('권한 없음', '본인이 작성한 글만 삭제할 수 있습니다.');
      return;
    }

    setDeleteConfirmModal({
      title: '게시글 삭제',
      message: '삭제하시겠습니까?\n삭제된 글은 복구할 수 없습니다.',
      onConfirm: () => {
        setSchoolPosts((prev) => prev.filter((p) => p.id !== postId));
        if (!isPreviewMode) deleteSchoolPostFromDb(postId);
      },
    });
  };

  /** 좋아요 토글 (로컬 영구 저장 + DB 동기화) */
  const handleToggleLike = (postId: string) => {
    setMajorPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const liked = Boolean(post.isLikedByUser);
        const nextLiked = !liked;
        const nextLikes = Math.max(0, post.likes + (liked ? -1 : 1));
        if (!isPreviewMode) {
          toggleMyLikeIdStorage(myChatKey, postId, nextLiked);
          const counts = loadSeenLikeCounts(myChatKey);
          counts[postId] = nextLikes;
          saveSeenLikeCounts(myChatKey, counts);
          if (!postId.startsWith('seed-major-')) {
            updateMajorPostInDb(postId, { likes: nextLikes });
          }
        }
        return {
          ...post,
          likes: nextLikes,
          isLikedByUser: nextLiked,
        };
      })
    );
    if (selectedPost?.id === postId) {
      setSelectedPost((prev) => {
        if (!prev) return null;
        const liked = prev.isLikedByUser;
        return { ...prev, likes: liked ? prev.likes - 1 : prev.likes + 1, isLikedByUser: !liked };
      });
    }
  };

  /** 스크랩(북마크) 토글 (로컬 영구 저장 + DB 동기화) */
  const handleToggleScrap = (postId: string) => {
    setMajorPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const scrapped = Boolean(post.isScrappedByUser);
        const nextScrapped = !scrapped;
        const nextScraps = Math.max(0, post.scraps + (scrapped ? -1 : 1));
        if (!isPreviewMode) {
          toggleMyScrapIdStorage(myChatKey, postId, nextScrapped);
          if (!postId.startsWith('seed-major-')) {
            updateMajorPostInDb(postId, { scraps: nextScraps });
          }
        }
        return {
          ...post,
          scraps: nextScraps,
          isScrappedByUser: nextScrapped,
        };
      })
    );
    if (selectedPost?.id === postId) {
      setSelectedPost((prev) => {
        if (!prev) return null;
        const scrapped = Boolean(prev.isScrappedByUser);
        return {
          ...prev,
          scraps: Math.max(0, prev.scraps + (scrapped ? -1 : 1)),
          isScrappedByUser: !scrapped,
        };
      });
    }
  };

  /** 댓글 등록 */
  const handleAddComment = (postId: string, comment: PostComment) => {
    setMajorPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const updated = [...(post.comments || []), comment];
        if (!isPreviewMode && !postId.startsWith('seed-major-')) {
          updateMajorPostInDb(postId, { comments: updated, commentCount: updated.length });
        }
        return { ...post, comments: updated, commentCount: updated.length };
      })
    );
    if (selectedPost?.id === postId) {
      setSelectedPost((prev) => {
        if (!prev) return null;
        const updated = [...(prev.comments || []), comment];
        return { ...prev, comments: updated, commentCount: updated.length };
      });
    }
  };

  /** 댓글 삭제 (내 댓글만, 확인 모달 포함) */
  const handleDeleteComment = (postId: string, commentId: string, skipConfirm = false) => {
    const executeDelete = () => {
      setMajorPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          const updated = (post.comments || []).filter((c) => c.id !== commentId);
          if (!isPreviewMode && !postId.startsWith('seed-major-')) {
            updateMajorPostInDb(postId, { comments: updated, commentCount: updated.length });
          }
          return { ...post, comments: updated, commentCount: updated.length };
        })
      );
      if (selectedPost?.id === postId) {
        setSelectedPost((prev) => {
          if (!prev) return null;
          const updated = (prev.comments || []).filter((c) => c.id !== commentId);
          return { ...prev, comments: updated, commentCount: updated.length };
        });
      }
    };

    if (skipConfirm) {
      executeDelete();
      return;
    }

    setDeleteConfirmModal({
      title: '댓글 삭제',
      message: '이 댓글을 삭제하시겠습니까?\n삭제된 댓글은 복구할 수 없습니다.',
      confirmLabel: '삭제',
      onConfirm: executeDelete,
    });
  };

  /** 게시글 상세 보기 열기 */
  const handleSelectPost = (post: MajorPost) => {
    setSelectedPost(post);
    setIsPostDetailOpen(true);
  };

  /** 입시 질문 모달 열기 (뉴스 소식 연동 시 기본 분야·제목 자동 입력 지원) */
  const handleOpenAskModal = (target = '', topic = '') => {
    setAskDefaultTarget(target);
    setAskDefaultTopic(topic);
    setIsAskModalOpen(true);
  };

  /** 전공게시판 게시글에서 작성자에게 [1:1 채팅 신청] 클릭 시 메시지 작성 모달 오픈 */
  const handleStartDirectChatFromPost = (post: MajorPost) => {
    // 익명 게시글에는 1:1 채팅 신청 차단
    if (post.author.isAnonymous || post.author.nickname === '익명') {
      Alert.alert('안내', '익명 게시글에는 1:1 채팅을 보낼 수 없습니다.');
      return;
    }
    // 본인이 작성한 게시글(익명 포함)에는 1:1 채팅 신청 차단
    const isMine =
      Boolean(post.isMine) ||
      loadMyPostIds(myChatKey).has(post.id) ||
      (post.author.school === currentSchool.name &&
        (post.author.nickname === currentUser.name ||
          (Boolean(currentUser.nickname) && post.author.nickname === currentUser.nickname)));
    if (isMine) {
      Alert.alert('안내', '본인이 작성한 글에는 1:1 채팅을 보낼 수 없습니다.');
      return;
    }
    setIsPostDetailOpen(false);
    setSelectedPost(null);
    setChatRequestPost(post);
  };

  /** 사용자가 직접 작성한 1:1 채팅 신청 메시지를 전송하고 채팅방 열기 */
  const handleSendDirectChatRequest = (post: MajorPost, messageText: string) => {
    const peerDisplayName = post.author.isAnonymous ? '익명 멘토' : post.author.nickname;
    const peerSchoolInfo = `${post.author.school} ${post.author.grade}`;
    const peerKey = buildUserChatKey(undefined, post.author.nickname, post.author.school);
    const roomId = buildPairRoomId(myChatKey, peerKey);

    const nowTimeStr = new Date().toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const userMessage: ChatMessage = {
      id: `m-${Date.now()}`,
      sender: 'me',
      senderKey: myChatKey,
      senderName: currentUser.name,
      text: messageText,
      time: nowTimeStr,
      isRead: false,
    };

    setChatRooms((prev) => {
      const existing = prev.find((r) => r.id === roomId);
      if (existing) {
        return prev.map((r) =>
          r.id === roomId
            ? {
              ...r,
              lastMessage: messageText,
              lastTime: nowTimeStr,
              messages: [...r.messages, userMessage],
            }
            : r
        );
      }

      const newRoom: ChatRoom = {
        id: roomId,
        peerKey,
        peerName: peerDisplayName,
        peerSchool: peerSchoolInfo,
        avatar: peerDisplayName.slice(0, 1),
        avatarBg: post.author.avatarColor || '#dc2626',
        unreadCount: 0,
        lastMessage: messageText,
        lastTime: nowTimeStr,
        safetyNotice:
          '건전하고 안전한 학생 간 학습·진로 교류를 위해 개인 연락처 요구 및 비방 행위는 자동 차단됩니다.',
        messages: [userMessage],
      };
      return [newRoom, ...prev];
    });

    if (!isPreviewMode) {
      upsertChatMessageToDb({
        roomId,
        myKey: myChatKey,
        myName: currentUser.name,
        mySchool: currentSchool.name,
        peerKey,
        peerName: peerDisplayName,
        peerSchool: post.author.school,
        avatarBg: post.author.avatarColor || '#dc2626',
        newMessage: { id: userMessage.id, text: messageText, time: nowTimeStr },
      });
    }

    setChatRequestPost(null);
    setActiveChatRoomId(roomId);
    setActiveTab('chat');
  };

  /** 게시글에서 1:1 채팅으로 바로 연결 */
  const handleQuickAsk = (post: MajorPost) => {
    handleStartDirectChatFromPost(post);
  };

  /** 입시 질문 등록 (내가 작성한 글 ID 저장 + DB 저장) */
  const handleSubmitQuestion = (question: DirectQuestion) => {
    addMyPostId(myChatKey, question.id);
    setDirectQuestions((prev) => [question, ...prev]);
    insertDirectQuestionToDb(question);
  };

  /** 입시 질문 댓글(답변) 등록 (익명 지원) */
  const handleAddQuestionComment = (
    questionId: string,
    content: string,
    isAnonymous = false
  ) => {
    const newComment = {
      id: `qc-${Date.now()}`,
      author: currentUser.name || '학생',
      grade: currentUser.grade || '고2',
      isAnonymous,
      content,
      createdAt: '방금 전',
    };
    setDirectQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== questionId) return q;
        let existing: any[] = [];
        if (q.answer) {
          try {
            const parsed = JSON.parse(q.answer);
            existing = Array.isArray(parsed)
              ? parsed
              : [{ id: 'legacy-answer', author: '선배 답변', content: q.answer, createdAt: q.answeredAt || '방금 전' }];
          } catch {
            existing = [{ id: 'legacy-answer', author: '선배 답변', content: q.answer, createdAt: q.answeredAt || '방금 전' }];
          }
        }
        const nextComments = [...existing, newComment];
        const nextAnswerJson = JSON.stringify(nextComments);
        updateDirectQuestionAnswerInDb(questionId, nextAnswerJson, '답변완료', '방금 전');
        return {
          ...q,
          answer: nextAnswerJson,
          status: '답변완료',
          answeredAt: '방금 전',
        };
      })
    );
  };

  /** 입시 질문 댓글(답변) 삭제 (확인 모달 + DB 동기화) */
  const handleDeleteQuestionComment = (questionId: string, commentId: string) => {
    setDeleteConfirmModal({
      title: '댓글 삭제',
      message: '이 댓글을 삭제하시겠습니까?',
      confirmLabel: '삭제',
      onConfirm: () => {
        setDirectQuestions((prev) =>
          prev.map((q) => {
            if (q.id !== questionId) return q;
            let existing: any[] = [];
            if (q.answer) {
              try {
                const parsed = JSON.parse(q.answer);
                existing = Array.isArray(parsed) ? parsed : [];
              } catch {
                existing = [];
              }
            }
            const nextComments = existing.filter((c) => c.id !== commentId);
            const nextAnswerJson = nextComments.length > 0 ? JSON.stringify(nextComments) : '';
            const nextStatus: '답변완료' | '답변대기중' =
              nextComments.length > 0 ? '답변완료' : '답변대기중';
            if (!isPreviewMode) {
              updateDirectQuestionAnswerInDb(
                questionId,
                nextAnswerJson,
                nextStatus,
                nextComments.length > 0 ? q.answeredAt || '방금 전' : ''
              );
            }
            return {
              ...q,
              answer: nextComments.length > 0 ? nextAnswerJson : null,
              status: nextStatus,
              answeredAt: nextComments.length > 0 ? q.answeredAt : null,
            };
          })
        );
      },
    });
  };

  /** 채팅방 메시지 전송 및 실시간 DB 저장 */
  const handleUpdateChatRoom = (roomId: string, messages: ChatMessage[]) => {
    const targetRoom = chatRooms.find((r) => r.id === roomId);
    const lastMsg = messages[messages.length - 1];
    setChatRooms((prev) =>
      prev.map((room) => {
        if (room.id !== roomId) return room;
        return {
          ...room,
          messages,
          lastMessage: lastMsg?.text || room.lastMessage,
          lastTime: lastMsg?.time || room.lastTime,
          unreadCount: 0,
        };
      })
    );

    if (!isPreviewMode && targetRoom && lastMsg && lastMsg.sender === 'me') {
      upsertChatMessageToDb({
        roomId,
        myKey: myChatKey,
        myName: currentUser.name,
        mySchool: currentSchool.name,
        peerKey:
          targetRoom.peerKey ||
          buildUserChatKey(undefined, targetRoom.peerName, targetRoom.peerSchool),
        peerName: targetRoom.peerName,
        peerSchool: targetRoom.peerSchool,
        avatarBg: targetRoom.avatarBg,
        newMessage: { id: lastMsg.id, text: lastMsg.text, time: lastMsg.time },
      });
    }
  };

  /** 채팅방 입장 시 읽음 처리 + 해당 방의 벨 알림 제거 */
  const handleMarkRoomRead = (roomId: string) => {
    setChatRooms((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r))
    );
    setNotifications((prev) => prev.filter((n) => n.roomId !== roomId));
    if (!isPreviewMode) markChatRoomReadInDb(roomId, myChatKey);
  };

  /** 새 채팅 상대 선택 시 1:1 카톡방 생성/이동 */
  const handleStartPeerChat = (peer: {
    key: string;
    name: string;
    school: string;
    grade: string;
  }) => {
    const roomId = buildPairRoomId(myChatKey, peer.key);
    const existing = chatRooms.find((r) => r.id === roomId);
    if (!existing) {
      const nowTimeStr = new Date().toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const newRoom: ChatRoom = {
        id: roomId,
        peerKey: peer.key,
        peerName: peer.name,
        peerSchool: peer.school,
        avatar: peer.name.slice(0, 1),
        avatarBg: '#dc2626',
        unreadCount: 0,
        lastMessage: '대화를 시작해 보세요!',
        lastTime: nowTimeStr,
        safetyNotice:
          '개인 연락처(전화번호·SNS) 요구 및 비속어는 자동 차단됩니다.',
        messages: [],
      };
      setChatRooms((prev) => [newRoom, ...prev]);
    }
    setActiveChatRoomId(roomId);
  };

  // =========================================================
  //  5. 현재 활성 탭에 따른 본문 화면 렌더링 (Lazy Keep-Alive로 탭 전환 끊김 제거)
  // =========================================================
  const renderTabContent = () => {
    const myMajorPostsList = mountedTabs.profile
      ? majorPosts.filter(
          (p) =>
            Boolean(p.isMine) ||
            (p.author.school === currentSchool.name &&
              (p.author.nickname === currentUser.name ||
                (Boolean(currentUser.nickname) &&
                  p.author.nickname === currentUser.nickname)))
        )
      : [];
    const mySchoolPostsList = mountedTabs.profile
      ? schoolPosts.filter(
          (p) =>
            Boolean(p.isMine) ||
            p.author === currentUser.name ||
            (Boolean(currentUser.nickname) && p.author === currentUser.nickname)
        )
      : [];
    const scrappedMajorPostsList = mountedTabs.profile
      ? majorPosts.filter((p) => Boolean(p.isScrappedByUser))
      : [];
    const myDirectQuestionsList = mountedTabs.profile
      ? directQuestions.filter((q) => loadMyPostIds(myChatKey).has(q.id))
      : [];

    const visibleMajorPosts = majorPosts.filter((p) => !hiddenPostIds.has(p.id));
    const visibleSchoolPosts = schoolPosts.filter((p) => !hiddenPostIds.has(p.id));

    return (
      <View style={{ flex: 1 }}>
        {mountedTabs.home && (
          <View style={{ flex: 1, display: activeTab === 'home' ? 'flex' : 'none' }}>
            <HomeTab
              isPreviewMode={isPreviewMode}
              currentUser={currentUser}
              currentSchool={currentSchool}
              hotPosts={[...visibleMajorPosts].sort((a, b) => b.likes - a.likes)}
              customTimetable={customTimetable}
              onAddOrUpdateTimetableBlock={handleAddOrUpdateTimetableBlock}
              onDeleteTimetableBlock={handleDeleteTimetableBlock}
              onReplaceTimetableBlocks={handleReplaceTimetableBlocks}
              onNavigateTab={handleNavigateTab}
              onOpenWriteModal={handleOpenWriteModal}
              onSelectPost={handleSelectPost}
              onOpenAskModal={() => handleOpenAskModal()}
            />
          </View>
        )}

        {mountedTabs.board && (
          <View style={{ flex: 1, display: activeTab === 'board' ? 'flex' : 'none' }}>
            {/* 통합 게시판 상단 세부 전환 바 (우리학교 | 전국·전공) */}
            <View style={styles.boardHubBar}>
              {(
                [
                  { id: 'school', label: '우리학교' },
                  { id: 'major', label: '전국·전공' },
                ] as const
              ).map((item) => {
                const isActive = boardSubTab === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.boardHubBtn}
                    onPress={() => switchBoardSubTabWithMotion(item.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.boardHubText, isActive && styles.boardHubTextActive]}>
                      {item.label}
                    </Text>
                    {isActive && <View style={styles.boardHubUnderline} />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Animated.View
              style={{
                flex: 1,
                opacity: boardSubFadeAnim,
                transform: [{ translateX: boardSubSlideAnim }],
              }}
            >
              {mountedBoardSubs.school && (
                <View style={{ flex: 1, display: boardSubTab === 'school' ? 'flex' : 'none' }}>
                  <SchoolBoardTab
                    currentSchool={currentSchool}
                    currentUser={currentUser}
                    posts={visibleSchoolPosts}
                    onDeletePost={handleDeleteSchoolPost}
                    onOpenWriteModal={(cat) => handleOpenWriteModal('school', cat)}
                    onToggleLike={handleToggleSchoolLike}
                    onAddComment={handleAddSchoolComment}
                    onDeleteComment={handleDeleteSchoolComment}
                    onReportPost={(post) =>
                      setReportTarget({
                        boardType: 'school',
                        postId: post.id,
                        postTitle: post.title,
                      })
                    }
                  />
                </View>
              )}
              {mountedBoardSubs.major && (
                <View style={{ flex: 1, display: boardSubTab === 'major' ? 'flex' : 'none' }}>
                  <MajorBoardTab
                    posts={visibleMajorPosts}
                    currentUser={currentUser}
                    currentSchool={currentSchool}
                    onSelectPost={handleSelectPost}
                    onDeletePost={handleDeleteMajorPost}
                    onOpenWriteModal={() => handleOpenWriteModal('major')}
                    onToggleLike={handleToggleLike}
                    onToggleScrap={handleToggleScrap}
                    onStartDirectChat={handleStartDirectChatFromPost}
                  />
                </View>
              )}
            </Animated.View>
          </View>
        )}

        {/* 독립 입시·학습 탭 (내신 계산기 · 고교학점제 선택과목 · 수능 타이머 1탭 즉시 접근) */}
        {mountedTabs.study && (
          <View style={{ flex: 1, display: activeTab === 'study' ? 'flex' : 'none' }}>
            <ScrollView
              style={{ flex: 1, backgroundColor: COLORS.bg }}
              contentContainerStyle={{ padding: 16, paddingBottom: 42 }}
              showsVerticalScrollIndicator={false}
            >
              <StudyToolsPanel
                targetMajor={currentUser.targetMajor}
                currentSchool={currentSchool}
                onNavigateMajorBoard={() => {
                  switchBoardSubTabWithMotion('major');
                  switchTabWithMotion('board');
                }}
              />
            </ScrollView>
          </View>
        )}

        {mountedTabs.chat && (
          <View style={{ flex: 1, display: activeTab === 'chat' ? 'flex' : 'none' }}>
            <DirectChatTab
              chatRooms={chatRooms}
              currentUser={currentUser}
              currentSchool={currentSchool}
              onUpdateChatRoom={handleUpdateChatRoom}
              onMarkRoomRead={handleMarkRoomRead}
              onLeaveChatRoom={handleLeaveChatRoom}
              onStartPeerChat={handleStartPeerChat}
              initialOpenRoomId={activeChatRoomId}
              onRoomOpenChange={(isOpen) => {
                setIsChatRoomFullOpen(isOpen);
                if (!isOpen) setActiveChatRoomId(null);
              }}
              onNavigateBoard={() => switchTabWithMotion('board')}
            />
          </View>
        )}

        {mountedTabs.profile && (
          <View style={{ flex: 1, display: activeTab === 'profile' ? 'flex' : 'none' }}>
            <ProfileTab
              currentUser={currentUser}
              currentSchool={currentSchool}
              myMajorPostCount={myMajorPostsList.length}
              mySchoolPostCount={mySchoolPostsList.length}
              myMajorPosts={myMajorPostsList}
              mySchoolPosts={mySchoolPostsList}
              myDirectQuestions={myDirectQuestionsList}
              scrappedMajorPosts={scrappedMajorPostsList}
              onSelectMajorPost={handleSelectPost}
              onNavigateDirectQuestions={() => {
                switchTabWithMotion('study');
              }}
              myCommentCount={majorPosts.reduce((acc, p) => acc + p.commentCount, 0)}
              chatRoomCount={chatRooms.length}
              onUpdateProfile={handleUpdateProfile}
              onNavigateChat={() => switchTabWithMotion('chat')}
              onLogout={handleLogout}
              isSettingsOpen={isProfileSettingsOpen}
              onCloseSettings={() => setIsProfileSettingsOpen(false)}
            />
          </View>
        )}
      </View>
    );
  };

  // =========================================================
  //  6. 앱 최종 렌더링 (로그인 전에는 전용 4단계 로그인 화면부터 시작)
  // =========================================================
  // 아이폰 홈 화면 추가 시 사파리 주소창 없는 독립 앱(Standalone PWA)처럼 실행되도록 head 메타 태그 주입
  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    const ensureMeta = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.name = name;
        document.head.appendChild(el);
      }
      el.content = content;
    };

    const ensureLink = (rel: string, href: string) => {
      let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
      if (!el) {
        el = document.createElement('link');
        el.rel = rel;
        document.head.appendChild(el);
      }
      el.href = href;
    };

    ensureMeta('apple-mobile-web-app-capable', 'yes');
    ensureMeta('mobile-web-app-capable', 'yes');
    ensureMeta('apple-mobile-web-app-status-bar-style', 'default');
    ensureMeta('apple-mobile-web-app-title', 'HighTime');
    ensureMeta('theme-color', '#fafaf6');
    ensureMeta(
      'viewport',
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
    );
    ensureLink('manifest', '/manifest.json');
    ensureLink('apple-touch-icon', '/apple-touch-icon.png');
    document.title = 'HighTime';
  }, []);

  // PC 웹 브라우저(8081)에서 볼 때도 스마트폰 화면 비율(430px)로 깔끔하게 보이도록 래핑
  // (실제 iOS/Android 앱에서는 전체 화면 그대로 동작)
  const renderWithWebPhoneFrame = (content: React.ReactNode) => {
    if (Platform.OS !== 'web') return <>{content}</>;
    // 실제 모바일 브라우저(<=520px) 및 홈 화면 독립 앱(PWA)에서 노치·홈바 안전 여백 포함 전체 화면 채움
    if (isSmallMobileWeb) {
      return (
        <View
          style={{
            flex: 1,
            width: '100%',
            minHeight: '100dvh' as any,
            backgroundColor: COLORS.bg,
            paddingTop: 'env(safe-area-inset-top)' as any,
            paddingBottom: 'env(safe-area-inset-bottom)' as any,
          }}
        >
          {content}
        </View>
      );
    }
    return (
      <View style={styles.webRoot}>
        <View style={styles.webPhoneFrame}>
          <View style={{ flex: 1, overflow: 'hidden', paddingTop: 22, backgroundColor: COLORS.bg }}>
            {content}
          </View>
          <View style={styles.webNotchWrap} pointerEvents="none">
            <View style={styles.webNotch} />
          </View>
        </View>
      </View>
    );
  };

  if (!isLoggedIn) {
    return renderWithWebPhoneFrame(
      <LoginScreen
        initialUser={currentUser}
        initialSchool={currentSchool}
        googlePendingUser={googlePendingUser}
        googleLoginError={googleLoginError}
        onLoginSuccess={handleCompleteAuth}
      />
    );
  }

  return renderWithWebPhoneFrame(
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      {/* 상단 고정 헤더 (1:1 채팅방 전체화면 진입 시 숨김) */}
      {!(activeTab === 'chat' && isChatRoomFullOpen) && (
        <Header
          activeTab={activeTab}
          currentUser={currentUser}
          currentSchool={currentSchool}
          unreadNotiCount={unreadNotiCount}
          onPressSchoolBadge={handlePressSchoolBadge}
          onPressNotification={() => setIsNotiModalOpen(true)}
          onPressSettings={() => setIsProfileSettingsOpen(true)}
        />
      )}

      {/* 본문: 좌우 스와이프 + 슬라이드 전환 애니메이션 적용 탭 컨텐츠 */}
      <Animated.View
        style={[
          styles.body,
          {
            opacity: tabFadeAnim,
            transform: [{ translateX: tabSlideAnim }],
          },
        ]}
        {...tabSwipeResponder.panHandlers}
      >
        {renderTabContent()}
      </Animated.View>

      {/* 하단 4탭 내비게이션 (1:1 채팅방 전체화면 진입 시 숨김) */}
      {!(activeTab === 'chat' && isChatRoomFullOpen) && (
        <BottomNav
          activeTab={activeTab}
          onChangeTab={switchTabWithMotion}
          unreadChatCount={unreadChatCount}
        />
      )}

      {/* ===== 모달들 ===== */}

      {/* 학생 인증 모달 */}
      <AuthModal
        visible={isAuthModalOpen}
        currentUser={currentUser}
        currentSchool={currentSchool}
        onClose={() => setIsAuthModalOpen(false)}
        onCompleteAuth={handleCompleteAuth}
      />

      {/* 알림 센터 모달 */}
      <NotificationModal
        visible={isNotiModalOpen}
        notifications={notifications}
        onClose={() => setIsNotiModalOpen(false)}
        onMarkAllAsRead={handleMarkAllNotiRead}
        onDeleteNotification={handleDeleteNotification}
        onDeleteAllNotifications={handleDeleteAllNotifications}
        onSelectNotification={(item) => {
          setNotifications((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
          );
          setIsNotiModalOpen(false);
          if (item.type === 'chat' && item.roomId) {
            setActiveChatRoomId(item.roomId);
            setActiveTab('chat');
          } else if (
            (item.type === 'comment' || item.type === 'like' || item.type === 'hot') &&
            item.postId
          ) {
            if (item.boardType === 'school') {
              setBoardSubTab('school');
              setActiveTab('board');
            } else {
              const targetPost = majorPosts.find((p) => p.id === item.postId);
              if (targetPost) {
                setSelectedPost(targetPost);
                setIsPostDetailOpen(true);
              }
            }
          }
        }}
      />

      {/* 글쓰기 모달 */}
      <WritePostModal
        visible={isWriteModalOpen}
        targetBoard={writeTargetBoard}
        initialSchoolCategory={writeInitialSchoolCategory}
        currentUser={currentUser}
        currentSchool={currentSchool}
        onClose={() => setIsWriteModalOpen(false)}
        onSubmitMajorPost={handleSubmitMajorPost}
        onSubmitSchoolPost={handleSubmitSchoolPost}
      />

      {/* 게시글 상세 모달 */}
      <PostDetailModal
        visible={isPostDetailOpen}
        post={selectedPost}
        currentUser={currentUser}
        currentSchool={currentSchool}
        onClose={() => {
          setIsPostDetailOpen(false);
          setSelectedPost(null);
        }}
        onToggleLike={handleToggleLike}
        onToggleScrap={handleToggleScrap}
        onDeletePost={handleDeleteMajorPost}
        onEditPost={handleEditMajorPost}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
        onQuickAsk={handleQuickAsk}
        onReportPost={(post) =>
          setReportTarget({
            boardType: 'major',
            postId: post.id,
            postTitle: post.title,
          })
        }
      />

      {/* 게시글 신고 모달 (전공게시판 · 우리학교 자유게시판 공용) */}
      <ReportPostModal
        visible={Boolean(reportTarget)}
        boardType={reportTarget?.boardType || 'major'}
        postTitle={reportTarget?.postTitle || ''}
        onClose={() => setReportTarget(null)}
        onSubmit={handleSubmitReport}
      />

      {/* 입시 질문 작성 모달 */}
      <AskQuestionModal
        visible={isAskModalOpen}
        defaultTarget={askDefaultTarget}
        defaultTopic={askDefaultTopic}
        currentUser={currentUser}
        onClose={() => setIsAskModalOpen(false)}
        onSubmitQuestion={handleSubmitQuestion}
      />

      {/* 전공게시판 1:1 채팅 신청 메시지 작성 모달 */}
      <ChatRequestModal
        visible={Boolean(chatRequestPost)}
        post={chatRequestPost}
        onClose={() => setChatRequestPost(null)}
        onSendRequest={handleSendDirectChatRequest}
      />

      {/* 공용 삭제 확인 모달 (예 / 아니요) */}
      <PhoneModal
        visible={Boolean(deleteConfirmModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteConfirmModal(null)}
      >
        <View style={styles.confirmOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setDeleteConfirmModal(null)}
          />
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>
              {deleteConfirmModal?.title || '삭제 확인'}
            </Text>
            <Text style={styles.confirmMessage}>
              {deleteConfirmModal?.message || '삭제하시겠습니까?'}
            </Text>
            <View style={styles.confirmBtnRow}>
              <TouchableOpacity
                style={styles.confirmCancelBtn}
                onPress={() => setDeleteConfirmModal(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmCancelText}>아니요</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmYesBtn}
                onPress={() => {
                  const action = deleteConfirmModal?.onConfirm;
                  setDeleteConfirmModal(null);
                  action?.();
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmYesText}>
                  {deleteConfirmModal?.confirmLabel || '삭제'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </PhoneModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  webRoot: {
    flex: 1,
    width: '100%',
    minHeight: '100dvh' as any,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  webTopHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  webDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34d399',
  },
  webTopHintText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  webPhoneFrame: {
    position: 'relative',
    width: '100%',
    maxWidth: 430,
    height: '90dvh' as any,
    maxHeight: 860,
    backgroundColor: COLORS.bg,
    borderRadius: 42,
    borderWidth: 6,
    borderColor: '#1e293b',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.4,
    shadowRadius: 30,
  },
  webNotchWrap: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    zIndex: 999,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  webNotch: {
    width: 90,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#111315',
  },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  body: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  boardHubBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    paddingHorizontal: 22,
    paddingTop: 8,
    gap: 22,
  },
  boardHubBtn: {
    alignItems: 'flex-start',
    paddingBottom: 6,
    gap: 9,
  },
  boardHubText: {
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.muted,
    letterSpacing: -0.3,
  },
  boardHubTextActive: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  boardHubUnderline: {
    height: 2,
    width: '100%',
    backgroundColor: COLORS.ink,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 6,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 8,
  },
  confirmMessage: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 20,
    marginBottom: 18,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
  },
  confirmYesBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#dc2626',
    alignItems: 'center',
  },
  confirmYesText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
});
