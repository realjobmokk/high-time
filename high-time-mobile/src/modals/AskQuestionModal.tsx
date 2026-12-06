// 입시 질문 게시판 글쓰기 모달 (미니멀 메모장 & 2열 그리드 드롭다운 UI)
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
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhoneModal } from '../components/PhoneModal';
import { CurrentUser, DirectQuestion } from '../types';
import { COLORS } from '../theme/colors';

interface AskQuestionModalProps {
  visible: boolean;
  defaultTarget?: string;
  defaultTopic?: string;
  currentUser: CurrentUser;
  onClose: () => void;
  onSubmitQuestion: (question: DirectQuestion) => void;
}

const QUESTION_CATEGORIES = ['수시/학종', '정시/수능', '생기부/세특', '내신/공부법', '대학/학과선택'];
const TITLE_MAX = 60;
const CONTENT_MAX = 1500;

export const AskQuestionModal: React.FC<AskQuestionModalProps> = ({
  visible,
  defaultTarget = '',
  defaultTopic = '',
  onClose,
  onSubmitQuestion,
}) => {
  // 입시 질문 게시판 폼 상태 (targetAuthor 필드에 질문 분류 저장)
  const [target, setTarget] = useState(defaultTarget || '수시/학종');
  const [topic, setTopic] = useState(defaultTopic);
  const [questionText, setQuestionText] = useState('');
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  // 인라인 입력 오류 상태 (웹/모바일 공통 표시)
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'content' | null>(null);

  useEffect(() => {
    if (visible) {
      setIsPickerOpen(false);
      setFormError(null);
      setErrorField(null);
      if (defaultTarget) setTarget(defaultTarget);
      if (defaultTopic) setTopic(defaultTopic);
    }
  }, [visible, defaultTarget, defaultTopic]);

  // 입시 질문 등록
  const handleSubmitDirect = () => {
    setFormError(null);
    setErrorField(null);
    setIsPickerOpen(false);

    if (!topic.trim()) {
      setErrorField('title');
      setFormError('질문 제목을 입력해 주세요.');
      return;
    }
    if (!questionText.trim()) {
      setErrorField('content');
      setFormError('질문 내용을 입력해 주세요.');
      return;
    }

    const newQuestion: DirectQuestion = {
      id: `dq-${Date.now()}`,
      targetAuthor: target.trim(),
      topic: topic.trim(),
      question: questionText.trim(),
      answer: null,
      status: '답변대기중',
      createdAt: '방금 전',
      answeredAt: null,
      isPublic: true,
    };

    onSubmitQuestion(newQuestion);
    setTopic('');
    setQuestionText('');
    setIsPickerOpen(false);
    onClose();
    if (Platform.OS !== 'web') {
      Alert.alert('등록 완료', '입시 질문 게시판에 질문이 등록되었습니다.');
    }
  };

  const insets = useSafeAreaInsets();
  const topBackdropHeight = Platform.OS === 'web' ? 38 : Math.max(68, insets.top + 18);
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

                <Text style={styles.headerTitle}>입시 질문</Text>

                <TouchableOpacity
                  style={styles.headerSubmitBtn}
                  onPress={handleSubmitDirect}
                  activeOpacity={0.82}
                >
                  <Text style={styles.headerSubmitText}>등록</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. 상단 1줄 분야 드롭다운 필 (가로 스크롤 제거) */}
            <View style={styles.pickerBar}>
              <TouchableOpacity
                style={[styles.pickerPill, isPickerOpen && styles.pickerPillActive]}
                onPress={() => setIsPickerOpen((prev) => !prev)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.pickerPillText,
                    isPickerOpen && styles.pickerPillTextActive,
                  ]}
                >
                  {target}
                </Text>
                <Ionicons
                  name={isPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={isPickerOpen ? COLORS.accent : COLORS.ink}
                />
              </TouchableOpacity>
            </View>

            {/* 3. 메모장 스타일 작성 영역 + 2열 그리드 드롭다운 */}
            <View style={styles.editorArea}>
              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <TextInput
                  style={[styles.titleInput, errorField === 'title' && styles.titleInputError]}
                  value={topic}
                  maxLength={TITLE_MAX}
                  onChangeText={(t) => {
                    setTopic(t);
                    if (errorField === 'title') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="질문 제목을 입력하세요"
                  placeholderTextColor="#9ca198"
                />

                <View style={styles.titleDivider} />

                <TextInput
                  style={[styles.contentInput, errorField === 'content' && styles.contentInputError]}
                  value={questionText}
                  maxLength={CONTENT_MAX}
                  onChangeText={(t) => {
                    setQuestionText(t);
                    if (errorField === 'content') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="수시·정시 고민, 생기부 세특 방향 등 궁금한 점을 자유롭게 적어주세요."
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

              {isPickerOpen && (
                <View style={styles.dropdownBackdrop}>
                  <TouchableOpacity
                    style={StyleSheet.absoluteFill}
                    activeOpacity={1}
                    onPress={() => setIsPickerOpen(false)}
                  />
                  <View style={styles.dropdownCard}>
                    <View style={styles.dropdownGrid}>
                      {QUESTION_CATEGORIES.map((cat) => {
                        const active = target === cat;
                        return (
                          <TouchableOpacity
                            key={cat}
                            style={[styles.gridOption, active && styles.gridOptionActive]}
                            onPress={() => {
                              setTarget(cat);
                              setIsPickerOpen(false);
                            }}
                            activeOpacity={0.78}
                          >
                            <Text
                              style={[
                                styles.gridOptionText,
                                active && styles.gridOptionTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              {cat}
                            </Text>
                            {active && (
                              <View style={styles.checkBadge}>
                                <Ionicons name="checkmark" size={10} color="#ffffff" />
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* 4. 하단 얇은 상태 바 */}
            <View style={styles.bottomBar}>
              <Text style={styles.bottomHint}>전국 고등학생에게 공개 질문으로 등록됩니다</Text>
              <Text style={styles.counterText}>
                {questionText.length} / {CONTENT_MAX}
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
  bottomHint: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.muted,
  },
  counterText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.muted,
  },
});
