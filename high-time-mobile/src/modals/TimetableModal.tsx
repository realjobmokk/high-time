// =============================================================================
// 📅 HighTime (고교타임) - 사용자 직접 작성 주간 시간표 모달 (에브리타임 다크 그리드 스타일)
// - 상단: 학기 표시 + [+] 수업 직접 추가 버튼
// - 본문: 월~금 요일 × 9시~17시(5시) 시간표 그리드 & 컬러 블록 렌더링
// - 빈 칸 탭 또는 [+] 버튼 클릭 시: 요일 · 시작~종료 시간 · 과목명 · 강의실 · 색상 선택하여 추가
// - 기존 수업 블록 탭 시: 수정 또는 삭제 지원
// =============================================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  SafeAreaView,
  Animated,
  Easing,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { PhoneModal } from '../components/PhoneModal';
import { SkeletonBox } from '../components/SkeletonBox';
import { CustomTimetableBlock, WeekdayKey } from '../types';
import { COLORS } from '../theme/colors';
import {
  parseTimetableImageWithAi,
  convertParsedItemsToBlocks,
  ParsedTimetableItem,
} from '../services/timetableAiService';

interface TimetableModalProps {
  visible: boolean;
  blocks: CustomTimetableBlock[];
  onClose: () => void;
  onAddOrUpdateBlock: (block: CustomTimetableBlock) => void;
  onDeleteBlock: (blockId: string) => void;
  onReplaceBlocks?: (blocks: CustomTimetableBlock[]) => void;
}

const DAYS: WeekdayKey[] = ['월', '화', '수', '목', '금'];

// 1교시 ~ 7교시 일과표 (1~4교시 09:00~12:50, 점심 12:50~13:40, 5~7교시 13:40~16:30)
export interface PeriodScheduleItem {
  hourKey: number;
  period: number;
  label: string;
  timeRange: string;
  startMin: number;
  endMin: number;
}

export const HIGH_SCHOOL_PERIODS: PeriodScheduleItem[] = [
  { hourKey: 9, period: 1, label: '1교시', timeRange: '09:00 ~ 09:50', startMin: 9 * 60, endMin: 9 * 60 + 50 },
  { hourKey: 10, period: 2, label: '2교시', timeRange: '10:00 ~ 10:50', startMin: 10 * 60, endMin: 10 * 60 + 50 },
  { hourKey: 11, period: 3, label: '3교시', timeRange: '11:00 ~ 11:50', startMin: 11 * 60, endMin: 11 * 60 + 50 },
  { hourKey: 12, period: 4, label: '4교시', timeRange: '12:00 ~ 12:50', startMin: 12 * 60, endMin: 12 * 60 + 50 },
  { hourKey: 13, period: 5, label: '5교시', timeRange: '13:40 ~ 14:30', startMin: 13 * 60 + 40, endMin: 14 * 60 + 30 },
  { hourKey: 14, period: 6, label: '6교시', timeRange: '14:40 ~ 15:30', startMin: 14 * 60 + 40, endMin: 15 * 60 + 30 },
  { hourKey: 15, period: 7, label: '7교시', timeRange: '15:40 ~ 16:30', startMin: 15 * 60 + 40, endMin: 16 * 60 + 30 },
  { hourKey: 16, period: 8, label: '8교시', timeRange: '16:40 ~ 17:30', startMin: 16 * 60 + 40, endMin: 17 * 60 + 30 },
  { hourKey: 17, period: 9, label: '9교시', timeRange: '17:40 ~ 18:30', startMin: 17 * 60 + 40, endMin: 18 * 60 + 30 },
  { hourKey: 18, period: 10, label: '10교시', timeRange: '18:40 ~ 19:30', startMin: 18 * 60 + 40, endMin: 19 * 60 + 30 },
];

export function getPeriodSchedule(hourKey: number): PeriodScheduleItem {
  return (
    HIGH_SCHOOL_PERIODS.find((p) => p.hourKey === hourKey) || {
      hourKey,
      period: Math.max(1, hourKey - 8),
      label: `${Math.max(1, hourKey - 8)}교시`,
      timeRange: `${String(hourKey).padStart(2, '0')}:00 ~ ${String(hourKey).padStart(2, '0')}:50`,
      startMin: hourKey * 60,
      endMin: hourKey * 60 + 50,
    }
  );
}

const HOURS: number[] = HIGH_SCHOOL_PERIODS.map((p) => p.hourKey);

// 에브리타임 감성 파스텔/비비드 블록 컬러 팔레트
const BLOCK_COLORS: string[] = [
  '#a3c96c', // 연두 (인본적사고 스타일)
  '#8b78cd', // 보라 (미적분학II 스타일)
  '#63b0a3', // 민트 (기초확률 스타일)
  '#d27365', // 코랄레드 (인간발달 스타일)
  '#6c8cc7', // 스카이블루 (영어프레젠테이션 스타일)
  '#61a877', // 그린 (기초프로그래밍 스타일)
  '#cca958', // 머스타드 옐로우 (ICT융합개론 스타일)
  '#d88c51', // 오렌지 브라운 (정보이론 스타일)
];

const ROW_HEIGHT = 54; // 1시간당 그리드 높이(px)

export function formatHourLabel(hour24: number): string {
  return getPeriodSchedule(hour24).label;
}

// 교시 및 실제 수업 시간 포맷 (예: 1교시 · 08:40 ~ 09:30)
export function formatTimeRange(startHour: number, _endHour: number): string {
  const sched = getPeriodSchedule(startHour);
  return `${sched.label} · ${sched.timeRange}`;
}

export const TimetableModal: React.FC<TimetableModalProps> = ({
  visible,
  blocks,
  onClose,
  onAddOrUpdateBlock,
  onDeleteBlock,
  onReplaceBlocks,
}) => {
  // 수업 추가/수정 폼 모달 상태
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<WeekdayKey>('월');
  const [startHour, setStartHour] = useState<number>(9);
  const [endHour, setEndHour] = useState<number>(10);
  const [subject, setSubject] = useState<string>('');
  const [room, setRoom] = useState<string>('');
  const [color, setColor] = useState<string>(BLOCK_COLORS[0]);

  // AI 사진 시간표 인식 상태
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [aiPreviewItems, setAiPreviewItems] = useState<ParsedTimetableItem[] | null>(null);
  const [selectedAiCell, setSelectedAiCell] = useState<{
    day: WeekdayKey;
    period: number;
  } | null>(null);
  const [aiNotice, setAiNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const showNotice = (type: 'error' | 'success', title: string, message: string) => {
    setAiNotice({ type, text: message });
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  // 갤러리에서 시간표 사진 선택 후 Gemini AI 분석 실행
  const handlePickTimetableImage = async () => {
    setAiNotice(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showNotice(
          'error',
          '권한 필요',
          '시간표 사진을 불러오려면 사진 라이브러리 접근 권한이 필요합니다.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.6,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];

      let base64Data = asset.base64 || '';
      let mimeType = asset.mimeType || 'image/jpeg';

      // 웹 환경에서는 긴 변 최대 1024px JPEG로 리사이즈해 전송·분석 속도를 대폭 단축
      if (Platform.OS === 'web' && typeof document !== 'undefined' && asset.uri) {
        try {
          const resized = await new Promise<string>((resolve, reject) => {
            const img = new window.Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              const maxSide = 1024;
              let { width, height } = img;
              if (width > maxSide || height > maxSide) {
                const ratio = Math.min(maxSide / width, maxSide / height);
                width = Math.round(width * ratio);
                height = Math.round(height * ratio);
              }
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('canvas context unavailable'));
                return;
              }
              ctx.drawImage(img, 0, 0, width, height);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
              resolve(dataUrl.split(',')[1] || '');
            };
            img.onerror = reject;
            img.src = asset.uri;
          });
          if (resized) {
            base64Data = resized;
            mimeType = 'image/jpeg';
          }
        } catch {
          // 리사이즈 실패 시 원본 fallback
        }
      }

      // 웹 등 일부 환경에서 asset.base64가 비어 있는 경우 data URI 또는 Blob에서 추출
      if (!base64Data && asset.uri) {
        if (asset.uri.startsWith('data:')) {
          base64Data = asset.uri.split(',')[1] || '';
        } else {
          const resp = await fetch(asset.uri);
          const blob = await resp.blob();
          base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const out = typeof reader.result === 'string' ? reader.result : '';
              resolve(out.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        }
      }

      if (!base64Data) {
        showNotice('error', '오류', '선택한 이미지 데이터를 읽을 수 없습니다.');
        return;
      }

      setIsAiParsing(true);
      const parsedItems = await parseTimetableImageWithAi(base64Data, mimeType);

      if (parsedItems.length === 0) {
        showNotice(
          'error',
          '인식된 수업 없음',
          '사진에서 시간표 격자나 과목을 찾지 못했습니다. 글자가 선명하게 나온 시간표 사진으로 다시 시도해 주세요.'
        );
        return;
      }

      setAiPreviewItems(parsedItems);
    } catch (err: any) {
      showNotice(
        'error',
        'AI 시간표 분석 안내',
        err?.message || '시간표 사진을 분석하는 중 오류가 발생했습니다.'
      );
    } finally {
      setIsAiParsing(false);
    }
  };

  // AI 미리보기 목록에서 과목명 수정
  const handleUpdateAiItemSubject = (index: number, nextSubject: string) => {
    setAiPreviewItems((prev) =>
      prev ? prev.map((item, idx) => (idx === index ? { ...item, subject: nextSubject } : item)) : prev
    );
  };

  // AI 미리보기 목록에서 특정 항목 제외
  const handleRemoveAiItem = (index: number) => {
    setAiPreviewItems((prev) =>
      prev ? prev.filter((_, idx) => idx !== index) : prev
    );
  };

  // AI 인식 시간표 최종 반영 (덮어쓰기 또는 기존 시간표 빈 칸에 추가)
  const handleApplyAiTimetable = (mode: 'replace' | 'merge') => {
    if (!aiPreviewItems || aiPreviewItems.length === 0) {
      setAiPreviewItems(null);
      return;
    }

    const validItems = aiPreviewItems.filter((item) => item.subject.trim().length > 0);
    const newBlocks = convertParsedItemsToBlocks(validItems, BLOCK_COLORS);

    if (mode === 'replace') {
      if (onReplaceBlocks) {
        onReplaceBlocks(newBlocks);
      } else {
        newBlocks.forEach((b) => onAddOrUpdateBlock(b));
      }
    } else {
      const occupied = new Set(blocks.map((b) => `${b.day}-${b.startHour}`));
      const toAdd = newBlocks.filter((b) => !occupied.has(`${b.day}-${b.startHour}`));
      if (onReplaceBlocks) {
        onReplaceBlocks([...blocks, ...toAdd]);
      } else {
        toAdd.forEach((b) => onAddOrUpdateBlock(b));
      }
    }

    setAiPreviewItems(null);
    showNotice('success', '완료', `${newBlocks.length}개의 수업이 시간표에 반영되었습니다.`);
  };

  // 빈 셀이나 [+] 버튼을 눌러 새 수업 추가 창 열기
  const handleOpenNewForm = (defaultDay: WeekdayKey = '월', defaultStart = 9) => {
    setEditingId(null);
    setSelectedDay(defaultDay);
    setStartHour(defaultStart);
    setEndHour(Math.min(defaultStart + 1, 20));
    setSubject('');
    setRoom('');
    setColor(BLOCK_COLORS[blocks.length % BLOCK_COLORS.length]);
    setIsFormOpen(true);
  };

  // 기존 수업 블록을 눌러 수정/삭제 창 열기
  const handlePressBlock = (block: CustomTimetableBlock) => {
    setEditingId(block.id);
    setSelectedDay(block.day);
    setStartHour(block.startHour);
    setEndHour(block.endHour);
    setSubject(block.subject);
    setRoom(block.room);
    setColor(block.color);
    setIsFormOpen(true);
  };

  // 저장 핸들러 (시간 겹침 체크 포함)
  const handleSaveClass = () => {
    if (!subject.trim()) {
      Alert.alert('과목명 입력', '추가할 수업(과목) 이름을 입력해주세요.');
      return;
    }
    if (endHour <= startHour) {
      Alert.alert('시간 확인', '종료 시간은 시작 시간보다 뒤여야 합니다.');
      return;
    }

    // 같은 요일에 시간이 겹치는 다른 과목이 있는지 확인
    const conflict = blocks.find(
      (b) =>
        b.id !== editingId &&
        b.day === selectedDay &&
        !(endHour <= b.startHour || startHour >= b.endHour)
    );
    if (conflict) {
      Alert.alert(
        '시간 중복',
        `${selectedDay}요일 해당 시간대에 이미 [${conflict.subject}] 수업이 있습니다.`
      );
      return;
    }

    onAddOrUpdateBlock({
      id: editingId || `tt-${Date.now()}`,
      day: selectedDay,
      subject: subject.trim(),
      room: room.trim(),
      startHour,
      endHour,
      color,
    });

    setIsFormOpen(false);
  };

  // 삭제 핸들러
  const handleDeleteCurrent = () => {
    if (!editingId) return;
    onDeleteBlock(editingId);
    setIsFormOpen(false);
  };

  const slideAnim = useRef(new Animated.Value(220)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const formSheetAnim = useRef(new Animated.Value(320)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(220);
      fadeAnim.setValue(0);
      const raf = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 280,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 220,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]).start();
      });
      return () => cancelAnimationFrame(raf);
    } else {
      slideAnim.setValue(220);
      fadeAnim.setValue(0);
    }
  }, [visible]);

  useEffect(() => {
    if (isFormOpen) {
      formSheetAnim.setValue(300);
      const raf = requestAnimationFrame(() => {
        Animated.timing(formSheetAnim, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isFormOpen]);

  return (
    <PhoneModal visible={visible} animationType="none" transparent>
      <Animated.View
        style={{
          flex: 1,
          backgroundColor: COLORS.bg,
          opacity: fadeAnim,
          transform: [{ translateX: slideAnim }],
        }}
      >
      <SafeAreaView style={styles.safeArea}>
        {/* 상단 화이트 헤더 (폰 상단과 적당한 여백 유지) */}
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.semesterText}>2026년 2학기</Text>
            <View style={styles.titleRow}>
              <Text style={styles.mainTitle}>시간표</Text>
              <Ionicons name="chevron-down" size={18} color="#0f172a" />
            </View>
          </View>

          <View style={styles.headerIcons}>
            {/* 사진으로 시간표 자동 등록 버튼 */}
            <TouchableOpacity
              style={styles.aiPhotoBtn}
              onPress={handlePickTimetableImage}
              disabled={isAiParsing}
              activeOpacity={0.75}
            >
              <Text style={styles.aiPhotoBtnText}>사진 자동 등록</Text>
            </TouchableOpacity>

            {/* [+] 수업 추가 버튼 */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => handleOpenNewForm('월', 9)}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={26} color="#0f172a" />
            </TouchableOpacity>

            {/* 닫기 버튼 */}
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>
        </View>

        {/* AI 분석 오류/완료 안내 배너 (웹·모바일 공통 표시) */}
        {aiNotice && (
          <View
            style={[
              styles.aiNoticeBanner,
              aiNotice.type === 'error' ? styles.aiNoticeError : styles.aiNoticeSuccess,
            ]}
          >
            <Ionicons
              name={aiNotice.type === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'}
              size={16}
              color={aiNotice.type === 'error' ? COLORS.accent : COLORS.success}
            />
            <Text style={styles.aiNoticeText}>{aiNotice.text}</Text>
            <TouchableOpacity onPress={() => setAiNotice(null)} hitSlop={8}>
              <Ionicons name="close" size={16} color={COLORS.muted} />
            </TouchableOpacity>
          </View>
        )}

        {/* 주간 시간표 그리드 (월~금 × 1교시~10교시) */}
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={styles.gridScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.gridWrapper}>
            {/* 요일 헤더 행 */}
            <View style={styles.dayHeaderRow}>
              <View style={styles.timeAxisHeaderCell} />
              {DAYS.map((day) => (
                <View key={day} style={styles.dayHeaderCell}>
                  <Text style={styles.dayHeaderText}>{day}</Text>
                </View>
              ))}
            </View>

            {/* 시간 그리드 본문 */}
            <View style={styles.gridBody}>
              {/* 좌측 시간 축 (9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7) */}
              <View style={styles.timeAxisColumn}>
                {HOURS.map((h) => (
                  <View key={h} style={[styles.timeAxisCell, { height: ROW_HEIGHT }]}>
                    <Text style={styles.timeAxisText}>{formatHourLabel(h)}</Text>
                  </View>
                ))}
              </View>

              {/* 요일별 컬럼 5개 */}
              {DAYS.map((day) => {
                const dayBlocks = blocks.filter((b) => b.day === day);

                return (
                  <View key={day} style={styles.dayColumn}>
                    {/* 배경 빈 슬롯 (터치하면 해당 요일·시간으로 추가 모달 오픈) */}
                    {HOURS.map((h) => (
                      <TouchableOpacity
                        key={h}
                        style={[styles.emptyGridCell, { height: ROW_HEIGHT }]}
                        activeOpacity={0.5}
                        onPress={() => handleOpenNewForm(day, h)}
                      />
                    ))}

                    {/* 등록된 과목 컬러 블록 오버레이 */}
                    {dayBlocks.map((block) => {
                      const topOffset = (block.startHour - 9) * ROW_HEIGHT;
                      const blockHeight = (block.endHour - block.startHour) * ROW_HEIGHT;

                      return (
                        <TouchableOpacity
                          key={block.id}
                          activeOpacity={0.85}
                          onPress={() => handlePressBlock(block)}
                          style={[
                            styles.classBlock,
                            {
                              top: topOffset,
                              height: blockHeight,
                              backgroundColor: block.color,
                            },
                          ]}
                        >
                          <Text style={styles.classBlockTitle} numberOfLines={2} ellipsizeMode="tail">
                            {block.subject}
                          </Text>
                          {Boolean(block.room) && (
                            <Text style={styles.classBlockRoom} numberOfLines={1} ellipsizeMode="tail">
                              {block.room}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>

        {/* 수업 추가 / 수정 바텀시트 모달 (스프링 슬라이드 업 애니메이션) */}
        <PhoneModal
          visible={isFormOpen}
          animationType="fade"
          transparent
          onRequestClose={() => setIsFormOpen(false)}
        >
          <View style={styles.formOverlay}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => setIsFormOpen(false)}
            />
            <Animated.View
              style={[
                styles.formSheet,
                { transform: [{ translateY: formSheetAnim }] },
              ]}
            >
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>
                  {editingId ? '수업 수정 / 삭제' : '새 수업 직접 추가'}
                </Text>
                <TouchableOpacity onPress={() => setIsFormOpen(false)}>
                  <Ionicons name="close" size={22} color="#a1a1aa" />
                </TouchableOpacity>
              </View>

              {/* 1. 과목명 입력 */}
              <Text style={styles.inputLabel}>과목명 (수업 이름)</Text>
              <TextInput
                style={styles.textInput}
                value={subject}
                onChangeText={setSubject}
                placeholder="예: 미적분학, 물리학, 화법과 작문"
                placeholderTextColor="#71717a"
              />

              {/* 2. 교실 위치 입력 */}
              <Text style={styles.inputLabel}>교실 위치 (선택)</Text>
              <TextInput
                style={styles.textInput}
                value={room}
                onChangeText={setRoom}
                placeholder="예: 2반, 3반"
                placeholderTextColor="#71717a"
              />

              {/* 3. 요일 선택 */}
              <Text style={styles.inputLabel}>요일 선택</Text>
              <View style={styles.daySelectRow}>
                {DAYS.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.daySelectChip,
                      selectedDay === d && styles.daySelectChipActive,
                    ]}
                    onPress={() => setSelectedDay(d)}
                  >
                    <Text
                      style={[
                        styles.daySelectChipText,
                        selectedDay === d && styles.daySelectChipTextActive,
                      ]}
                    >
                      {d}요일
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 4. 교시 선택 */}
              <Text style={styles.inputLabel}>
                교시 선택 ({formatTimeRange(startHour, endHour)})
              </Text>
              <View style={styles.timeSelectContainer}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.timeSubLabel}>
                    수업 교시를 선택하세요 (1교시 ~ 7교시)
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.hourChipScroll}
                  >
                    {HOURS.map((h) => (
                      <TouchableOpacity
                        key={h}
                        style={[
                          styles.hourChip,
                          startHour === h && styles.hourChipActive,
                        ]}
                        onPress={() => {
                          setStartHour(h);
                          setEndHour(h + 1);
                        }}
                      >
                        <Text
                          style={[
                            styles.hourChipText,
                            startHour === h && styles.hourChipTextActive,
                          ]}
                        >
                          {h - 8}교시
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </View>

              {/* 5. 블록 색상 선택 */}
              <Text style={styles.inputLabel}>시간표 블록 색상</Text>
              <View style={styles.colorRow}>
                {BLOCK_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorCircle,
                      { backgroundColor: c },
                      color === c && styles.colorCircleSelected,
                    ]}
                    onPress={() => setColor(c)}
                  >
                    {color === c && (
                      <Ionicons name="checkmark" size={16} color="#ffffff" />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {/* 하단 저장 / 삭제 버튼 */}
              <View style={styles.formActionRow}>
                {editingId && (
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDeleteCurrent}
                  >
                    <Ionicons name="trash-outline" size={18} color="#ef4444" />
                    <Text style={styles.deleteBtnText}>삭제</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.saveBtn} onPress={handleSaveClass}>
                  <Text style={styles.saveBtnText}>
                    {editingId ? '수업 변경사항 저장' : '시간표에 추가하기'}
                  </Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          </View>
        </PhoneModal>

        {/* 사진 시간표 분석 중 스켈레톤 오버레이 */}
        {isAiParsing && (
          <View style={styles.aiLoadingOverlay}>
            <View style={styles.aiLoadingCard}>
              <View style={styles.aiSkeletonGrid}>
                {[0, 1, 2, 3, 4].map((col) => (
                  <View key={`tt-sk-col-${col}`} style={styles.aiSkeletonCol}>
                    <SkeletonBox width="100%" height={10} borderRadius={4} />
                    <SkeletonBox width="100%" height={24} borderRadius={6} />
                    <SkeletonBox width="100%" height={24} borderRadius={6} />
                    <SkeletonBox width="100%" height={24} borderRadius={6} />
                  </View>
                ))}
              </View>
              <Text style={styles.aiLoadingTitle}>시간표를 분석하고 있어요</Text>
              <Text style={styles.aiLoadingDesc}>
                요일과 교시별 과목을 자동으로 추출 중입니다...
              </Text>
            </View>
          </View>
        )}

        {/* AI 인식 결과 확인 및 수정 바텀시트 (5열 미니 시간표 그리드) */}
        <PhoneModal
          visible={aiPreviewItems !== null}
          transparent
          animationType="slide"
          onRequestClose={() => {
            setSelectedAiCell(null);
            setAiPreviewItems(null);
          }}
        >
          <View style={styles.aiPreviewOverlay}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => {
                setSelectedAiCell(null);
                setAiPreviewItems(null);
              }}
            />
            <View style={styles.aiPreviewCard}>
              <View style={styles.aiSheetHandle} />
              <View style={styles.aiPreviewHeader}>
                <Text style={styles.aiPreviewTitle}>시간표 확인</Text>
                <TouchableOpacity
                  onPress={() => {
                    setSelectedAiCell(null);
                    setAiPreviewItems(null);
                  }}
                  hitSlop={8}
                >
                  <Ionicons name="close" size={22} color={COLORS.muted} />
                </TouchableOpacity>
              </View>

              {/* 월~금 × 1~7교시 5열 미니 시간표 그리드 */}
              <View style={styles.aiGridWrap}>
                {/* 요일 헤더 */}
                <View style={styles.aiGridHeaderRow}>
                  <View style={styles.aiGridPeriodCol} />
                  {DAYS.map((d) => (
                    <View key={`ai-h-${d}`} style={styles.aiGridDayHeader}>
                      <Text style={styles.aiGridDayText}>{d}</Text>
                    </View>
                  ))}
                </View>

                {/* 1~7교시 행 */}
                {HIGH_SCHOOL_PERIODS.map((p) => (
                  <View key={`ai-p-${p.period}`} style={styles.aiGridRow}>
                    <View style={styles.aiGridPeriodCol}>
                      <Text style={styles.aiGridPeriodNum}>{p.period}</Text>
                    </View>
                    {DAYS.map((d) => {
                      const foundIdx = (aiPreviewItems || []).findIndex(
                        (it) => it.day === d && it.period === p.period
                      );
                      const found = foundIdx >= 0 ? aiPreviewItems![foundIdx] : null;
                      const isSel =
                        selectedAiCell?.day === d && selectedAiCell?.period === p.period;
                      return (
                        <TouchableOpacity
                          key={`ai-c-${d}-${p.period}`}
                          style={[
                            styles.aiGridCell,
                            found && styles.aiGridCellFilled,
                            isSel && styles.aiGridCellSelected,
                          ]}
                          onPress={() => setSelectedAiCell({ day: d, period: p.period })}
                          activeOpacity={0.75}
                        >
                          <Text
                            style={[
                              styles.aiGridCellText,
                              isSel && { color: COLORS.accent },
                            ]}
                            numberOfLines={2}
                          >
                            {found?.subject || ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>

              {/* 선택한 칸만 깔끔하게 1줄 수정 바 표시 */}
              {selectedAiCell ? (
                (() => {
                  const selIdx = (aiPreviewItems || []).findIndex(
                    (it) =>
                      it.day === selectedAiCell.day && it.period === selectedAiCell.period
                  );
                  const curVal = selIdx >= 0 ? aiPreviewItems![selIdx].subject : '';
                  return (
                    <View style={styles.aiEditBar}>
                      <Text style={styles.aiEditLabel}>
                        {selectedAiCell.day} {selectedAiCell.period}교시
                      </Text>
                      <TextInput
                        style={styles.aiEditInput}
                        value={curVal}
                        onChangeText={(txt) => {
                          setAiPreviewItems((prev) => {
                            const list = prev ? [...prev] : [];
                            const idx = list.findIndex(
                              (it) =>
                                it.day === selectedAiCell.day &&
                                it.period === selectedAiCell.period
                            );
                            if (idx >= 0) {
                              list[idx] = { ...list[idx], subject: txt };
                            } else if (txt.trim().length > 0) {
                              list.push({
                                day: selectedAiCell.day,
                                period: selectedAiCell.period,
                                subject: txt,
                              });
                            }
                            return list;
                          });
                        }}
                        placeholder="과목 입력"
                        placeholderTextColor={COLORS.muted}
                        returnKeyType="done"
                        onSubmitEditing={() => setSelectedAiCell(null)}
                      />
                      {selIdx >= 0 && (
                        <TouchableOpacity
                          style={styles.aiEditDeleteBtn}
                          onPress={() => {
                            handleRemoveAiItem(selIdx);
                            setSelectedAiCell(null);
                          }}
                        >
                          <Ionicons name="trash-outline" size={16} color={COLORS.accent} />
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })()
              ) : (
                <Text style={styles.aiTapHint}>수정할 칸을 눌러 바로 고칠 수 있어요</Text>
              )}

              <View style={styles.aiPreviewActions}>
                <TouchableOpacity
                  style={styles.aiMergeBtn}
                  onPress={() => {
                    setSelectedAiCell(null);
                    handleApplyAiTimetable('merge');
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.aiMergeBtnText}>빈 칸만 추가</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.aiReplaceBtn}
                  onPress={() => {
                    setSelectedAiCell(null);
                    handleApplyAiTimetable('replace');
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.aiReplaceBtnText}>시간표 적용</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </PhoneModal>
      </SafeAreaView>
      </Animated.View>
    </PhoneModal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 8,
    backgroundColor: COLORS.bg,
  },
  semesterText: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
    marginBottom: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mainTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.44,
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    padding: 4,
  },
  helperSubText: {
    fontSize: 11,
    color: COLORS.muted,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  gridScroll: {
    flex: 1,
  },
  gridScrollContent: {
    paddingTop: 4,
    paddingBottom: 24,
  },
  gridWrapper: {
    marginHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.sageCard,
    height: 34,
    alignItems: 'center',
  },
  timeAxisHeaderCell: {
    width: 44,
    height: '100%',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  dayHeaderCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    height: '100%',
  },
  dayHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  gridBody: {
    flexDirection: 'row',
  },
  timeAxisColumn: {
    width: 44,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    backgroundColor: COLORS.sageCard,
  },
  timeAxisCell: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingTop: 4,
    paddingRight: 5,
    alignItems: 'flex-end',
  },
  timeAxisText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
  },
  dayColumn: {
    flex: 1,
    position: 'relative',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  emptyGridCell: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  classBlock: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: 0,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  classBlockTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 13,
  },
  classBlockRoom: {
    fontSize: 9.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
  },
  formOverlay: {
    flex: 1,
    backgroundColor: 'rgba(34, 39, 34, 0.45)',
    justifyContent: 'flex-end',
  },
  formSheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.34,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
    marginTop: 10,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13.5,
    color: COLORS.ink,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  daySelectRow: {
    flexDirection: 'row',
    gap: 6,
  },
  daySelectChip: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  daySelectChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  daySelectChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  daySelectChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  timeSelectContainer: {
    flexDirection: 'row',
  },
  timeSubLabel: {
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 6,
  },
  hourChipScroll: {
    flexDirection: 'row',
  },
  hourChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.sageCard,
    marginRight: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  hourChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  hourChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  hourChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  colorRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  colorCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorCircleSelected: {
    borderWidth: 2.5,
    borderColor: COLORS.ink,
  },
  formActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  deleteBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.ink,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  aiPhotoBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.sageButton,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  aiPhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  aiNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  aiNoticeError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  aiNoticeSuccess: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  aiNoticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
    lineHeight: 17,
  },
  aiLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  aiLoadingCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  aiSkeletonGrid: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
    marginBottom: 4,
  },
  aiSkeletonCol: {
    flex: 1,
    gap: 6,
  },
  aiLoadingTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 4,
  },
  aiLoadingDesc: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
  },
  aiPreviewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 18, 0.42)',
    justifyContent: 'flex-end',
  },
  aiPreviewCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  },
  aiSheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
  },
  aiPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  aiPreviewTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  aiGridWrap: {
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    padding: 8,
    gap: 5,
  },
  aiGridHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingBottom: 2,
  },
  aiGridPeriodCol: {
    width: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiGridDayHeader: {
    flex: 1,
    alignItems: 'center',
  },
  aiGridDayText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.muted,
  },
  aiGridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiGridPeriodNum: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
  },
  aiGridCell: {
    flex: 1,
    height: 42,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  aiGridCellFilled: {
    backgroundColor: COLORS.surface,
  },
  aiGridCellSelected: {
    borderColor: COLORS.accent,
    backgroundColor: '#fef2f2',
  },
  aiGridCellText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  aiTapHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
    textAlign: 'center',
  },
  aiEditBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  aiEditLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.accent,
  },
  aiEditInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    paddingVertical: 4,
  },
  aiEditDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiPreviewActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  aiMergeBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiMergeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  aiReplaceBtn: {
    flex: 1.3,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiReplaceBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#ffffff',
  },
});
