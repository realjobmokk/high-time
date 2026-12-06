// 4번 탭: 내 정보(Profile) 조회 및 수정 탭 컴포넌트 (Figma v2.0 에디토리얼 디자인 적용)
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Image,
  Switch,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { CurrentUser, School, MajorPost, SchoolPost, DirectQuestion } from '../../types';
import { MAJOR_CATEGORIES } from '../../data/mockData';
import { PhoneModal } from '../PhoneModal';
import { COLORS } from '../../theme/colors';
import { buildUserChatKey } from '../../services/supabaseService';
import {
  NotificationSettings,
  loadNotificationSettings,
  saveNotificationSettings,
} from '../../services/pushNotificationService';
import { useSwipeDownDismiss } from '../../hooks/useSwipeDismiss';

interface ProfileTabProps {
  currentUser: CurrentUser;
  currentSchool: School;
  myMajorPostCount: number;
  mySchoolPostCount: number;
  myMajorPosts?: MajorPost[];
  mySchoolPosts?: SchoolPost[];
  myDirectQuestions?: DirectQuestion[];
  scrappedMajorPosts?: MajorPost[];
  onSelectMajorPost?: (post: MajorPost) => void;
  onNavigateDirectQuestions?: () => void;
  myCommentCount?: number;
  chatRoomCount?: number;
  onUpdateProfile: (updated: {
    name: string;
    nickname: string;
    grade: string;
    targetMajor: string;
    bio: string;
    phone: string;
    profileImage?: string;
  }) => void;
  onNavigateChat?: () => void;
  onLogout: () => void;
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  onCloseSettings?: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  currentUser,
  currentSchool,
  myMajorPostCount,
  mySchoolPostCount,
  myMajorPosts = [],
  mySchoolPosts = [],
  myDirectQuestions = [],
  scrappedMajorPosts = [],
  onSelectMajorPost,
  onNavigateDirectQuestions,
  myCommentCount = 0,
  chatRoomCount = 0,
  onUpdateProfile,
  onNavigateChat,
  onLogout,
  isSettingsOpen = false,
  onOpenSettings,
  onCloseSettings,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isInquiryOpen, setIsInquiryOpen] = useState(false);
  const [inquiryType, setInquiryType] = useState<'버그 신고' | '기능 제안' | '계정·학교' | '기타'>('기능 제안');
  const [inquiryContent, setInquiryContent] = useState('');
  const [inquirySent, setInquirySent] = useState(false);
  const userSettingsKey = buildUserChatKey(
    currentUser.username,
    currentUser.name,
    currentSchool.name
  );
  const [notiSettings, setNotiSettings] = useState<NotificationSettings>(() =>
    loadNotificationSettings(userSettingsKey)
  );

  useEffect(() => {
    setNotiSettings(loadNotificationSettings(userSettingsKey));
  }, [userSettingsKey]);

  const handleToggleNotiSetting = (key: keyof NotificationSettings) => {
    setNotiSettings((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveNotificationSettings(next, userSettingsKey);
      return next;
    });
  };

  const {
    overlayFade: settingsOverlayFade,
    sheetSlideY: settingsSlideY,
    closeWithSlide: closeSettingsWithSlide,
    dragHandlers: settingsDragHandlers,
  } = useSwipeDownDismiss(isSettingsOpen, () => onCloseSettings?.());
  const [name, setName] = useState(currentUser.name);
  const [nickname, setNickname] = useState(
    currentUser.nickname || `${currentUser.name}학생`
  );
  const [grade, setGrade] = useState(currentUser.grade || '고2');
  const [targetMajor, setTargetMajor] = useState(
    currentUser.targetMajor || '컴퓨터·IT·인공지능'
  );
  const [bio, setBio] = useState(
    currentUser.bio || `${currentSchool.name} 재학 중인 ${currentUser.grade} 학생입니다.`
  );
  const [phone, setPhone] = useState(currentUser.phone || '010-3849-2910');
  const [savedNotice, setSavedNotice] = useState(false);
  const [activityModalType, setActivityModalType] = useState<'my' | 'scrap'>('my');
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);

  const openActivityModal = (type: 'my' | 'scrap') => {
    setActivityModalType(type);
    setIsActivityModalOpen(true);
  };
  const [galleryPermissionError, setGalleryPermissionError] = useState<string | null>(null);

  useEffect(() => {
    setName(currentUser.name);
    setNickname(currentUser.nickname || `${currentUser.name}학생`);
    setGrade(currentUser.grade || '고2');
    setTargetMajor(currentUser.targetMajor || '컴퓨터·IT·인공지능');
    setBio(currentUser.bio || `${currentSchool.name} 재학 중인 ${currentUser.grade} 학생입니다.`);
    setPhone(currentUser.phone || '010-3849-2910');
  }, [currentUser, currentSchool.name]);

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const handleSaveProfile = () => {
    if (!name.trim() || !nickname.trim()) {
      Alert.alert('프로필 수정', '이름과 닉네임을 입력해주세요.');
      return;
    }

    onUpdateProfile({
      name: name.trim(),
      nickname: nickname.trim(),
      grade,
      targetMajor,
      bio: bio.trim(),
      phone: phone.trim(),
    });

    setIsEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleRequestGalleryAccess = async () => {
    setGalleryPermissionError(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setGalleryPermissionError(
          '갤러리 접근 권한이 거부되었습니다. 기기 설정에서 사진 접근 권한을 허용해 주세요.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const imageUri = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;

        onUpdateProfile({
          name: name.trim() || currentUser.name,
          nickname: nickname.trim() || currentUser.nickname || `${currentUser.name}학생`,
          grade,
          targetMajor,
          bio: bio.trim(),
          phone: phone.trim(),
          profileImage: imageUri,
        });
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } catch {
      setGalleryPermissionError('갤러리를 여는 중 오류가 발생했습니다. 다시 시도해 주세요.');
    }
  };

  const totalMyPosts = myMajorPostCount + mySchoolPostCount + myDirectQuestions.length;

  return (
    <ScrollView
      ref={scrollViewRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. 학생 프로필 통합 카드 (순백 카드 위에 정보 계층 정리) */}
      <View style={styles.profileCard}>
        <View style={styles.profileTopRow}>
          <TouchableOpacity
            style={styles.avatarWrap}
            onPress={handleRequestGalleryAccess}
            activeOpacity={0.8}
          >
            {currentUser.profileImage ? (
              <Image
                source={{ uri: currentUser.profileImage }}
                style={styles.avatarImage}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitial}>
                  {(currentUser.name || currentUser.nickname || '학').slice(0, 1)}
                </Text>
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={11} color="#ffffff" />
            </View>
          </TouchableOpacity>

          <View style={styles.profileInfoCol}>
            <View style={styles.profileNameLine}>
              <Text style={styles.userName} numberOfLines={1}>
                {currentUser.name || currentUser.nickname || '학생'}
              </Text>
              <View style={styles.gradeBadge}>
                <Text style={styles.gradeBadgeText}>{currentUser.grade || '고2'}</Text>
              </View>
            </View>
            <Text style={styles.schoolText} numberOfLines={1}>
              {currentSchool.name}
            </Text>
            <View style={styles.authRow}>
              <Ionicons name="shield-checkmark" size={14} color={COLORS.success} />
              <Text style={styles.authText}>
                {currentUser.passVerified || currentUser.certVerified
                  ? 'PASS · 재학증명서 인증 완료'
                  : '학교 학생 인증 대기 중'}
              </Text>
            </View>
          </View>
        </View>

        {!!currentUser.bio?.trim() && (
          <Text style={styles.bioText}>{currentUser.bio.trim()}</Text>
        )}

        <View style={styles.profileInnerDivider} />

        {/* 관심 있는 진로 영역 */}
        <View style={styles.majorRow}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.majorCardLabel}>관심 있는 진로</Text>
            <Text style={styles.majorCardTitle} numberOfLines={1}>
              {currentUser.targetMajor || '컴퓨터·IT·인공지능'}
            </Text>
          </View>
        </View>
      </View>

      {savedNotice && (
        <View style={styles.savedBanner}>
          <Ionicons name="checkmark-circle" size={16} color={COLORS.success} />
          <Text style={styles.savedBannerText}>프로필 정보가 저장되었습니다.</Text>
        </View>
      )}

      {galleryPermissionError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{galleryPermissionError}</Text>
        </View>
      )}

      {/* 2. 내 활동 요약 (아이콘 + 텍스트 가로형 직관 리스트) */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>내 활동</Text>
        <View style={styles.activityListCard}>
          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => openActivityModal('my')}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.ink} />
            </View>
            <Text style={styles.activityRowLabel}>작성한 글</Text>
            <Text style={styles.activityRowCount}>{totalMyPosts}</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>

          <View style={styles.activityDivider} />

          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => openActivityModal('scrap')}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="bookmark-outline" size={18} color={COLORS.accent} />
            </View>
            <Text style={styles.activityRowLabel}>저장한 글</Text>
            <Text style={styles.activityRowCount}>{scrappedMajorPosts.length}</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>

          <View style={styles.activityDivider} />

          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => onNavigateChat?.()}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.ink} />
            </View>
            <Text style={styles.activityRowLabel}>1:1 채팅</Text>
            <Text style={styles.activityRowCount}>{chatRoomCount}</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2-2. 설정 & 문의하기 메뉴 카드 */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>기타</Text>
        <View style={styles.activityListCard}>
          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => onOpenSettings?.()}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="settings-outline" size={18} color={COLORS.ink} />
            </View>
            <Text style={styles.activityRowLabel}>설정</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>

          <View style={styles.activityDivider} />

          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => {
              setInquirySent(false);
              setInquiryContent('');
              setIsInquiryOpen(true);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="help-circle-outline" size={19} color={COLORS.accent} />
            </View>
            <Text style={styles.activityRowLabel}>문의하기</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 문의하기 바텀시트 모달 */}
      <PhoneModal
        visible={isInquiryOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsInquiryOpen(false)}
      >
        <View style={styles.inquiryOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsInquiryOpen(false)}
          />
          <View style={styles.inquirySheet}>
            <View style={styles.inquiryHandle} />
            <View style={styles.inquiryHeader}>
              <Text style={styles.inquiryTitle}>문의하기</Text>
              <TouchableOpacity onPress={() => setIsInquiryOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            {inquirySent ? (
              <View style={styles.inquiryDoneBox}>
                <Ionicons name="checkmark-circle" size={44} color={COLORS.accent} />
                <Text style={styles.inquiryDoneTitle}>문의가 접수되었어요</Text>
                <Text style={styles.inquiryDoneSub}>
                  확인 후 빠르게 반영하겠습니다.
                </Text>
                <TouchableOpacity
                  style={styles.inquirySubmitBtn}
                  onPress={() => setIsInquiryOpen(false)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.inquirySubmitText}>확인</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 14 }}>
                <View style={styles.inquiryChipRow}>
                  {(['버그 신고', '기능 제안', '계정·학교', '기타'] as const).map((type) => {
                    const active = inquiryType === type;
                    return (
                      <TouchableOpacity
                        key={type}
                        style={[styles.inquiryChip, active && styles.inquiryChipActive]}
                        onPress={() => setInquiryType(type)}
                        activeOpacity={0.78}
                      >
                        <Text
                          style={[
                            styles.inquiryChipText,
                            active && styles.inquiryChipTextActive,
                          ]}
                        >
                          {type}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TextInput
                  style={styles.inquiryInput}
                  value={inquiryContent}
                  onChangeText={setInquiryContent}
                  placeholder="불편한 점이나 개선 아이디어를 편하게 남겨주세요"
                  placeholderTextColor={COLORS.muted}
                  multiline
                  textAlignVertical="top"
                />

                <TouchableOpacity
                  style={[
                    styles.inquirySubmitBtn,
                    !inquiryContent.trim() && { opacity: 0.45 },
                  ]}
                  disabled={!inquiryContent.trim()}
                  onPress={() => setInquirySent(true)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.inquirySubmitText}>문의 보내기</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </PhoneModal>

      {/* 3. 프로필 수정 인라인 폼 (수정 클릭 시 펼침) */}
      {isEditing && (
        <View style={styles.editCard}>
          <Text style={styles.editTitle}>프로필 및 희망 전공 수정</Text>

          <Text style={styles.inputLabel}>이름</Text>
          <TextInput
            style={styles.textInput}
            value={name}
            onChangeText={setName}
            placeholder="이름"
            placeholderTextColor={COLORS.muted}
          />

          <Text style={styles.inputLabel}>활동 닉네임</Text>
          <TextInput
            style={styles.textInput}
            value={nickname}
            onChangeText={setNickname}
            placeholder="닉네임"
            placeholderTextColor={COLORS.muted}
          />

          <Text style={styles.inputLabel}>학년</Text>
          <View style={styles.gradeRow}>
            {(['고1', '고2', '고3'] as const).map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.gradeOption, grade === g && styles.gradeOptionActive]}
                onPress={() => setGrade(g)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.gradeOptionText,
                    grade === g && styles.gradeOptionTextActive,
                  ]}
                >
                  {g}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>희망 진로 / 전공</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.majorChipRow}
          >
            {MAJOR_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
              const selected = targetMajor === cat.name;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.majorOption, selected && styles.majorOptionActive]}
                  onPress={() => setTargetMajor(cat.name)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.majorOptionText,
                      selected && styles.majorOptionTextActive,
                    ]}
                  >
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={styles.inputLabel}>한줄 소개</Text>
          <TextInput
            style={styles.textInput}
            value={bio}
            onChangeText={setBio}
            placeholder="나를 한 줄로 소개해보세요"
            placeholderTextColor={COLORS.muted}
          />

          <View style={styles.editBtnRow}>
            <TouchableOpacity
              style={styles.cancelEditBtn}
              onPress={() => setIsEditing(false)}
              activeOpacity={0.75}
            >
              <Text style={styles.cancelEditBtnText}>취소</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveEditBtn}
              onPress={handleSaveProfile}
              activeOpacity={0.85}
            >
              <Text style={styles.saveEditBtnText}>저장하기</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 상단 톱니바퀴(⚙️) 버튼으로 열리는 설정 바텀시트 모달 (푸시 알림 + 프로필 + 로그아웃) */}
      <PhoneModal
        visible={isSettingsOpen}
        animationType="none"
        transparent
        onRequestClose={closeSettingsWithSlide}
      >
        <Animated.View
          style={{
            flex: 1,
            backgroundColor: 'rgba(34, 39, 34, 0.45)',
            justifyContent: 'flex-end',
            opacity: settingsOverlayFade,
          }}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={closeSettingsWithSlide}
          />
          <Animated.View
            style={{
              backgroundColor: COLORS.bg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              maxHeight: '85%',
              paddingBottom: 28,
              transform: [{ translateY: settingsSlideY }],
            }}
          >
            <View {...settingsDragHandlers}>
              <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
                <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#d2d6cc' }} />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 20,
                  paddingVertical: 14,
                  borderBottomWidth: 1,
                  borderBottomColor: COLORS.border,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="settings-outline" size={19} color={COLORS.ink} />
                  <Text style={{ fontSize: 17, fontWeight: '800', color: COLORS.ink }}>설정</Text>
                </View>
                <TouchableOpacity onPress={closeSettingsWithSlide}>
                  <Ionicons name="close" size={22} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 18 }}
            >
              {/* 1) 푸시 알림 설정 */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.muted, paddingLeft: 4 }}>
                  푸시 알림 설정
                </Text>
                {(
                  [
                    {
                      key: 'comment' as const,
                      title: '댓글 알림',
                      sub: '내 게시글·입시 질문에 새 댓글이 달릴 때',
                      icon: 'chatbox-ellipses-outline' as const,
                    },
                    {
                      key: 'like' as const,
                      title: '좋아요 알림',
                      sub: '내 게시글에 새로운 공감이 눌릴 때',
                      icon: 'heart-outline' as const,
                    },
                    {
                      key: 'hot' as const,
                      title: '인기 게시글 알림',
                      sub: '내가 올린 글이 인기 게시글에 올랐을 때',
                      icon: 'flame-outline' as const,
                    },
                    {
                      key: 'chat' as const,
                      title: '1:1 채팅 알림',
                      sub: '새로운 1:1 채팅 메시지가 도착했을 때',
                      icon: 'chatbubble-ellipses-outline' as const,
                    },
                    {
                      key: 'schedule' as const,
                      title: '일정 다가옴 알림',
                      sub: '내 캘린더 일정 D-1 · D-Day · 30분 전',
                      icon: 'calendar-outline' as const,
                    },
                  ]
                ).map((item) => (
                  <View
                    key={item.key}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: COLORS.surface,
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          backgroundColor: COLORS.sageCard,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name={item.icon} size={17} color={COLORS.ink} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.ink }}>
                          {item.title}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                          {item.sub}
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={notiSettings[item.key]}
                      onValueChange={() => handleToggleNotiSetting(item.key)}
                      trackColor={{ false: '#d4d8d0', true: COLORS.accent }}
                      thumbColor="#ffffff"
                    />
                  </View>
                ))}
              </View>

              {/* 2) 프로필 및 계정 설정 */}
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: COLORS.muted, paddingLeft: 4 }}>
                  프로필 및 계정
                </Text>
                <View style={styles.activityListCard}>
                  <TouchableOpacity
                    style={styles.activityRow}
                    onPress={() => {
                      // iOS에서 모달 2개가 동시에 열리며 화면이 멈추는 현상 방지: 설정 모달 완전 닫힘 후 열기
                      onCloseSettings?.();
                      setTimeout(() => {
                        setIsEditing(true);
                      }, Platform.OS === 'web' ? 0 : 320);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.activityIconWrap}>
                      <Ionicons name="person-outline" size={18} color={COLORS.ink} />
                    </View>
                    <Text style={styles.activityRowLabel}>프로필 및 희망 전공 수정</Text>
                    <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
                  </TouchableOpacity>

                  <View style={styles.activityDivider} />

                  <View style={styles.activityRow}>
                    <View style={styles.activityIconWrap}>
                      <Ionicons name="information-circle-outline" size={18} color={COLORS.muted} />
                    </View>
                    <Text style={styles.activityRowLabel}>앱 버전</Text>
                    <Text style={{ fontSize: 12.5, fontWeight: '600', color: COLORS.muted }}>
                      v1.0.0
                    </Text>
                  </View>

                  <View style={styles.activityDivider} />

                  <TouchableOpacity
                    style={styles.activityRow}
                    onPress={() => {
                      // iOS 네이티브 모달 중첩 데드락 방지: 설정 모달을 먼저 완전히 닫고 로그아웃 확인창 표시
                      onCloseSettings?.();
                      setTimeout(() => {
                        onLogout();
                      }, Platform.OS === 'web' ? 0 : 320);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.activityIconWrap}>
                      <Ionicons name="log-out-outline" size={18} color={COLORS.accent} />
                    </View>
                    <Text style={[styles.activityRowLabel, { color: COLORS.accent }]}>로그아웃</Text>
                    <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </PhoneModal>

      {/* 내가 쓴 글 / 저장한 게시글 모아보기 모달 */}
      <PhoneModal
        visible={isActivityModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsActivityModalOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(34, 39, 34, 0.45)',
            justifyContent: 'flex-end',
          }}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsActivityModalOpen(false)}
          />
          <View
            style={{
              backgroundColor: COLORS.bg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: 28,
              maxHeight: '76%',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <Text style={{ fontSize: 17, fontWeight: '800', color: COLORS.ink }}>
                {activityModalType === 'scrap' ? '저장한 게시글' : '내가 작성한 글'}
              </Text>
              <TouchableOpacity onPress={() => setIsActivityModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {activityModalType === 'scrap' ? (
                scrappedMajorPosts.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 40, gap: 8 }}>
                    <Ionicons name="bookmark-outline" size={32} color={COLORS.muted} />
                    <Text style={{ fontSize: 13, color: COLORS.muted }}>
                      아직 스크랩한 글이 없습니다.
                    </Text>
                  </View>
                ) : (
                  scrappedMajorPosts.map((post) => (
                    <TouchableOpacity
                      key={post.id}
                      style={{
                        backgroundColor: COLORS.surface,
                        borderRadius: 12,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        marginBottom: 10,
                      }}
                      onPress={() => {
                        setIsActivityModalOpen(false);
                        onSelectMajorPost?.(post);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.accent }}>
                        {post.majorName} · {post.tag}
                      </Text>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: COLORS.ink,
                          marginTop: 4,
                        }}
                        numberOfLines={1}
                      >
                        {post.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 4 }}>
                        {post.createdAt}
                      </Text>
                    </TouchableOpacity>
                  ))
                )
              ) : myMajorPosts.length === 0 &&
                mySchoolPosts.length === 0 &&
                myDirectQuestions.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 40, gap: 8 }}>
                  <Ionicons name="document-text-outline" size={32} color={COLORS.muted} />
                  <Text style={{ fontSize: 13, color: COLORS.muted }}>
                    아직 작성한 글이 없습니다.
                  </Text>
                </View>
              ) : (
                <>
                  {myMajorPosts.map((post) => (
                    <TouchableOpacity
                      key={post.id}
                      style={{
                        backgroundColor: COLORS.surface,
                        borderRadius: 12,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        marginBottom: 10,
                      }}
                      onPress={() => {
                        setIsActivityModalOpen(false);
                        onSelectMajorPost?.(post);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.accent }}>
                        전공게시판 · {post.majorName}
                      </Text>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: COLORS.ink,
                          marginTop: 4,
                        }}
                        numberOfLines={1}
                      >
                        {post.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 4 }}>
                        {post.createdAt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {mySchoolPosts.map((post) => (
                    <View
                      key={post.id}
                      style={{
                        backgroundColor: COLORS.surface,
                        borderRadius: 12,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        marginBottom: 10,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.success }}>
                        우리학교 · {post.category}
                      </Text>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: COLORS.ink,
                          marginTop: 4,
                        }}
                        numberOfLines={1}
                      >
                        {post.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 4 }}>
                        {post.createdAt}
                      </Text>
                    </View>
                  ))}
                  {myDirectQuestions.map((q) => (
                    <TouchableOpacity
                      key={q.id}
                      style={{
                        backgroundColor: COLORS.surface,
                        borderRadius: 12,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        marginBottom: 10,
                      }}
                      onPress={() => {
                        setIsActivityModalOpen(false);
                        onNavigateDirectQuestions?.();
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.accent }}>
                        입시질문 · {q.targetAuthor}
                      </Text>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '800',
                          color: COLORS.ink,
                          marginTop: 4,
                        }}
                        numberOfLines={1}
                      >
                        {q.topic}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 4 }}>
                        {q.createdAt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </PhoneModal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 26,
  },

  // 1. 학생 프로필 통합 카드
  profileCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  profileInfoCol: {
    flex: 1,
    gap: 4,
  },
  profileNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarWrap: {
    position: 'relative',
    width: 58,
    height: 58,
  },
  avatarImage: {
    width: 58,
    height: 58,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: COLORS.avatarGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.accent,
  },
  cameraBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.ink,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.45,
    flexShrink: 1,
  },
  gradeBadge: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  gradeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink,
  },
  schoolText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
    letterSpacing: -0.2,
  },
  bioText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.ink,
    lineHeight: 19,
  },
  profileInnerDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  majorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  majorCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    letterSpacing: -0.2,
  },
  majorCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  consultLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  consultLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: -0.2,
  },
  authRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  authText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.success,
    letterSpacing: -0.2,
  },

  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.sageSurface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  savedBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.success,
  },
  errorBanner: {
    backgroundColor: COLORS.accentSoft,
    borderRadius: 10,
    padding: 12,
  },
  errorBannerText: {
    fontSize: 12,
    color: COLORS.accent,
  },

  // 2. 내 활동
  sectionBlock: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.34,
  },
  activityListCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  activityIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityRowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
    letterSpacing: -0.25,
  },
  activityRowCount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.accent,
  },
  activityDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginHorizontal: 15,
  },

  // 수정 폼
  editCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  editTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  textInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
  },
  gradeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gradeOption: {
    flex: 1,
    backgroundColor: COLORS.sageCard,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  gradeOptionActive: {
    backgroundColor: COLORS.ink,
  },
  gradeOptionText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  gradeOptionTextActive: {
    color: '#ffffff',
  },
  majorChipRow: {
    gap: 6,
  },
  majorOption: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  majorOptionActive: {
    backgroundColor: COLORS.ink,
  },
  majorOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  majorOptionTextActive: {
    color: '#ffffff',
  },
  editBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  cancelEditBtn: {
    flex: 1,
    backgroundColor: COLORS.sageCard,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelEditBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  saveEditBtn: {
    flex: 1,
    backgroundColor: COLORS.ink,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveEditBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },

  // 4. 메뉴
  menuSection: {
    width: '100%',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.ink,
    letterSpacing: -0.28,
  },
  menuTextMuted: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.muted,
    letterSpacing: -0.28,
  },
  inquiryOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 18, 0.36)',
    justifyContent: 'flex-end',
  },
  inquirySheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 16,
  },
  inquiryHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
  },
  inquiryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inquiryTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  inquiryChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  inquiryChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
  },
  inquiryChipActive: {
    backgroundColor: COLORS.accent,
  },
  inquiryChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  inquiryChipTextActive: {
    color: '#ffffff',
  },
  inquiryInput: {
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    padding: 14,
    minHeight: 110,
    fontSize: 14,
    color: COLORS.ink,
  },
  inquirySubmitBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  inquirySubmitText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  inquiryDoneBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  inquiryDoneTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
  },
  inquiryDoneSub: {
    fontSize: 13.5,
    color: COLORS.muted,
    marginBottom: 8,
  },
});
