// 입시 질문 게시판 글쓰기 모달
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
  const [isPublic] = useState(true);

  // 인라인 입력 오류 상태 (웹/모바일 공통 표시)
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'content' | null>(null);

  useEffect(() => {
    if (visible) {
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
      isPublic,
    };

    onSubmitQuestion(newQuestion);
    setTopic('');
    setQuestionText('');
    onClose();
    if (Platform.OS !== 'web') {
      Alert.alert('등록 완료', '입시 질문 게시판에 질문이 등록되었습니다.');
    }
  };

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
          {/* 헤더 (깔끔한 단색 아이콘 포함) */}
          <View style={styles.header}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={20}
                  color={COLORS.accent}
                />
                <Text style={styles.headerTitle}>입시 질문 쓰기</Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                입시 질문 게시판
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
            <View>
              <Text style={styles.sectionLabel}>질문 분야</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.chipScroll}
              >
                {QUESTION_CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.chip, target === cat && styles.chipActive]}
                    onPress={() => setTarget(cat)}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.chipText, target === cat && styles.chipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.labelRow}>
                <Text style={styles.sectionLabel}>질문 제목</Text>
                <Text style={styles.counterText}>
                  {topic.length}/{TITLE_MAX}
                </Text>
              </View>
              <TextInput
                style={[styles.titleInput, errorField === 'title' && styles.inputError]}
                value={topic}
                maxLength={TITLE_MAX}
                onChangeText={(t) => {
                  setTopic(t);
                  if (errorField === 'title') setErrorField(null);
                  setFormError(null);
                }}
                placeholder="질문 제목을 입력하세요"
                placeholderTextColor={COLORS.muted}
              />

              <View style={styles.labelRow}>
                <Text style={styles.sectionLabel}>상세 내용</Text>
                <Text style={styles.counterText}>
                  {questionText.length}/{CONTENT_MAX}
                </Text>
              </View>
              <TextInput
                style={[styles.contentInput, errorField === 'content' && styles.inputError]}
                value={questionText}
                maxLength={CONTENT_MAX}
                onChangeText={(t) => {
                  setQuestionText(t);
                  if (errorField === 'content') setErrorField(null);
                  setFormError(null);
                }}
                placeholder="수시/정시 전형 고민, 생기부 세특 방향, 내신별 지원 전략 등 궁금한 점을 자유롭게 적어주세요."
                placeholderTextColor={COLORS.muted}
                multiline
                textAlignVertical="top"
              />
            </View>

            {formError && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={COLORS.accent} />
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            )}
          </ScrollView>

          {/* 하단 고정 등록 버튼 */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmitDirect}
              activeOpacity={0.8}
            >
              <Text style={styles.submitBtnText}>질문 등록하기</Text>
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
    marginTop: 18,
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
    minHeight: 190,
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
