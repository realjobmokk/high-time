// 입시 질문 게시판 글쓰기 및 입시 컨설팅 신청 모달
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
import { CurrentUser, DirectQuestion, AdmissionConsult } from '../types';
import { COLORS } from '../theme/colors';

interface AskQuestionModalProps {
  visible: boolean;
  mode: 'direct' | 'admission';
  defaultTarget?: string;
  defaultTopic?: string;
  currentUser: CurrentUser;
  onClose: () => void;
  onSubmitQuestion: (question: DirectQuestion) => void;
  onSubmitConsult: (consult: AdmissionConsult) => void;
}

const QUESTION_CATEGORIES = ['수시/학종', '정시/수능', '생기부/세특', '내신/공부법', '대학/학과선택'];
const CONSULT_CATEGORIES = ['학생부종합(학종)', '교과/수능최저', '논술/면접'];
const TITLE_MAX = 60;
const CONTENT_MAX = 1500;

export const AskQuestionModal: React.FC<AskQuestionModalProps> = ({
  visible,
  mode,
  defaultTarget = '',
  defaultTopic = '',
  currentUser,
  onClose,
  onSubmitQuestion,
  onSubmitConsult,
}) => {
  // 입시 질문 게시판 폼 상태 (targetAuthor 필드에 질문 분류 저장)
  const [target, setTarget] = useState(defaultTarget || '수시/학종');
  const [topic, setTopic] = useState(defaultTopic);
  const [questionText, setQuestionText] = useState('');
  const [isPublic] = useState(true);

  // 입시 상담 폼 상태
  const [consultCategory, setConsultCategory] = useState('학생부종합(학종)');
  const [targetMajor, setTargetMajor] = useState('');
  const [targetSchool, setTargetSchool] = useState('');
  const [gradeAverage, setGradeAverage] = useState('내신 일반고 1.8등급');
  const [consultTitle, setConsultTitle] = useState('');
  const [consultContent, setConsultContent] = useState('');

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

  // 입시 상담 등록
  const handleSubmitAdmission = () => {
    setFormError(null);
    setErrorField(null);
    if (!consultTitle.trim()) {
      setErrorField('title');
      setFormError('상담 제목을 입력해 주세요.');
      return;
    }
    if (!consultContent.trim()) {
      setErrorField('content');
      setFormError('고민 내용을 입력해 주세요.');
      return;
    }

    const newConsult: AdmissionConsult = {
      id: `ac-${Date.now()}`,
      category: consultCategory,
      targetMajor: targetMajor.trim() || currentUser.targetMajor || '컴퓨터공학 / AI',
      targetSchool: targetSchool.trim() || '수도권 주요 대학',
      gradeAverage: gradeAverage.trim(),
      title: consultTitle.trim(),
      content: consultContent.trim(),
      expertAdvice:
        '전문 입시 컨설턴트가 학생부 기재 내용과 전형 유불리를 정밀 검토 중입니다. 곧 맞춤 피드백이 등록됩니다.',
      expertName: '대치동 입시센터 전문위원',
      status: '검토중',
      createdAt: '방금 전',
    };

    onSubmitConsult(newConsult);
    setConsultTitle('');
    setConsultContent('');
    onClose();
    if (Platform.OS !== 'web') {
      Alert.alert('성공', '입시 상담 신청이 접수되었습니다.');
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
                  name={mode === 'direct' ? 'chatbubble-ellipses-outline' : 'school-outline'}
                  size={20}
                  color={COLORS.accent}
                />
                <Text style={styles.headerTitle}>
                  {mode === 'direct' ? '입시 질문 쓰기' : '입시 컨설팅 신청'}
                </Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                {mode === 'direct' ? '입시 질문 게시판' : '맞춤형 전형 · 생기부 상담'}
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
            {mode === 'direct' ? (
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
            ) : (
              <View>
                <Text style={styles.sectionLabel}>상담 희망 전형</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.chipScroll}
                >
                  {CONSULT_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.chip, consultCategory === cat && styles.chipActive]}
                      onPress={() => setConsultCategory(cat)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[styles.chipText, consultCategory === cat && styles.chipTextActive]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={[styles.sectionLabel, { marginTop: 18 }]}>목표 전공 & 희망 대학</Text>
                <TextInput
                  style={styles.titleInput}
                  value={targetMajor}
                  onChangeText={setTargetMajor}
                  placeholder="예: 컴퓨터공학 / 서울대, 고려대"
                  placeholderTextColor={COLORS.muted}
                />

                <Text style={[styles.sectionLabel, { marginTop: 16 }]}>현재 내신 · 모의고사</Text>
                <TextInput
                  style={styles.titleInput}
                  value={gradeAverage}
                  onChangeText={setGradeAverage}
                  placeholder="예: 일반고 내신 1.6 / 국2 수1 영1"
                  placeholderTextColor={COLORS.muted}
                />

                <View style={styles.labelRow}>
                  <Text style={styles.sectionLabel}>상담 제목</Text>
                  <Text style={styles.counterText}>
                    {consultTitle.length}/{TITLE_MAX}
                  </Text>
                </View>
                <TextInput
                  style={[styles.titleInput, errorField === 'title' && styles.inputError]}
                  value={consultTitle}
                  maxLength={TITLE_MAX}
                  onChangeText={(t) => {
                    setConsultTitle(t);
                    if (errorField === 'title') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="제목을 입력하세요"
                  placeholderTextColor={COLORS.muted}
                />

                <View style={styles.labelRow}>
                  <Text style={styles.sectionLabel}>상세 고민 내용</Text>
                  <Text style={styles.counterText}>
                    {consultContent.length}/{CONTENT_MAX}
                  </Text>
                </View>
                <TextInput
                  style={[styles.contentInput, errorField === 'content' && styles.inputError]}
                  value={consultContent}
                  maxLength={CONTENT_MAX}
                  onChangeText={(t) => {
                    setConsultContent(t);
                    if (errorField === 'content') setErrorField(null);
                    setFormError(null);
                  }}
                  placeholder="생기부 세특 상황, 수능 최저 충족 가능성, 전형 선택 고민 등을 적어주세요."
                  placeholderTextColor={COLORS.muted}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            )}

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
              onPress={mode === 'direct' ? handleSubmitDirect : handleSubmitAdmission}
              activeOpacity={0.8}
            >
              <Text style={styles.submitBtnText}>
                {mode === 'direct' ? '질문 등록하기' : '컨설팅 신청하기'}
              </Text>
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
