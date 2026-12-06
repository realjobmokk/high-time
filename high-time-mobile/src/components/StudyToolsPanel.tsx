// =============================================================================
// HighTime - 고등학생 실전 학습 도구 패널
// 1) 내신 평균 등급 계산기 (전체 / 국영수사과 주요과목 자동 산출 + 자동 저장)
// 2) 수능·모의고사 과목별 실전 타이머 (국어 80분 / 수학 100분 / 영어 70분 / 탐구 30분 / 뽀모도로)
// =============================================================================

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Vibration,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { sendBrowserPushNotification } from '../services/pushNotificationService';

interface SubjectGradeItem {
  id: string;
  name: string;
  credits: number; // 단위수 (1~10)
  grade: number;   // 등급 (1~9)
  isCore: boolean; // 국영수사과 주요과목 여부
}

const DEFAULT_SUBJECTS: SubjectGradeItem[] = [
  { id: 'sub-kor', name: '국어', credits: 4, grade: 2, isCore: true },
  { id: 'sub-math', name: '수학', credits: 4, grade: 2, isCore: true },
  { id: 'sub-eng', name: '영어', credits: 4, grade: 1, isCore: true },
  { id: 'sub-soc', name: '사회/한국사', credits: 3, grade: 2, isCore: true },
  { id: 'sub-sci', name: '과학', credits: 3, grade: 2, isCore: true },
];

const STORAGE_KEY = 'hightime_grade_calculator_v1';

interface TimerPreset {
  id: string;
  label: string;
  minutes: number;
  desc: string;
}

const TIMER_PRESETS: TimerPreset[] = [
  { id: 'kor', label: '국어 80분', minutes: 80, desc: '수능 1교시 국어 실전' },
  { id: 'math', label: '수학 100분', minutes: 100, desc: '수능 2교시 수학 실전' },
  { id: 'eng', label: '영어 70분', minutes: 70, desc: '수능 3교시 영어 실전' },
  { id: 'tamgu', label: '탐구 30분', minutes: 30, desc: '수능 4교시 탐구·한국사' },
  { id: 'focus50', label: '50분 집중', minutes: 50, desc: '학교 1교시 집중 공부' },
  { id: 'pomo25', label: '뽀모도로 25분', minutes: 25, desc: '짧고 굵은 25분 몰입' },
];

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface UniversityCutItem {
  name: string;
  cut: number; // 일반고 수시 교과/학종 70% 컷 참고 평균 등급
  track: string; // 주요 전형 참고
}

/** 실제 국내 주요 대학별 일반고 수시 참고 컷라인 DB (등급 낮은 순 정렬) */
const UNIVERSITY_CUT_DB: UniversityCutItem[] = [
  { name: '서울대', cut: 1.25, track: '학종/지균' },
  { name: '연세대', cut: 1.45, track: '교과/학종' },
  { name: '고려대', cut: 1.5, track: '교과/학종' },
  { name: 'KAIST', cut: 1.4, track: '학종' },
  { name: '포스텍', cut: 1.45, track: '학종' },
  { name: '서강대', cut: 1.85, track: '교과/학종' },
  { name: '성균관대', cut: 1.85, track: '교과/학종' },
  { name: '한양대', cut: 1.8, track: '교과/학종' },
  { name: '이화여대', cut: 1.95, track: '교과/학종' },
  { name: '중앙대', cut: 2.05, track: '교과/학종' },
  { name: '경희대', cut: 2.15, track: '교과/학종' },
  { name: '서울시립대', cut: 2.2, track: '교과/학종' },
  { name: '한국외대', cut: 2.25, track: '교과/학종' },
  { name: '건국대', cut: 2.3, track: '교과/학종' },
  { name: '동국대', cut: 2.4, track: '교과/학종' },
  { name: '홍익대', cut: 2.45, track: '교과/학종' },
  { name: '숙명여대', cut: 2.45, track: '교과/학종' },
  { name: '부산대', cut: 2.55, track: '교과/학종' },
  { name: '경북대', cut: 2.6, track: '교과/학종' },
  { name: '국민대', cut: 2.7, track: '교과/학종' },
  { name: '숭실대', cut: 2.75, track: '교과/학종' },
  { name: '세종대', cut: 2.75, track: '교과/학종' },
  { name: '단국대(죽전)', cut: 2.85, track: '교과/학종' },
  { name: '아주대', cut: 2.85, track: '교과/학종' },
  { name: '인하대', cut: 2.9, track: '교과/학종' },
  { name: '서울과기대', cut: 2.95, track: '교과/학종' },
  { name: '광운대', cut: 3.1, track: '교과/학종' },
  { name: '명지대', cut: 3.2, track: '교과/학종' },
  { name: '상명대', cut: 3.25, track: '교과/학종' },
  { name: '가톨릭대', cut: 3.25, track: '교과/학종' },
  { name: '충남대', cut: 3.2, track: '교과/학종' },
  { name: '전남대', cut: 3.35, track: '교과/학종' },
  { name: '가천대', cut: 3.45, track: '교과/학종' },
  { name: '인천대', cut: 3.55, track: '교과/학종' },
  { name: '경기대', cut: 3.65, track: '교과/학종' },
  { name: '한성대', cut: 3.85, track: '교과/학종' },
  { name: '서경대', cut: 3.95, track: '교과/학종' },
  { name: '삼육대', cut: 3.9, track: '교과/학종' },
  { name: '충북대', cut: 3.75, track: '교과/학종' },
  { name: '전북대', cut: 3.8, track: '교과/학종' },
  { name: '강원대', cut: 4.15, track: '교과/학종' },
  { name: '경상국립대', cut: 4.25, track: '교과/학종' },
  { name: '수원대', cut: 4.45, track: '교과/학종' },
  { name: '강남대', cut: 4.6, track: '교과/학종' },
  { name: '용인대', cut: 4.75, track: '교과/학종' },
  { name: '동아대', cut: 4.8, track: '교과/학종' },
  { name: '영남대', cut: 4.9, track: '교과/학종' },
  { name: '한남대', cut: 5.2, track: '교과/학종' },
  { name: '계명대', cut: 5.3, track: '교과/학종' },
  { name: '동의대', cut: 5.6, track: '교과/학종' },
  { name: '호서대', cut: 5.8, track: '교과/학종' },
  { name: '백석대', cut: 6.1, track: '교과/학종' },
  { name: '청주대', cut: 6.4, track: '교과/학종' },
];

interface UniversityMatchResult {
  reach: UniversityCutItem[]; // 소신 (내 등급보다 0.2~0.6 높은 컷)
  fit: UniversityCutItem[];   // 적정 (내 등급과 ±0.2 이내)
  safe: UniversityCutItem[];  // 안정 (내 등급보다 0.2~1.0 낮은 컷)
}

/** 내신 평균 등급과 대학별 컷라인을 직접 비교해 소신/적정/안정 대학 리스트 산출 */
function getMatchedUniversities(avg: number): UniversityMatchResult {
  const reach = UNIVERSITY_CUT_DB.filter((u) => {
    const diff = avg - u.cut;
    return diff > 0.2 && diff <= 0.65;
  }).slice(0, 6);

  const fit = UNIVERSITY_CUT_DB.filter((u) => {
    const diff = avg - u.cut;
    return diff >= -0.2 && diff <= 0.2;
  }).slice(0, 6);

  const safe = UNIVERSITY_CUT_DB.filter((u) => {
    const diff = avg - u.cut;
    return diff < -0.2 && diff >= -1.1;
  }).slice(0, 6);

  // 최상위(1.0~1.2)라 소신이 비거나, 6.5 이상이라 안정이 비는 구간 보정
  const finalSafe =
    safe.length > 0
      ? safe
      : UNIVERSITY_CUT_DB.filter((u) => u.cut >= avg).slice(0, 5);
  const finalFit =
    fit.length > 0
      ? fit
      : [...UNIVERSITY_CUT_DB]
          .sort((a, b) => Math.abs(a.cut - avg) - Math.abs(b.cut - avg))
          .slice(0, 5);

  return {
    reach,
    fit: finalFit,
    safe: finalSafe,
  };
}

export const StudyToolsPanel: React.FC = () => {
  const [toolTab, setToolTab] = useState<'grade' | 'timer'>('grade');

  // ===== 1. 내신 등급 계산기 상태 =====
  const [subjects, setSubjects] = useState<SubjectGradeItem[]>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      }
    } catch {}
    return DEFAULT_SUBJECTS;
  });

  const [newName, setNewName] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
      }
    } catch {}
  }, [subjects]);

  const gradeStats = useMemo(() => {
    let totalCredits = 0;
    let totalWeighted = 0;
    let coreCredits = 0;
    let coreWeighted = 0;

    for (const s of subjects) {
      const c = Math.max(1, s.credits);
      const g = Math.min(9, Math.max(1, s.grade));
      totalCredits += c;
      totalWeighted += c * g;
      if (s.isCore) {
        coreCredits += c;
        coreWeighted += c * g;
      }
    }

    const totalNum = totalCredits > 0 ? totalWeighted / totalCredits : 0;
    const coreNum = coreCredits > 0 ? coreWeighted / coreCredits : totalNum;
    const basisAvg = coreNum || totalNum;
    return {
      totalAvg: totalCredits > 0 ? totalNum.toFixed(2) : '-',
      coreAvg: coreCredits > 0 ? coreNum.toFixed(2) : '-',
      matched: totalCredits > 0 ? getMatchedUniversities(basisAvg) : null,
      totalCredits,
    };
  }, [subjects]);

  const updateSubject = (id: string, patch: Partial<SubjectGradeItem>) => {
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSubject = (id: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
  };

  const handleAddSubject = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSubjects((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}`,
        name: trimmed,
        credits: 3,
        grade: 2,
        isCore: true,
      },
    ]);
    setNewName('');
    setIsAdding(false);
  };

  const handleResetSubjects = () => {
    setSubjects(DEFAULT_SUBJECTS);
  };

  // ===== 2. 수능·모의고사 실전 타이머 상태 =====
  const [selectedPreset, setSelectedPreset] = useState<TimerPreset>(TIMER_PRESETS[0]);
  const [remainingSec, setRemainingSec] = useState<number>(TIMER_PRESETS[0].minutes * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          setIsRunning(false);
          setIsFinished(true);
          if (Platform.OS !== 'web') {
            Vibration.vibrate([0, 400, 200, 400]);
          }
          sendBrowserPushNotification(
            `${selectedPreset.label} 타이머 종료!`,
            '수고했어요! 잠시 쉬고 오답 정리를 시작해 보세요.',
            `timer-done-${Date.now()}`
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, selectedPreset.label]);

  const handleSelectPreset = (preset: TimerPreset) => {
    setIsRunning(false);
    setIsFinished(false);
    setSelectedPreset(preset);
    setRemainingSec(preset.minutes * 60);
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    setIsFinished(false);
    setRemainingSec(selectedPreset.minutes * 60);
  };

  const totalPresetSec = selectedPreset.minutes * 60;
  const progressPct =
    totalPresetSec > 0
      ? Math.min(100, Math.max(0, ((totalPresetSec - remainingSec) / totalPresetSec) * 100))
      : 0;

  return (
    <View style={{ gap: 14 }}>
      {/* 내부 도구 전환 필 (내신 등급 계산기 | 실전 타이머) */}
      <View style={styles.toolSwitchRow}>
        <TouchableOpacity
          style={[styles.toolChip, toolTab === 'grade' && styles.toolChipActive]}
          onPress={() => setToolTab('grade')}
          activeOpacity={0.78}
        >
          <Ionicons
            name="calculator-outline"
            size={15}
            color={toolTab === 'grade' ? '#ffffff' : COLORS.ink}
          />
          <Text style={[styles.toolChipText, toolTab === 'grade' && styles.toolChipTextActive]}>
            내신 등급 계산기
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toolChip, toolTab === 'timer' && styles.toolChipActive]}
          onPress={() => setToolTab('timer')}
          activeOpacity={0.78}
        >
          <Ionicons
            name="timer-outline"
            size={15}
            color={toolTab === 'timer' ? '#ffffff' : COLORS.ink}
          />
          <Text style={[styles.toolChipText, toolTab === 'timer' && styles.toolChipTextActive]}>
            수능·모고 타이머
          </Text>
        </TouchableOpacity>
      </View>

      {toolTab === 'grade' ? (
        <View style={{ gap: 12 }}>
          {/* 내신 산출 결과 요약 카드 */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>전체 내신 평균</Text>
              <Text style={styles.summaryBig}>
                {gradeStats.totalAvg}
                <Text style={styles.summaryUnit}> 등급</Text>
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>국영수사과 평균</Text>
              <Text style={[styles.summaryBig, { color: COLORS.accent }]}>
                {gradeStats.coreAvg}
                <Text style={styles.summaryUnit}> 등급</Text>
              </Text>
            </View>
          </View>

          {/* 내신 등급 기반 실제 지원 가능 대학 리스트 (소신 / 적정 / 안정) */}
          {gradeStats.matched && (
            <View style={styles.guideCard}>
              <View style={styles.guideHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="school-outline" size={16} color={COLORS.accent} />
                  <Text style={styles.guideTitle}>내 등급({gradeStats.coreAvg}) 지원 가능 대학</Text>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                {gradeStats.matched.safe.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.guideBadge, { backgroundColor: '#dcfce7' }]}>
                        <Text style={[styles.guideBadgeText, { color: '#15803d' }]}>안정</Text>
                      </View>
                      <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '600' }}>
                        내 등급보다 컷이 낮아 합격 가능성이 높은 대학
                      </Text>
                    </View>
                    <View style={styles.uniChipWrap}>
                      {gradeStats.matched.safe.map((u) => (
                        <View key={`safe-${u.name}`} style={styles.uniChipSafe}>
                          <Text style={styles.uniChipName}>{u.name}</Text>
                          <Text style={styles.uniChipCut}>~{u.cut.toFixed(1)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {gradeStats.matched.fit.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.guideBadge, { backgroundColor: '#f8ebe6' }]}>
                        <Text style={[styles.guideBadgeText, { color: COLORS.accent }]}>적정</Text>
                      </View>
                      <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '600' }}>
                        내 등급과 가장 비슷한 지원 적정 대학
                      </Text>
                    </View>
                    <View style={styles.uniChipWrap}>
                      {gradeStats.matched.fit.map((u) => (
                        <View key={`fit-${u.name}`} style={styles.uniChipFit}>
                          <Text style={styles.uniChipName}>{u.name}</Text>
                          <Text style={styles.uniChipCut}>~{u.cut.toFixed(1)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {gradeStats.matched.reach.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.guideBadge, { backgroundColor: '#fef3c7' }]}>
                        <Text style={[styles.guideBadgeText, { color: '#b45309' }]}>소신</Text>
                      </View>
                      <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '600' }}>
                        세특·수능 최저로 상향 도전해 볼 대학
                      </Text>
                    </View>
                    <View style={styles.uniChipWrap}>
                      {gradeStats.matched.reach.map((u) => (
                        <View key={`reach-${u.name}`} style={styles.uniChipReach}>
                          <Text style={styles.uniChipName}>{u.name}</Text>
                          <Text style={styles.uniChipCut}>~{u.cut.toFixed(1)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </View>

              <Text style={styles.guideDisclaimer}>
                * 일반고 수시 교과·학종 70% 컷 참고치이며, 학과·전형·수능 최저에 따라 달라질 수 있습니다.
              </Text>
            </View>
          )}

          <View style={styles.sectionMetaRow}>
            <Text style={styles.sectionMetaText}>
              과목 {subjects.length}개 · 총 {gradeStats.totalCredits}단위
            </Text>
            <TouchableOpacity onPress={handleResetSubjects} activeOpacity={0.7}>
              <Text style={styles.resetLink}>초기화</Text>
            </TouchableOpacity>
          </View>

          {/* 과목별 단위수 & 등급 입력 카드 */}
          <View style={{ gap: 8 }}>
            {subjects.map((sub) => (
              <View key={sub.id} style={styles.subjectCard}>
                <View style={styles.subjectTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                    <Text style={styles.subjectName} numberOfLines={1}>
                      {sub.name}
                    </Text>
                    <TouchableOpacity
                      style={[styles.coreBadge, sub.isCore && styles.coreBadgeActive]}
                      onPress={() => updateSubject(sub.id, { isCore: !sub.isCore })}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.coreBadgeText, sub.isCore && styles.coreBadgeTextActive]}>
                        {sub.isCore ? '주요과목' : '기타'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {subjects.length > 1 && (
                    <TouchableOpacity
                      onPress={() => removeSubject(sub.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close" size={16} color={COLORS.muted} />
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.subjectControls}>
                  {/* 단위수 직접 입력 (1~10) */}
                  <View style={styles.stepperGroup}>
                    <Text style={styles.stepperLabel}>단위</Text>
                    <TextInput
                      style={styles.numInput}
                      value={String(sub.credits)}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                      onChangeText={(txt) => {
                        const cleaned = txt.replace(/[^0-9]/g, '');
                        if (!cleaned) return;
                        const num = Math.min(10, Math.max(1, Number(cleaned)));
                        updateSubject(sub.id, { credits: num });
                      }}
                    />
                    <Text style={styles.unitSuffix}>단위</Text>
                  </View>

                  {/* 등급 직접 입력 (1~9등급) */}
                  <View style={styles.stepperGroup}>
                    <Text style={styles.stepperLabel}>등급</Text>
                    <TextInput
                      style={[styles.numInput, styles.gradeNumInput]}
                      value={String(sub.grade)}
                      keyboardType="number-pad"
                      maxLength={1}
                      selectTextOnFocus
                      onChangeText={(txt) => {
                        const cleaned = txt.replace(/[^1-9]/g, '');
                        if (!cleaned) return;
                        const num = Math.min(9, Math.max(1, Number(cleaned)));
                        updateSubject(sub.id, { grade: num });
                      }}
                    />
                    <Text style={[styles.unitSuffix, { color: COLORS.accent, fontWeight: '700' }]}>
                      등급
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>

          {/* 과목 추가 폼 */}
          {isAdding ? (
            <View style={styles.addFormRow}>
              <TextInput
                style={styles.addInput}
                value={newName}
                onChangeText={setNewName}
                placeholder="과목명 (예: 물리학Ⅰ, 미적분)"
                placeholderTextColor={COLORS.muted}
                returnKeyType="done"
                onSubmitEditing={handleAddSubject}
                autoFocus
              />
              <TouchableOpacity style={styles.addConfirmBtn} onPress={handleAddSubject}>
                <Text style={styles.addConfirmText}>추가</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.addCancelBtn}
                onPress={() => {
                  setIsAdding(false);
                  setNewName('');
                }}
              >
                <Ionicons name="close" size={16} color={COLORS.muted} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addSubjectBtn}
              onPress={() => setIsAdding(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={17} color={COLORS.ink} />
              <Text style={styles.addSubjectBtnText}>과목 추가하기</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        /* ===== 2. 수능·모의고사 과목별 실전 타이머 ===== */
        <View style={{ gap: 14 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 7 }}
          >
            {TIMER_PRESETS.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => handleSelectPreset(preset)}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.timerCard}>
            <View style={styles.timerStatusRow}>
              <View
                style={[
                  styles.timerDot,
                  isRunning && { backgroundColor: COLORS.accent },
                  isFinished && { backgroundColor: '#16a34a' },
                ]}
              />
              <Text style={styles.timerPresetDesc}>
                {isFinished
                  ? '시험 종료! 수고하셨습니다'
                  : isRunning
                    ? `${selectedPreset.desc} 진행 중`
                    : selectedPreset.desc}
              </Text>
            </View>

            <Text style={styles.timerClock}>{formatTimerClock(remainingSec)}</Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>

            <View style={styles.timerBtnRow}>
              <TouchableOpacity
                style={[
                  styles.timerPrimaryBtn,
                  isRunning && { backgroundColor: COLORS.ink },
                ]}
                onPress={() => {
                  if (remainingSec === 0) {
                    setRemainingSec(selectedPreset.minutes * 60);
                    setIsFinished(false);
                  }
                  setIsRunning((prev) => !prev);
                }}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={isRunning ? 'pause' : 'play'}
                  size={17}
                  color="#ffffff"
                />
                <Text style={styles.timerPrimaryText}>
                  {isRunning ? '일시정지' : remainingSec === totalPresetSec ? '시작하기' : '이어서 하기'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.timerResetBtn}
                onPress={handleResetTimer}
                activeOpacity={0.78}
              >
                <Ionicons name="refresh" size={18} color={COLORS.ink} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  toolSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toolChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  toolChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  toolChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  toolChipTextActive: {
    color: '#ffffff',
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  summaryDivider: {
    width: 1,
    height: 36,
    backgroundColor: COLORS.border,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  summaryBig: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  summaryUnit: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  guideCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 10,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  guideTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.ink,
  },
  guideRows: {
    gap: 8,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  guideBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    minWidth: 40,
    alignItems: 'center',
  },
  guideBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  guideUniText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 18,
  },
  guideTip: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    lineHeight: 17,
  },
  guideDisclaimer: {
    fontSize: 10.5,
    color: COLORS.muted,
    lineHeight: 15,
  },
  uniChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  uniChipSafe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  uniChipFit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff7f5',
    borderWidth: 1,
    borderColor: '#f1d5cc',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  uniChipReach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  uniChipName: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink,
  },
  uniChipCut: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  numInput: {
    width: 44,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
    paddingVertical: 0,
  },
  gradeNumInput: {
    backgroundColor: '#fff7f5',
    borderColor: '#f1d5cc',
    color: COLORS.accent,
  },
  unitSuffix: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  sectionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  resetLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
  },
  subjectCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    gap: 10,
  },
  subjectTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subjectName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  coreBadge: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  coreBadgeActive: {
    backgroundColor: '#f8ebe6',
  },
  coreBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  coreBadgeTextActive: {
    color: COLORS.accent,
  },
  subjectControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 38,
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.ink,
  },
  addSubjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    backgroundColor: COLORS.surface,
  },
  addSubjectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  addFormRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.ink,
  },
  addConfirmBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  addCancelBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  presetChipTextActive: {
    color: '#ffffff',
  },
  timerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 16,
  },
  timerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  timerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.muted,
  },
  timerPresetDesc: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  timerClock: {
    fontSize: 54,
    fontWeight: '900',
    color: COLORS.ink,
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  timerBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  timerPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    paddingVertical: 14,
    borderRadius: 14,
  },
  timerPrimaryText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  timerResetBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
