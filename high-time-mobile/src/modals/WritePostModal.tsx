// 게시글 작성 모달 (전공게시판 & 우리학교 게시판 공용 — 미니멀 메모장 & 2열 그리드 드롭다운 UI)
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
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

const SCHOOL_CATEGORIES = ['자유게시판', '정보/세특', '동아리', '분실물'];
const TITLE_MAX = 60;
const CONTENT_MAX = 2000;
const MAX_IMAGES = 3;

/** 웹에서 선택한 이미지를 가벼운 JPEG Data URL로 리사이즈/압축 (최대 가로 960px) */
function compressWebImageFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || typeof document === 'undefined') {
        resolve(dataUrl || null);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const maxWidth = 960;
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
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
  const [selectedMajor, setSelectedMajor] = useState(MAJOR_CATEGORIES[1].id);
  const [selectedTag, setSelectedTag] = useState(POST_TAGS[1]);

  // 우리학교 게시판용 카테고리
  const [schoolCategory, setSchoolCategory] = useState(initialSchoolCategory);

  // 현재 열려있는 드롭다운 종류 ('major' | 'tag' | 'school' | null)
  const [openPicker, setOpenPicker] = useState<'major' | 'tag' | 'school' | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'content' | null>(null);

  // 모달이 열릴 때마다 기본값 및 드롭다운 상태 초기화
  useEffect(() => {
    if (visible) {
      setSchoolCategory(initialSchoolCategory || '자유게시판');
      setOpenPicker(null);
      setFormError(null);
      setErrorField(null);
    }
  }, [visible, initialSchoolCategory]);

  // 사진 첨부 핸들러 (웹/모바일 공통, 최대 3장)
  const handlePickImages = async () => {
    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      setFormError(`이미지는 최대 ${MAX_IMAGES}장까지 첨부할 수 있습니다.`);
      return;
    }
    setFormError(null);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.onchange = async () => {
        const fileList = Array.from(input.files || []).slice(0, remaining);
        const compressed: string[] = [];
        for (const f of fileList) {
          const url = await compressWebImageFile(f);
          if (url) compressed.push(url);
        }
        if (compressed.length > 0) {
          setImages((prev) => [...prev, ...compressed].slice(0, MAX_IMAGES));
        }
      };
      input.click();
      return;
    }

    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError('사진 라이브러리 접근 권한이 필요합니다.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.6,
        base64: true,
      });
      if (!res.canceled && res.assets?.length) {
        const picked = res.assets
          .slice(0, remaining)
          .map((asset) =>
            asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri
          )
          .filter(Boolean);
        setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
      }
    } catch {
      setFormError('이미지를 불러오는 중 오류가 발생했습니다.');
    }
  };

  const handleRemoveImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  // 등록 핸들러
  const handleSubmit = () => {
    setFormError(null);
    setErrorField(null);
    setOpenPicker(null);

    if (!title.trim()) {
      setErrorField('title');
      setFormError('제목을 입력해 주세요.');
      return;
    }
    if (!content.trim()) {
      setErrorField('content');
      setFormError('내용을 입력해 주세요.');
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
        images: images.length > 0 ? images : undefined,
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
        images: images.length > 0 ? images : undefined,
        createdAt: '방금 전',
      };
      onSubmitSchoolPost(newPost);
    }

    setTitle('');
    setContent('');
    setImages([]);
    setIsAnonymous(false);
    setOpenPicker(null);
    onClose();
    if (Platform.OS !== 'web') {
      Alert.alert('등록 완료', '게시물이 성공적으로 등록되었습니다.');
    }
  };

  const overlayFade = useRef(new Animated.Value(0)).current;
  const sheetSlideY = useRef(new Animated.Value(400)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 부드럽게 아래로 내려가며 닫히는 공용 애니메이션
  const closeWithSlide = () => {
    Animated.parallel([
      Animated.timing(overlayFade, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(sheetSlideY, {
        toValue: 620,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      onCloseRef.current();
    });
  };

  // 상단 핸들/헤더 영역을 위에서 아래로 쓸어내려 모달 닫기 (PanResponder)
  const dragPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          sheetSlideY.setValue(gesture.dy);
          overlayFade.setValue(Math.max(0.15, 1 - gesture.dy / 420));
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 110 || gesture.vy > 0.7) {
          closeWithSlide();
        } else {
          Animated.parallel([
            Animated.spring(sheetSlideY, {
              toValue: 0,
              bounciness: 5,
              useNativeDriver: Platform.OS !== 'web',
            }),
            Animated.timing(overlayFade, {
              toValue: 1,
              duration: 160,
              useNativeDriver: Platform.OS !== 'web',
            }),
          ]).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetSlideY, {
          toValue: 0,
          bounciness: 5,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
        overlayFade.setValue(1);
      },
    })
  ).current;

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

  const insets = useSafeAreaInsets();
  const topBackdropHeight = Platform.OS === 'web' ? 38 : Math.max(68, insets.top + 18);
  const selectedMajorObj =
    MAJOR_CATEGORIES.find((m) => m.id === selectedMajor) || MAJOR_CATEGORIES[1];

  // 드롭다운에 표시할 항목 목록 구성
  const pickerItems: { key: string; label: string; active: boolean; onSelect: () => void }[] =
    openPicker === 'major'
      ? MAJOR_CATEGORIES.filter((m) => m.id !== 'all').map((m) => ({
          key: m.id,
          label: m.name,
          active: selectedMajor === m.id,
          onSelect: () => {
            setSelectedMajor(m.id);
            setOpenPicker(null);
          },
        }))
      : openPicker === 'tag'
        ? POST_TAGS.filter((t) => t !== '전체').map((t) => ({
            key: t,
            label: t,
            active: selectedTag === t,
            onSelect: () => {
              setSelectedTag(t);
              setOpenPicker(null);
            },
          }))
        : openPicker === 'school'
          ? SCHOOL_CATEGORIES.map((cat) => ({
              key: cat,
              label: cat,
              active: schoolCategory === cat,
              onSelect: () => {
                setSchoolCategory(cat);
                setOpenPicker(null);
              },
            }))
          : [];

  return (
    <PhoneModal visible={visible} animationType="none" transparent onRequestClose={onClose}>
      <Animated.View style={[styles.overlay, { opacity: overlayFade }]}>
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableOpacity
            style={{ height: topBackdropHeight }}
            activeOpacity={1}
            onPress={closeWithSlide}
          />
          <Animated.View
            style={[styles.modalContainer, { transform: [{ translateY: sheetSlideY }] }]}
          >
            {/* 상단 드래그 핸들 + 1줄 헤더 (아래로 쓸어내리면 닫힘) */}
            <View {...dragPanResponder.panHandlers}>
              <View style={styles.dragHandleWrap}>
                <View style={styles.dragHandle} />
              </View>
              <View style={styles.header}>
                <TouchableOpacity
                  onPress={closeWithSlide}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={24} color={COLORS.ink} />
                </TouchableOpacity>

                <Text style={styles.headerTitle}>글쓰기</Text>

                <TouchableOpacity
                  style={styles.headerSubmitBtn}
                  onPress={handleSubmit}
                  activeOpacity={0.82}
                >
                  <Text style={styles.headerSubmitText}>등록</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. 상단 1줄 드롭다운 필 바 (가로 스크롤 제거) */}
            <View style={styles.pickerBar}>
              {targetBoard === 'major' ? (
                <>
                  <TouchableOpacity
                    style={[
                      styles.pickerPill,
                      openPicker === 'major' && styles.pickerPillActive,
                    ]}
                    onPress={() => setOpenPicker(openPicker === 'major' ? null : 'major')}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.pickerPillText,
                        openPicker === 'major' && styles.pickerPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedMajorObj.name}
                    </Text>
                    <Ionicons
                      name={openPicker === 'major' ? 'chevron-up' : 'chevron-down'}
                      size={14}
                      color={openPicker === 'major' ? COLORS.accent : COLORS.ink}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.pickerPill,
                      openPicker === 'tag' && styles.pickerPillActive,
                    ]}
                    onPress={() => setOpenPicker(openPicker === 'tag' ? null : 'tag')}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.pickerPillText,
                        openPicker === 'tag' && styles.pickerPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedTag}
                    </Text>
                    <Ionicons
                      name={openPicker === 'tag' ? 'chevron-up' : 'chevron-down'}
                      size={14}
                      color={openPicker === 'tag' ? COLORS.accent : COLORS.ink}
                    />
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.pickerPill,
                    openPicker === 'school' && styles.pickerPillActive,
                  ]}
                  onPress={() => setOpenPicker(openPicker === 'school' ? null : 'school')}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.pickerPillText,
                      openPicker === 'school' && styles.pickerPillTextActive,
                    ]}
                  >
                    {schoolCategory}
                  </Text>
                  <Ionicons
                    name={openPicker === 'school' ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={openPicker === 'school' ? COLORS.accent : COLORS.ink}
                  />
                </TouchableOpacity>
              )}
            </View>

            {/* 3. 본문 영역 + 펼쳐지는 2열 그리드 오버레이 */}
            <View style={styles.editorArea}>
              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <TextInput
                  style={[styles.titleInput, errorField === 'title' && styles.titleInputError]}
                  value={title}
                  maxLength={TITLE_MAX}
                  onChangeText={(t) => {
                    setTitle(t);
                    if (errorField === 'title') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="제목을 입력하세요"
                  placeholderTextColor="#9ca198"
                />

                <View style={styles.titleDivider} />

                <TextInput
                  style={[styles.contentInput, errorField === 'content' && styles.contentInputError]}
                  value={content}
                  maxLength={CONTENT_MAX}
                  onChangeText={(t) => {
                    setContent(t);
                    if (errorField === 'content') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="내용을 자유롭게 적어주세요."
                  placeholderTextColor="#9ca198"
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

              {/* 드롭다운 열렸을 때 2열 그리드 플로팅 카드 + 반투명 배경 */}
              {openPicker && (
                <View style={styles.dropdownBackdrop}>
                  <TouchableOpacity
                    style={StyleSheet.absoluteFill}
                    activeOpacity={1}
                    onPress={() => setOpenPicker(null)}
                  />
                  <View style={styles.dropdownCard}>
                    <View style={styles.dropdownGrid}>
                      {pickerItems.map((item) => (
                        <TouchableOpacity
                          key={item.key}
                          style={[
                            styles.gridOption,
                            item.active && styles.gridOptionActive,
                          ]}
                          onPress={item.onSelect}
                          activeOpacity={0.78}
                        >
                          <Text
                            style={[
                              styles.gridOptionText,
                              item.active && styles.gridOptionTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {item.label}
                          </Text>
                          {item.active && (
                            <View style={styles.checkBadge}>
                              <Ionicons name="checkmark" size={10} color="#ffffff" />
                            </View>
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* 첨부 이미지 썸네일 미리보기 (최대 3장) */}
            {images.length > 0 && (
              <View style={styles.imageStripWrap}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.imageStripContent}
                >
                  {images.map((uri, idx) => (
                    <View key={`${idx}-${uri.slice(-12)}`} style={styles.imageThumbWrap}>
                      <Image source={{ uri }} style={styles.imageThumb} />
                      <TouchableOpacity
                        style={styles.imageRemoveBtn}
                        onPress={() => handleRemoveImage(idx)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Ionicons name="close" size={12} color="#ffffff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* 4. 하단 얇은 툴바: [☑ 익명]  [📷 사진]  ····  [0 / 2000] */}
            <View style={styles.bottomBar}>
              <View style={styles.bottomLeftGroup}>
                <TouchableOpacity
                  style={styles.anonToggle}
                  onPress={() => setIsAnonymous(!isAnonymous)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={isAnonymous ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={isAnonymous ? COLORS.accent : COLORS.muted}
                  />
                  <Text style={styles.anonText}>익명</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.photoBtn}
                  onPress={handlePickImages}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="image-outline"
                    size={20}
                    color={images.length > 0 ? COLORS.accent : COLORS.muted}
                  />
                  <Text
                    style={[
                      styles.photoBtnText,
                      images.length > 0 && { color: COLORS.accent, fontWeight: '700' },
                    ]}
                  >
                    사진{images.length > 0 ? ` ${images.length}/${MAX_IMAGES}` : ''}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.counterText}>
                {content.length} / {CONTENT_MAX}
              </Text>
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
    flex: 1,
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
    backgroundColor: COLORS.bg,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d2d6cc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 12,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  headerSubmitBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
  },
  headerSubmitText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  pickerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: '#dfe2d8',
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '52%',
  },
  pickerPillActive: {
    backgroundColor: '#f8ebe6',
    borderColor: COLORS.accent,
  },
  pickerPillText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.2,
  },
  pickerPillTextActive: {
    color: COLORS.accent,
  },
  editorArea: {
    flex: 1,
    position: 'relative',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 24,
    flexGrow: 1,
  },
  titleInput: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
    paddingVertical: 6,
    letterSpacing: -0.4,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  titleInputError: {
    color: COLORS.accent,
  },
  titleDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginTop: 10,
    marginBottom: 16,
  },
  contentInput: {
    flex: 1,
    minHeight: 260,
    fontSize: 15,
    lineHeight: 24,
    color: COLORS.ink,
    paddingTop: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  contentInputError: {
    color: COLORS.accent,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8ebe6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
  dropdownBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(34, 39, 34, 0.22)',
    paddingHorizontal: 16,
    paddingTop: 10,
    zIndex: 20,
  },
  dropdownCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 22,
    elevation: 8,
  },
  dropdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridOption: {
    width: '48%',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: '#e2e5dc',
    borderRadius: 99,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  gridOptionActive: {
    backgroundColor: '#f8ebe6',
    borderColor: COLORS.accent,
  },
  gridOptionText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ink,
    letterSpacing: -0.2,
  },
  gridOptionTextActive: {
    color: COLORS.accent,
    fontWeight: '800',
  },
  checkBadge: {
    position: 'absolute',
    top: -5,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageStripWrap: {
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 10,
  },
  imageStripContent: {
    paddingHorizontal: 18,
    gap: 10,
  },
  imageThumbWrap: {
    position: 'relative',
    width: 72,
    height: 72,
  },
  imageThumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  imageRemoveBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(34, 39, 34, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 13,
    backgroundColor: COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  bottomLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  anonToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  anonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  photoBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  counterText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.muted,
  },
});
