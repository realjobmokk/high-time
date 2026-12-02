// 게시글 작성 모달 (전공게시판 & 우리학교 게시판 공용)
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PhoneModal } from '../components/PhoneModal';
import { CurrentUser, School, MajorPost, SchoolPost } from '../types';
import { MAJOR_CATEGORIES, POST_TAGS } from '../data/mockData';
import { COLORS } from '../theme/colors';

interface WritePostModalProps {
  visible: boolean;
  targetBoard: 'major' | 'school';
  initialSchoolCategory?: string;
  currentUser: CurrentUser;
  currentSchool: School;
  onClose: () => void;
  onSubmitMajorPost: (post: MajorPost) => void;
  onSubmitSchoolPost: (post: SchoolPost) => void;
}

export const WritePostModal: React.FC<WritePostModalProps> = ({
  visible,
  targetBoard,
  initialSchoolCategory = '자유게시판',
  currentUser,
  currentSchool,
  onClose,
  onSubmitMajorPost,
  onSubmitSchoolPost,
}) => {
  // 전공게시판용 상태
  const [selectedMajor, setSelectedMajor] = useState(MAJOR_CATEGORIES[1].id); // cs_tech
  const [selectedTag, setSelectedTag] = useState(POST_TAGS[1]); // 세특/탐구주제

  // 우리학교 게시판용 카테고리
  const [schoolCategory, setSchoolCategory] = useState(initialSchoolCategory);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'content' | null>(null);

  // 모달이 열릴 때마다 현재 선택된 게시판 카테고리로 기본값 동기화
  useEffect(() => {
    if (visible) {
      setSchoolCategory(initialSchoolCategory || '자유게시판');
      setFormError(null);
      setErrorField(null);
    }
  }, [visible, initialSchoolCategory]);

  // 등록 핸들러
  const handleSubmit = () => {
    setFormError(null);
    setErrorField(null);
    if (!title.trim()) {
      setErrorField('title');
      setFormError('글 제목을 포함해야 합니다.');
      return;
    }
    if (!content.trim()) {
      setErrorField('content');
      setFormError('글 내용을 포함해야 합니다.');
      return;
    }

    const uniqueId = `post-${Date.now()}`;

    if (targetBoard === 'major') {
      const majorObj = MAJOR_CATEGORIES.find((m) => m.id === selectedMajor) || MAJOR_CATEGORIES[1];
      const newPost: MajorPost = {
        id: uniqueId,
        majorId: selectedMajor,
        majorName: majorObj.name,
        tag: selectedTag,
        title: title.trim(),
        content: content.trim(),
        author: {
          nickname: isAnonymous ? '익명' : currentUser.name,
          school: currentSchool.name,
          grade: currentUser.grade,
          isAnonymous,
          avatarColor: isAnonymous ? '#94a3b8' : '#dc2626',
          isMine: true,
        },
        likes: 0,
        commentCount: 0,
        scraps: 0,
        createdAt: '방금 전',
        isMine: true,
        isLikedByUser: false,
        comments: [],
      };
      onSubmitMajorPost(newPost);
    } else {
      const newPost: SchoolPost = {
        id: uniqueId,
        category: schoolCategory,
        title: title.trim(),
        content: content.trim(),
        author: isAnonymous ? '익명' : currentUser.name,
        grade: currentUser.grade,
        isAnonymous,
        isMine: true,
        likes: 0,
        commentCount: 0,
        createdAt: '방금 전',
      };
      onSubmitSchoolPost(newPost);
    }

    // 폼 초기화 및 닫기
    setTitle('');
    setContent('');
    setIsAnonymous(false);
    onClose();
    Alert.alert('성공', '게시물이 성공적으로 등록되었습니다.');
  };

  const TITLE_MAX = 60;
  const CONTENT_MAX = 2000;
  const overlayFade = useRef(new Animated.Value(0)).current;
  const sheetSlideY = useRef(new Animated.Value(400)).current;

  useEffect(() => {
    if (visible) {
      overlayFade.setValue(0);
      sheetSlideY.setValue(400);
      const raf = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(overlayFade, {
            toValue: 1,
            duration: 200,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(sheetSlideY, {
            toValue: 0,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]).start();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [visible]);

  return (
    <PhoneModal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <Animated.View style={[styles.overlay, { opacity: overlayFade }]}>
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
          <Animated.View
            style={[styles.modalContainer, { transform: [{ translateY: sheetSlideY }] }]}
          >
          {/* 헤더 */}
          <View style={styles.header}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Ionicons name="pencil" size={18} color={COLORS.accent} />
                <Text style={styles.headerTitle}>글쓰기</Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                {targetBoard === 'major' ? '전국 전공게시판' : `${currentSchool.name} 게시판`}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={COLORS.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. 분류 선택 */}
            {targetBoard === 'major' ? (
              <View>
                <Text style={styles.sectionLabel}>전공 계열</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  {MAJOR_CATEGORIES.filter((m) => m.id !== 'all').map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.chip, selectedMajor === m.id && styles.chipActive]}
                      onPress={() => setSelectedMajor(m.id)}
                    >
                      <Text style={[styles.chipText, selectedMajor === m.id && styles.chipTextActive]}>
                        {m.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={[styles.sectionLabel, { marginTop: 16 }]}>글 종류</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  {POST_TAGS.filter((t) => t !== '전체').map((t) => (
                    <TouchableOpacity
                      key={t}
                      style={[styles.chip, selectedTag === t && styles.chipActive]}
                      onPress={() => setSelectedTag(t)}
                    >
                      <Text style={[styles.chipText, selectedTag === t && styles.chipTextActive]}>
                        {t}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <View>
                <Text style={styles.sectionLabel}>게시판</Text>
                <View style={styles.categoryRow}>
                  {['자유게시판', '정보/세특', '동아리', '분실물'].map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.catBtn, schoolCategory === cat && styles.catBtnActive]}
                      onPress={() => setSchoolCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.catBtnText,
                          schoolCategory === cat && styles.catBtnTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* 2. 제목 입력 */}
            <View style={styles.labelRow}>
              <Text style={styles.sectionLabel}>제목</Text>
              <Text style={styles.counterText}>
                {title.length}/{TITLE_MAX}
              </Text>
            </View>
            <TextInput
              style={[styles.titleInput, errorField === 'title' && styles.inputError]}
              value={title}
              maxLength={TITLE_MAX}
              onChangeText={(t) => {
                setTitle(t);
                if (errorField === 'title') setErrorField(null);
                setFormError(null);
              }}
              placeholder="제목을 입력하세요"
              placeholderTextColor={COLORS.muted}
            />

            {/* 3. 본문 입력 */}
            <View style={styles.labelRow}>
              <Text style={styles.sectionLabel}>내용</Text>
              <Text style={styles.counterText}>
                {content.length}/{CONTENT_MAX}
              </Text>
            </View>
            <TextInput
              style={[styles.contentInput, errorField === 'content' && styles.inputError]}
              value={content}
              maxLength={CONTENT_MAX}
              onChangeText={(t) => {
                setContent(t);
                if (errorField === 'content') setErrorField(null);
                setFormError(null);
              }}
              placeholder="탐구 내용, 궁금한 점, 참고 자료 등을 자유롭게 적어주세요."
              placeholderTextColor={COLORS.muted}
              multiline
              textAlignVertical="top"
            />

            {formError && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={COLORS.accent} />
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            )}
          </ScrollView>

          {/* 하단 고정 영역: 익명 옵션 + 등록 버튼 */}
          <View style={styles.footer}>
            <View style={styles.optionRow}>
              <TouchableOpacity
                style={styles.anonToggle}
                onPress={() => setIsAnonymous(!isAnonymous)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isAnonymous ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={isAnonymous ? COLORS.accent : COLORS.muted}
                />
                <Text style={styles.anonText}>익명으로 작성</Text>
              </TouchableOpacity>

              <Text style={styles.authorBadge} numberOfLines={1}>
                {isAnonymous ? '익명' : `${currentSchool.name} · ${currentUser.grade}`}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmit}
              activeOpacity={0.8}
            >
              <Text style={styles.submitBtnText}>등록하기</Text>
            </TouchableOpacity>
          </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </PhoneModal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 28, 30, 0.45)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '94%',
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
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.4,
  },
  headerSub: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.muted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  counterText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.muted,
    marginBottom: 8,
  },
  chipScroll: {
    flexDirection: 'row',
    flexGrow: 0,
  },
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: COLORS.sageCard,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: COLORS.ink,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.muted,
  },
  chipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  catBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 999,
    backgroundColor: COLORS.sageCard,
  },
  catBtnActive: {
    backgroundColor: COLORS.ink,
  },
  catBtnText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.muted,
  },
  catBtnTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  titleInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
    backgroundColor: COLORS.bg,
  },
  contentInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.ink,
    backgroundColor: COLORS.bg,
    minHeight: 200,
  },
  inputError: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.surface,
  },
  errorBox: {
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 12,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  anonToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  anonText: {
    fontSize: 15,
    color: COLORS.ink,
    fontWeight: '600',
  },
  authorBadge: {
    flexShrink: 1,
    fontSize: 13,
    color: COLORS.muted,
    fontWeight: '500',
  },
  submitBtn: {
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});
