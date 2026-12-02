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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { CurrentUser, School, MajorPost, SchoolPost, DirectQuestion } from '../../types';
import { MAJOR_CATEGORIES } from '../../data/mockData';
import { PhoneModal } from '../PhoneModal';
import { COLORS } from '../../theme/colors';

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
  onOpenAdmissionConsult?: () => void;
  onNavigateChat?: () => void;
  onLogout: () => void;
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
  onOpenAdmissionConsult,
  onNavigateChat,
  onLogout,
}) => {
  const [isEditing, setIsEditing] = useState(false);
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
          <TouchableOpacity
            style={styles.consultLinkBtn}
            onPress={onOpenAdmissionConsult}
            activeOpacity={0.75}
          >
            <Text style={styles.consultLinkText}>입시 컨설팅</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.accent} />
          </TouchableOpacity>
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

      {/* 4. 프로필 및 계정 관리 메뉴 (내 활동과 동일한 순백 카드 스타일로 통일) */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>프로필 및 계정</Text>
        <View style={styles.activityListCard}>
          <TouchableOpacity
            style={styles.activityRow}
            onPress={() => setIsEditing((prev) => !prev)}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="pencil-outline" size={18} color={COLORS.ink} />
            </View>
            <Text style={styles.activityRowLabel}>프로필 및 희망 전공 수정</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>

          <View style={styles.activityDivider} />

          <TouchableOpacity
            style={styles.activityRow}
            onPress={onLogout}
            activeOpacity={0.7}
          >
            <View style={styles.activityIconWrap}>
              <Ionicons name="log-out-outline" size={18} color={COLORS.muted} />
            </View>
            <Text style={styles.menuTextMuted}>로그아웃</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 내가 쓴 글 / 저장한 게시글 모아보기 모달 */}
      <PhoneModal visible={isActivityModalOpen} animationType="fade" transparent>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(34, 39, 34, 0.45)',
            justifyContent: 'flex-end',
          }}
        >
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
});
