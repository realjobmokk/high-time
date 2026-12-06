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
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { sendBrowserPushNotification } from '../services/pushNotificationService';

interface SubjectGradeItem {
  id: string;
  name: string;
  credits: number; // 단위수 (1~10)
  grade: number;   // 석차등급 (1~9, 일반선택)
  isCore: boolean; // 국영수사과 주요과목 여부
  gradeType?: 'rank' | 'career'; // 일반선택(석차 1~9) vs 진로선택(A/B/C)
  achievement?: 'A' | 'B' | 'C'; // 진로선택 성취도
}

type SemesterKey = '1-1' | '1-2' | '2-1' | '2-2' | '3-1';
const SEMESTER_KEYS: SemesterKey[] = ['1-1', '1-2', '2-1', '2-2', '3-1'];
type SemesterGradesMap = Record<SemesterKey, SubjectGradeItem[]>;

const DEFAULT_SUBJECTS: SubjectGradeItem[] = [
  { id: 'sub-kor', name: '국어', credits: 4, grade: 2, isCore: true, gradeType: 'rank' },
  { id: 'sub-math', name: '수학', credits: 4, grade: 2, isCore: true, gradeType: 'rank' },
  { id: 'sub-eng', name: '영어', credits: 4, grade: 1, isCore: true, gradeType: 'rank' },
  { id: 'sub-soc', name: '사회/한국사', credits: 3, grade: 2, isCore: true, gradeType: 'rank' },
  { id: 'sub-sci', name: '과학', credits: 3, grade: 2, isCore: true, gradeType: 'rank' },
];

/** 삭제 불가능한 기본 필수 과목 ID 목록 (국어·수학·영어·사회/한국사·과학) */
const REQUIRED_SUBJECT_IDS = new Set(DEFAULT_SUBJECTS.map((s) => s.id));

const STORAGE_KEY = 'hightime_grade_calculator_v1';
const SEMESTER_STORAGE_KEY = 'hightime_grade_semesters_v2';
const TARGET_GPA_STORAGE_KEY = 'hightime_target_gpa_v1';
const ADMISSION_STORAGE_KEY = 'hightime_admission_type_v1';

function createDefaultSemesterMap(firstSemSubjects: SubjectGradeItem[] = DEFAULT_SUBJECTS): SemesterGradesMap {
  return {
    '1-1': firstSemSubjects.map((s) => ({ ...s })),
    '1-2': [],
    '2-1': [],
    '2-2': [],
    '3-1': [],
  };
}

function ensureRequiredSubjects(list: SubjectGradeItem[]): SubjectGradeItem[] {
  const existingIds = new Set(list.map((item) => item.id));
  const missing = DEFAULT_SUBJECTS.filter((req) => !existingIds.has(req.id)).map((s) => ({ ...s }));
  return [...missing, ...list];
}

type AdmissionType = 'gyogwa' | 'jonghap' | 'rural' | 'regional' | 'opportunity';

interface AdmissionTrackMeta {
  key: AdmissionType;
  label: string;
  desc: string;
}

const ADMISSION_TRACKS: AdmissionTrackMeta[] = [
  {
    key: 'gyogwa',
    label: '학생부교과',
    desc: '내신 정량 평가 중심 · 기준 컷 그대로 적용 (수능 최저 확인 필수)',
  },
  {
    key: 'jonghap',
    label: '학생부종합',
    desc: '세특·진로활동 정성 평가 반영 · 교과 대비 약 0.3~0.5등급 완화',
  },
  {
    key: 'rural',
    label: '농어촌',
    desc: '정원외 농어촌 특별전형(6년/12년) · 일반 대비 약 0.5~0.8등급 완화',
  },
  {
    key: 'regional',
    label: '지역인재',
    desc: '비수도권 고교 출신 지역인재 전형 · 지방 거점·사립대 약 0.4~0.6등급 완화',
  },
  {
    key: 'opportunity',
    label: '기회균형',
    desc: '기회균형·고른기회·사회배려 전형 · 일반 대비 약 0.4~0.8등급 완화',
  },
];

/** 비수도권 지역인재 전형 해당 대학 목록 */
const NON_CAPITAL_UNIS = new Set([
  'KAIST',
  '포스텍',
  '부산대',
  '경북대',
  '충남대',
  '전남대',
  '충북대',
  '강원대',
  '동아대',
  '한남대',
  '호서대',
  '백석대',
  '영남대',
  '부산교대',
  '대구교대',
  '한국교원대',
]);

/** 지역인재 선택 시 계열별 비수도권 대학이 부족할 때 보강할 지방 거점·사립대 풀 */
const REGIONAL_FALLBACK_UNIS: UniversityCutItem[] = [
  { name: '부산대', dept: '관련 전공', cut: 2.55 },
  { name: '경북대', dept: '관련 전공', cut: 2.6 },
  { name: '충남대', dept: '관련 전공', cut: 3.15 },
  { name: '전남대', dept: '관련 전공', cut: 3.25 },
  { name: '충북대', dept: '관련 전공', cut: 3.65 },
  { name: '강원대', dept: '관련 전공', cut: 4.15 },
  { name: '동아대', dept: '관련 전공', cut: 4.8 },
  { name: '영남대', dept: '관련 전공', cut: 4.85 },
  { name: '한남대', dept: '관련 전공', cut: 5.2 },
  { name: '호서대', dept: '관련 전공', cut: 5.65 },
];

/** 전형별 컷라인 보정치 산출 (등급 숫자가 커질수록 합격선이 완만함) */
function getAdjustedCut(baseCut: number, admissionType: AdmissionType): number {
  let delta = 0;
  if (admissionType === 'jonghap') {
    delta = baseCut <= 1.5 ? 0.25 : baseCut <= 2.5 ? 0.4 : 0.5;
  } else if (admissionType === 'rural') {
    delta = baseCut <= 1.5 ? 0.45 : baseCut <= 2.5 ? 0.65 : 0.85;
  } else if (admissionType === 'regional') {
    delta = baseCut <= 1.5 ? 0.35 : baseCut <= 2.5 ? 0.5 : 0.65;
  } else if (admissionType === 'opportunity') {
    delta = baseCut <= 1.5 ? 0.4 : baseCut <= 2.5 ? 0.6 : 0.8;
  }
  return Math.min(8.5, Number((baseCut + delta).toFixed(2)));
}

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
  dept: string; // 관심 진로에 맞춘 대표 학과명
  cut: number;  // 일반고 수시 교과/학종 70% 컷 참고 등급
}

type MajorTrackKey =
  | 'cs_ai'
  | 'med_bio'
  | 'biz_econ'
  | 'eng_sci'
  | 'hum_soc'
  | 'edu'
  | 'art_design'
  | 'general';

function resolveMajorTrack(targetMajor?: string): { key: MajorTrackKey; label: string } {
  const norm = (targetMajor || '').toLowerCase();
  if (/컴퓨터|소프트웨어|sw|it|인공지능|ai|데이터|코딩|정보|전자/.test(norm)) {
    return { key: 'cs_ai', label: targetMajor || '컴퓨터·IT·인공지능' };
  }
  if (/의예|의학|치의|한의|약학|간호|바이오|생명|보건|수의/.test(norm)) {
    return { key: 'med_bio', label: targetMajor || '의약학·바이오·보건' };
  }
  if (/경영|경제|금융|회계|무역|통상|마케팅/.test(norm)) {
    return { key: 'biz_econ', label: targetMajor || '경영·경제·금융' };
  }
  if (/공학|기계|화학|물리|신소재|건축|토목|자연|수학|반도체|항공|우주/.test(norm)) {
    return { key: 'eng_sci', label: targetMajor || '자연과학·공학' };
  }
  if (/교육|사범|교대|초등|유아|교사/.test(norm)) {
    return { key: 'edu', label: targetMajor || '교육·사범' };
  }
  if (/예체능|디자인|미술|음악|체육|미디어|영상|연극|영화/.test(norm)) {
    return { key: 'art_design', label: targetMajor || '예체능·디자인' };
  }
  if (/인문|사회|법|행정|정치|외교|심리|언론|국문|영문|사학/.test(norm)) {
    return { key: 'hum_soc', label: targetMajor || '인문·사회·법행정' };
  }
  return { key: 'general', label: targetMajor || '자유전공·전체 계열' };
}

/** 관심 진로(계열)별 실제 주요 대학 + 대표 학과 + 참고 내신 컷 DB */
const MAJOR_UNIVERSITY_DB: Record<MajorTrackKey, UniversityCutItem[]> = {
  cs_ai: [
    { name: '서울대', dept: '컴퓨터공학부', cut: 1.2 },
    { name: 'KAIST', dept: '전산학부', cut: 1.3 },
    { name: '연세대', dept: '컴퓨터과학과', cut: 1.4 },
    { name: '고려대', dept: '컴퓨터학과', cut: 1.45 },
    { name: '포스텍', dept: '컴퓨터공학과', cut: 1.4 },
    { name: '한양대', dept: '컴퓨터소프트웨어', cut: 1.7 },
    { name: '성균관대', dept: '소프트웨어학과', cut: 1.75 },
    { name: '서강대', dept: '컴퓨터공학과', cut: 1.8 },
    { name: '중앙대', dept: '소프트웨어학부', cut: 1.95 },
    { name: '경희대', dept: '소프트웨어융합', cut: 2.05 },
    { name: '서울시립대', dept: '컴퓨터과학부', cut: 2.1 },
    { name: '건국대', dept: '컴퓨터공학부', cut: 2.2 },
    { name: '동국대', dept: '컴퓨터·AI학부', cut: 2.3 },
    { name: '홍익대', dept: '컴퓨터공학과', cut: 2.35 },
    { name: '부산대', dept: '정보컴퓨터공학', cut: 2.45 },
    { name: '경북대', dept: '컴퓨터학부', cut: 2.5 },
    { name: '숭실대', dept: 'AI융합/소프트웨어', cut: 2.55 },
    { name: '국민대', dept: '소프트웨어학부', cut: 2.6 },
    { name: '세종대', dept: '컴퓨터공학과', cut: 2.65 },
    { name: '아주대', dept: '소프트웨어학과', cut: 2.7 },
    { name: '인하대', dept: '컴퓨터공학과', cut: 2.75 },
    { name: '단국대(죽전)', dept: '소프트웨어학과', cut: 2.8 },
    { name: '광운대', dept: '소프트웨어학부', cut: 2.95 },
    { name: '서울과기대', dept: '컴퓨터공학과', cut: 2.9 },
    { name: '가천대', dept: 'AI·소프트웨어', cut: 3.15 },
    { name: '명지대', dept: '컴퓨터공학과', cut: 3.25 },
    { name: '상명대', dept: '컴퓨터과학전공', cut: 3.35 },
    { name: '인천대', dept: '컴퓨터공학부', cut: 3.45 },
    { name: '경기대', dept: '컴퓨터공학부', cut: 3.6 },
    { name: '한성대', dept: 'IT공과대학', cut: 3.85 },
    { name: '서경대', dept: '소프트웨어학과', cut: 4.0 },
    { name: '수원대', dept: '데이터과학/컴공', cut: 4.4 },
    { name: '강남대', dept: '소프트웨어응용', cut: 4.65 },
    { name: '동아대', dept: '컴퓨터공학과', cut: 4.8 },
    { name: '한남대', dept: '컴퓨터공학과', cut: 5.2 },
    { name: '호서대', dept: 'AI·SW학부', cut: 5.7 },
  ],
  med_bio: [
    { name: '서울대', dept: '의예과', cut: 1.05 },
    { name: '연세대', dept: '의예/치의예', cut: 1.1 },
    { name: '가톨릭대', dept: '의예과', cut: 1.15 },
    { name: '성균관대', dept: '의예/약학', cut: 1.2 },
    { name: '고려대', dept: '의과대학', cut: 1.2 },
    { name: '중앙대', dept: '약학부', cut: 1.4 },
    { name: '경희대', dept: '한의예/약학', cut: 1.45 },
    { name: '서울대', dept: '생명과학부', cut: 1.4 },
    { name: '연세대', dept: '생명공학과', cut: 1.6 },
    { name: '고려대', dept: '생명과학부', cut: 1.65 },
    { name: '성균관대', dept: '생명과학/바이오', cut: 1.85 },
    { name: '건국대', dept: '수의예/생명과학', cut: 1.95 },
    { name: '중앙대', dept: '간호/생명과학', cut: 2.05 },
    { name: '경희대', dept: '간호/생물학과', cut: 2.15 },
    { name: '이화여대', dept: '간호/생명과학', cut: 2.1 },
    { name: '동국대', dept: '바이오시스템', cut: 2.4 },
    { name: '부산대', dept: '간호/생명과학', cut: 2.45 },
    { name: '아주대', dept: '간호/생명과학', cut: 2.6 },
    { name: '인하대', dept: '생명공학과', cut: 2.75 },
    { name: '가톨릭대', dept: '간호/생명공학', cut: 2.8 },
    { name: '가천대', dept: '간호/바이오나노', cut: 2.95 },
    { name: '단국대', dept: '생명과학부', cut: 3.1 },
    { name: '충남대', dept: '생명시스템과학', cut: 3.2 },
    { name: '전남대', dept: '간호/생명과학', cut: 3.25 },
    { name: '삼육대', dept: '간호/보건관리', cut: 3.4 },
    { name: '인천대', dept: '생명공학부', cut: 3.5 },
    { name: '충북대', dept: '생명과학부', cut: 3.7 },
    { name: '강원대', dept: '바이오산업공학', cut: 4.1 },
    { name: '동아대', dept: '건강관리/생명', cut: 4.7 },
    { name: '백석대', dept: '보건학부', cut: 5.5 },
  ],
  biz_econ: [
    { name: '서울대', dept: '경영/경제학부', cut: 1.2 },
    { name: '연세대', dept: '경영/경제학부', cut: 1.4 },
    { name: '고려대', dept: '경영/경제학과', cut: 1.45 },
    { name: '서강대', dept: '경영/경제학부', cut: 1.75 },
    { name: '성균관대', dept: '글로벌경영/경제', cut: 1.8 },
    { name: '한양대', dept: '경영/파이낸스', cut: 1.8 },
    { name: '이화여대', dept: '경영학부', cut: 1.95 },
    { name: '중앙대', dept: '경영경제대학', cut: 2.0 },
    { name: '경희대', dept: '경영/회계세무', cut: 2.1 },
    { name: '서울시립대', dept: '경영/세무학과', cut: 2.15 },
    { name: '한국외대', dept: '경영/국제통상', cut: 2.2 },
    { name: '건국대', dept: '경영/경제학과', cut: 2.25 },
    { name: '동국대', dept: '경영/회계학과', cut: 2.35 },
    { name: '홍익대', dept: '경영학부', cut: 2.4 },
    { name: '숙명여대', dept: '경영학부', cut: 2.45 },
    { name: '부산대', dept: '경영/경제학부', cut: 2.55 },
    { name: '국민대', dept: '경영학부', cut: 2.65 },
    { name: '숭실대', dept: '경영/금융학부', cut: 2.7 },
    { name: '세종대', dept: '경영학부', cut: 2.75 },
    { name: '인하대', dept: '경영/국제통상', cut: 2.85 },
    { name: '아주대', dept: '경영/금융공학', cut: 2.85 },
    { name: '단국대(죽전)', dept: '경영학부', cut: 2.9 },
    { name: '광운대', dept: '경영학부', cut: 3.15 },
    { name: '명지대', dept: '경영학과', cut: 3.25 },
    { name: '가천대', dept: '경영학부', cut: 3.4 },
    { name: '인천대', dept: '경영/무역학부', cut: 3.5 },
    { name: '경기대', dept: '경영학부', cut: 3.65 },
    { name: '한성대', dept: '사회과학부', cut: 3.85 },
    { name: '수원대', dept: '경영학부', cut: 4.45 },
    { name: '동아대', dept: '경영학과', cut: 4.8 },
    { name: '한남대', dept: '경영학과', cut: 5.2 },
  ],
  eng_sci: [
    { name: '서울대', dept: '기계/전기정보/화생공', cut: 1.25 },
    { name: 'KAIST', dept: '자연·공학계열', cut: 1.3 },
    { name: '포스텍', dept: '무은재학부(이공)', cut: 1.4 },
    { name: '연세대', dept: '전기전자/기계공학', cut: 1.45 },
    { name: '고려대', dept: '전기전자/반도체', cut: 1.5 },
    { name: '한양대', dept: '융합전자/기계공학', cut: 1.75 },
    { name: '성균관대', dept: '반도체/공학계열', cut: 1.8 },
    { name: '서강대', dept: '전자/화공생명', cut: 1.85 },
    { name: '중앙대', dept: '전자전기/기계공학', cut: 2.05 },
    { name: '경희대', dept: '전자/기계공학과', cut: 2.15 },
    { name: '서울시립대', dept: '전자전기/화학공학', cut: 2.2 },
    { name: '건국대', dept: '전기전자/기계항공', cut: 2.3 },
    { name: '동국대', dept: '전자전기/화공생물', cut: 2.4 },
    { name: '홍익대', dept: '전자전기/기계시스템', cut: 2.45 },
    { name: '부산대', dept: '기계/전기전자공학', cut: 2.5 },
    { name: '경북대', dept: '전자공학부', cut: 2.55 },
    { name: '국민대', dept: '자동차/전자공학', cut: 2.65 },
    { name: '인하대', dept: '기계/항공우주공학', cut: 2.75 },
    { name: '아주대', dept: '전자/기계공학과', cut: 2.8 },
    { name: '서울과기대', dept: '기계시스템/전기정보', cut: 2.85 },
    { name: '광운대', dept: '전자공학과', cut: 3.05 },
    { name: '충남대', dept: '기계/전자공학과', cut: 3.15 },
    { name: '가천대', dept: '배터리/반도체공학', cut: 3.35 },
    { name: '인천대', dept: '기계/전기공학과', cut: 3.55 },
    { name: '경기대', dept: '전자/신소재공학', cut: 3.7 },
    { name: '강원대', dept: '기계/전기전자', cut: 4.15 },
    { name: '수원대', dept: '기계/전자공학과', cut: 4.5 },
    { name: '영남대', dept: '기계/화학공학부', cut: 4.85 },
  ],
  edu: [
    { name: '서울대', dept: '사범대학', cut: 1.3 },
    { name: '연세대', dept: '교육학부', cut: 1.55 },
    { name: '고려대', dept: '사범대학', cut: 1.6 },
    { name: '서울교대', dept: '초등교육과', cut: 1.8 },
    { name: '한국교원대', dept: '초등/중등교육', cut: 1.85 },
    { name: '이화여대', dept: '사범대학', cut: 1.9 },
    { name: '성균관대', dept: '사범대학', cut: 1.9 },
    { name: '한양대', dept: '사범대학', cut: 1.95 },
    { name: '경인교대', dept: '초등교육과', cut: 2.15 },
    { name: '중앙대', dept: '사범대학', cut: 2.15 },
    { name: '건국대', dept: '사범대학', cut: 2.25 },
    { name: '부산교대', dept: '초등교육과', cut: 2.35 },
    { name: '동국대', dept: '사범대학', cut: 2.4 },
    { name: '한국외대', dept: '사범대학', cut: 2.4 },
    { name: '대구교대', dept: '초등교육과', cut: 2.5 },
    { name: '부산대', dept: '사범대학', cut: 2.55 },
    { name: '경북대', dept: '사범대학', cut: 2.6 },
    { name: '홍익대', dept: '사범대학', cut: 2.65 },
    { name: '단국대', dept: '사범대학', cut: 2.95 },
    { name: '상명대', dept: '사범대학', cut: 3.15 },
    { name: '충남대', dept: '사범대학', cut: 3.1 },
    { name: '인천대', dept: '사범대학', cut: 3.35 },
    { name: '가천대', dept: '유아교육과', cut: 3.55 },
    { name: '충북대', dept: '사범대학', cut: 3.65 },
    { name: '강원대', dept: '사범대학', cut: 4.05 },
  ],
  art_design: [
    { name: '서울대', dept: '디자인/미대(비실기)', cut: 1.4 },
    { name: '연세대', dept: '언론홍보영상학부', cut: 1.5 },
    { name: '고려대', dept: '미디어학부', cut: 1.55 },
    { name: '성균관대', dept: '글로벌융합/영상', cut: 1.85 },
    { name: '한양대', dept: '미디어커뮤니케이션', cut: 1.9 },
    { name: '중앙대', dept: '미디어/공연영상', cut: 2.05 },
    { name: '경희대', dept: '미디어학과', cut: 2.15 },
    { name: '홍익대', dept: '미술/디자인(비실기)', cut: 2.25 },
    { name: '건국대', dept: '미디어커뮤니케이션', cut: 2.3 },
    { name: '동국대', dept: '영화영상/미디어', cut: 2.4 },
    { name: '국민대', dept: '조형/미디어전공', cut: 2.65 },
    { name: '세종대', dept: '미디어/디자인', cut: 2.8 },
    { name: '단국대', dept: '커뮤니케이션학부', cut: 2.95 },
    { name: '광운대', dept: '미디어커뮤니케이션', cut: 3.1 },
    { name: '상명대', dept: '콘텐츠/디자인', cut: 3.35 },
    { name: '가천대', dept: '미디어커뮤니케이션', cut: 3.45 },
    { name: '경기대', dept: '미디어영상학과', cut: 3.7 },
    { name: '한성대', dept: 'ICT디자인학부', cut: 3.9 },
    { name: '서경대', dept: '디자인/공연예술', cut: 4.1 },
    { name: '용인대', dept: '문화콘텐츠/체육', cut: 4.7 },
  ],
  hum_soc: [
    { name: '서울대', dept: '인문/사회과학대학', cut: 1.25 },
    { name: '연세대', dept: '정치외교/심리/행정', cut: 1.45 },
    { name: '고려대', dept: '정치외교/행정/심리', cut: 1.5 },
    { name: '서강대', dept: '사회과학/인문계', cut: 1.85 },
    { name: '성균관대', dept: '글로벌리더/사회과학', cut: 1.85 },
    { name: '한양대', dept: '정책/행정/사회학', cut: 1.85 },
    { name: '이화여대', dept: '사회과학/인문계열', cut: 1.95 },
    { name: '중앙대', dept: '공공인재/심리/사회', cut: 2.05 },
    { name: '경희대', dept: '정치외교/행정학과', cut: 2.15 },
    { name: '서울시립대', dept: '도시행정/행정학과', cut: 2.2 },
    { name: '한국외대', dept: 'LD/LT/어문계열', cut: 2.25 },
    { name: '건국대', dept: '행정/정치외교학과', cut: 2.3 },
    { name: '동국대', dept: '경찰행정/법학과', cut: 2.35 },
    { name: '숙명여대', dept: '법학/행정/심리', cut: 2.45 },
    { name: '부산대', dept: '행정/심리/사회학', cut: 2.6 },
    { name: '국민대', dept: '법학/행정학과', cut: 2.7 },
    { name: '숭실대', dept: '법학/행정학부', cut: 2.75 },
    { name: '단국대(죽전)', dept: '법학/행정학과', cut: 2.9 },
    { name: '명지대', dept: '법학/행정학과', cut: 3.2 },
    { name: '가톨릭대', dept: '심리/사회복지학', cut: 3.25 },
    { name: '가천대', dept: '경찰행정/법학과', cut: 3.45 },
    { name: '인천대', dept: '행정/법학부', cut: 3.55 },
    { name: '경기대', dept: '경찰행정/사회복지', cut: 3.65 },
    { name: '한성대', dept: '인문·사회과학부', cut: 3.9 },
    { name: '강원대', dept: '행정/사회과학대', cut: 4.2 },
    { name: '수원대', dept: '법행정/인문대', cut: 4.5 },
    { name: '동아대', dept: '경찰/행정학과', cut: 4.85 },
    { name: '한남대', dept: '경찰/행정학과', cut: 5.25 },
  ],
  general: [
    { name: '서울대', dept: '자유전공학부', cut: 1.25 },
    { name: '연세대', dept: '언더우드/자유전공', cut: 1.45 },
    { name: '고려대', dept: '자유전공학부', cut: 1.5 },
    { name: '서강대', dept: '지식융합/자유전공', cut: 1.85 },
    { name: '성균관대', dept: '자유전공계열', cut: 1.85 },
    { name: '한양대', dept: '인터칼리지학부', cut: 1.85 },
    { name: '중앙대', dept: '창의ICT/자유전공', cut: 2.05 },
    { name: '경희대', dept: '자율전공학부', cut: 2.15 },
    { name: '서울시립대', dept: '자유전공학부', cut: 2.2 },
    { name: '한국외대', dept: '자유전공학부', cut: 2.25 },
    { name: '건국대', dept: 'KU자유전공학부', cut: 2.3 },
    { name: '동국대', dept: '열린전공학부', cut: 2.4 },
    { name: '홍익대', dept: '캠퍼스자율전공', cut: 2.45 },
    { name: '부산대', dept: '자유전공학부', cut: 2.55 },
    { name: '국민대', dept: '자유전공/미래융합', cut: 2.7 },
    { name: '숭실대', dept: '자유전공학부', cut: 2.75 },
    { name: '세종대', dept: '자유전공학부', cut: 2.8 },
    { name: '아주대', dept: '자유전공학부', cut: 2.85 },
    { name: '인하대', dept: '자유전공융합학부', cut: 2.9 },
    { name: '광운대', dept: '자율전공학부', cut: 3.15 },
    { name: '명지대', dept: '자율전공학부', cut: 3.25 },
    { name: '가천대', dept: '자유전공학부', cut: 3.45 },
    { name: '인천대', dept: '자유전공학부', cut: 3.55 },
    { name: '경기대', dept: '자유전공학부', cut: 3.65 },
    { name: '한성대', dept: '상상력인재학부', cut: 3.85 },
    { name: '강원대', dept: '자유전공학부', cut: 4.15 },
    { name: '수원대', dept: '자유전공학부', cut: 4.5 },
    { name: '동아대', dept: '자유전공학부', cut: 4.85 },
    { name: '한남대', dept: '자유전공학부', cut: 5.2 },
  ],
};

interface UniversityMatchResult {
  reach: UniversityCutItem[];
  fit: UniversityCutItem[];
  safe: UniversityCutItem[];
}

/** 내 관심 진로 + 선택 전형(교과·종합·농어촌·지역인재·기회균형)을 반영해 소신/적정/안정 대학 산출 */
function getMatchedUniversities(
  avg: number,
  trackKey: MajorTrackKey,
  admissionType: AdmissionType
): UniversityMatchResult {
  const rawPool = MAJOR_UNIVERSITY_DB[trackKey] || MAJOR_UNIVERSITY_DB.general;

  // 지역인재 전형은 비수도권 대학만 대상 (부족할 경우 거점·지방대 풀로 보강)
  let basePool = rawPool;
  if (admissionType === 'regional') {
    const nonCapital = rawPool.filter((u) => NON_CAPITAL_UNIS.has(u.name));
    const existingNames = new Set(nonCapital.map((u) => u.name));
    const extras = REGIONAL_FALLBACK_UNIS.filter((u) => !existingNames.has(u.name));
    basePool = [...nonCapital, ...extras];
  }

  // 전형별 보정 컷라인 적용
  const pool = basePool.map((u) => ({
    ...u,
    cut: getAdjustedCut(u.cut, admissionType),
  }));

  const reach = pool
    .filter((u) => {
      const diff = avg - u.cut;
      return diff > 0.2 && diff <= 0.65;
    })
    .slice(0, 6);

  const fit = pool
    .filter((u) => {
      const diff = avg - u.cut;
      return diff >= -0.2 && diff <= 0.2;
    })
    .slice(0, 6);

  const safe = pool
    .filter((u) => {
      const diff = avg - u.cut;
      return diff < -0.2 && diff >= -1.15;
    })
    .slice(0, 6);

  const finalSafe =
    safe.length > 0 ? safe : pool.filter((u) => u.cut >= avg).slice(0, 5);
  const finalFit =
    fit.length > 0
      ? fit
      : [...pool].sort((a, b) => Math.abs(a.cut - avg) - Math.abs(b.cut - avg)).slice(0, 5);

  return {
    reach,
    fit: finalFit,
    safe: finalSafe,
  };
}

interface StudyToolsPanelProps {
  targetMajor?: string;
  onNavigateMajorBoard?: () => void;
}

export const StudyToolsPanel: React.FC<StudyToolsPanelProps> = ({
  targetMajor,
  onNavigateMajorBoard,
}) => {
  const majorTrack = useMemo(() => resolveMajorTrack(targetMajor), [targetMajor]);
  const [toolTab, setToolTab] = useState<'grade' | 'timer'>('grade');
  const [admissionType, setAdmissionType] = useState<AdmissionType>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(ADMISSION_STORAGE_KEY) as AdmissionType | null;
        if (saved && ADMISSION_TRACKS.some((t) => t.key === saved)) return saved;
      }
    } catch {}
    return 'gyogwa';
  });

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ADMISSION_STORAGE_KEY, admissionType);
      }
    } catch {}
  }, [admissionType]);

  const activeAdmission = useMemo(
    () => ADMISSION_TRACKS.find((t) => t.key === admissionType) || ADMISSION_TRACKS[0],
    [admissionType]
  );

  // ===== 1. 학기별 내신 등급 계산기 + 목표 시뮬레이터 상태 =====
  const [activeSemester, setActiveSemester] = useState<SemesterKey>('1-1');
  const [semesterMap, setSemesterMap] = useState<SemesterGradesMap>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const savedV2 = localStorage.getItem(SEMESTER_STORAGE_KEY);
        if (savedV2) {
          const parsed = JSON.parse(savedV2) as Partial<SemesterGradesMap>;
          const merged = createDefaultSemesterMap();
          for (const key of SEMESTER_KEYS) {
            const arr = parsed[key];
            if (Array.isArray(arr)) {
              merged[key] = arr.length > 0 ? ensureRequiredSubjects(arr) : [];
            }
          }
          if (merged['1-1'].length === 0) merged['1-1'] = ensureRequiredSubjects([]);
          return merged;
        }
        // 기존 단일 학기 저장 데이터(v1)가 있으면 1-1로 자동 마이그레이션
        const savedV1 = localStorage.getItem(STORAGE_KEY);
        if (savedV1) {
          const parsedV1 = JSON.parse(savedV1);
          if (Array.isArray(parsedV1) && parsedV1.length > 0) {
            return createDefaultSemesterMap(ensureRequiredSubjects(parsedV1));
          }
        }
      }
    } catch {}
    return createDefaultSemesterMap();
  });

  const [targetGpaText, setTargetGpaText] = useState<string>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(TARGET_GPA_STORAGE_KEY);
        if (saved) return saved;
      }
    } catch {}
    return '2.0';
  });

  const [newName, setNewName] = useState('');
  const [newGradeType, setNewGradeType] = useState<'rank' | 'career'>('rank');
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SEMESTER_STORAGE_KEY, JSON.stringify(semesterMap));
      }
    } catch {}
  }, [semesterMap]);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TARGET_GPA_STORAGE_KEY, targetGpaText);
      }
    } catch {}
  }, [targetGpaText]);

  const subjects = semesterMap[activeSemester] || [];

  const gradeStats = useMemo(() => {
    // 누적 전체/주요과목 + 진로선택(A/B/C) + 학기별 추이 산출
    let cumTotalCredits = 0;
    let cumTotalWeighted = 0;
    let cumCoreCredits = 0;
    let cumCoreWeighted = 0;
    let careerA = 0;
    let careerB = 0;
    let careerC = 0;

    const semesterTrend: { key: SemesterKey; avg: number; credits: number }[] = [];

    for (const semKey of SEMESTER_KEYS) {
      const list = semesterMap[semKey] || [];
      if (list.length === 0) continue;

      let semCredits = 0;
      let semWeighted = 0;
      for (const s of list) {
        if (s.gradeType === 'career') {
          if (s.achievement === 'B') careerB += 1;
          else if (s.achievement === 'C') careerC += 1;
          else careerA += 1;
          continue;
        }
        const c = Math.max(1, s.credits);
        const g = Math.min(9, Math.max(1, s.grade));
        semCredits += c;
        semWeighted += c * g;
        cumTotalCredits += c;
        cumTotalWeighted += c * g;
        if (s.isCore) {
          cumCoreCredits += c;
          cumCoreWeighted += c * g;
        }
      }
      if (semCredits > 0) {
        semesterTrend.push({
          key: semKey,
          avg: Number((semWeighted / semCredits).toFixed(2)),
          credits: semCredits,
        });
      }
    }

    // 현재 선택 학기 통계
    let curCredits = 0;
    let curWeighted = 0;
    for (const s of subjects) {
      if (s.gradeType === 'career') continue;
      const c = Math.max(1, s.credits);
      const g = Math.min(9, Math.max(1, s.grade));
      curCredits += c;
      curWeighted += c * g;
    }

    const totalNum = cumTotalCredits > 0 ? cumTotalWeighted / cumTotalCredits : 0;
    const coreNum = cumCoreCredits > 0 ? cumCoreWeighted / cumCoreCredits : totalNum;
    const basisAvg = coreNum || totalNum;
    const curSemNum = curCredits > 0 ? curWeighted / curCredits : 0;

    // 추이 비교 (최근 학기 vs 직전 학기)
    let trendDiff: number | null = null;
    if (semesterTrend.length >= 2) {
      const prevSem = semesterTrend[semesterTrend.length - 2].avg;
      const lastSem = semesterTrend[semesterTrend.length - 1].avg;
      // 등급은 숫자가 작을수록 상승! (prevSem - lastSem > 0 이면 상승)
      trendDiff = Number((prevSem - lastSem).toFixed(2));
    }

    // 목표 내신 시뮬레이터 (다음 학기 18단위 기준 필요 평균 등급 계산)
    const parsedTarget = parseFloat(targetGpaText);
    const targetValid = !Number.isNaN(parsedTarget) && parsedTarget >= 1.0 && parsedTarget <= 9.0;
    let goalSim: {
      status: 'achieved' | 'possible' | 'hard' | 'invalid';
      requiredNext?: number;
      bestPossible?: number;
      targetNum?: number;
    } = { status: 'invalid' };

    if (targetValid && cumTotalCredits > 0) {
      const nextSemCredits = 18;
      if (basisAvg <= parsedTarget) {
        goalSim = { status: 'achieved', targetNum: parsedTarget };
      } else {
        // (현재가중합 + nextAvg * 18) / (현재단위 + 18) = target
        const needed =
          (parsedTarget * (cumTotalCredits + nextSemCredits) - cumTotalWeighted) / nextSemCredits;
        if (needed >= 1.0 && needed <= 9.0) {
          goalSim = {
            status: 'possible',
            requiredNext: Number(needed.toFixed(2)),
            targetNum: parsedTarget,
          };
        } else {
          const bestNext = (cumTotalWeighted + 1.0 * nextSemCredits) / (cumTotalCredits + nextSemCredits);
          goalSim = {
            status: 'hard',
            bestPossible: Number(bestNext.toFixed(2)),
            targetNum: parsedTarget,
          };
        }
      }
    }

    return {
      totalAvg: cumTotalCredits > 0 ? totalNum.toFixed(2) : '-',
      coreAvg: cumCoreCredits > 0 ? coreNum.toFixed(2) : '-',
      curSemAvg: curCredits > 0 ? curSemNum.toFixed(2) : '-',
      curSemCredits: curCredits,
      cumTotalCredits,
      recordedCount: semesterTrend.length,
      semesterTrend,
      trendDiff,
      careerCounts: { A: careerA, B: careerB, C: careerC, total: careerA + careerB + careerC },
      goalSim,
      matched:
        cumTotalCredits > 0
          ? getMatchedUniversities(basisAvg, majorTrack.key, admissionType)
          : null,
    };
  }, [semesterMap, subjects, majorTrack.key, admissionType, targetGpaText]);

  const updateSubject = (id: string, patch: Partial<SubjectGradeItem>) => {
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]: (prev[activeSemester] || []).map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    }));
  };

  const removeSubject = (id: string) => {
    // 기본 필수 과목(국어·수학·영어·사회/한국사·과학)은 삭제 불가
    if (REQUIRED_SUBJECT_IDS.has(id)) return;
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]: (prev[activeSemester] || []).filter((s) => s.id !== id),
    }));
  };

  const handleInitSemester = (semKey: SemesterKey) => {
    setSemesterMap((prev) => ({
      ...prev,
      [semKey]: DEFAULT_SUBJECTS.map((s) => ({ ...s })),
    }));
  };

  const handleAddSubject = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]: [
        ...(prev[activeSemester] || []),
        {
          id: `sub-${Date.now()}`,
          name: trimmed,
          credits: 3,
          grade: 2,
          isCore: newGradeType === 'rank',
          gradeType: newGradeType,
          achievement: newGradeType === 'career' ? 'A' : undefined,
        },
      ],
    }));
    setNewName('');
    setNewGradeType('rank');
    setIsAdding(false);
  };

  const handleResetSemester = () => {
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]:
        activeSemester === '1-1' ? DEFAULT_SUBJECTS.map((s) => ({ ...s })) : [],
    }));
  };

  const handleOpenAdiga = () => {
    Linking.openURL('https://www.adiga.kr').catch(() => {});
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
          {/* 1) 누적 내신 산출 결과 요약 카드 */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>
                누적 전체 ({gradeStats.recordedCount}학기)
              </Text>
              <Text style={styles.summaryBig}>
                {gradeStats.totalAvg}
                <Text style={styles.summaryUnit}> 등급</Text>
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>누적 국영수사과</Text>
              <Text style={[styles.summaryBig, { color: COLORS.accent }]}>
                {gradeStats.coreAvg}
                <Text style={styles.summaryUnit}> 등급</Text>
              </Text>
            </View>
          </View>

          {gradeStats.careerCounts.total > 0 && (
            <View style={styles.careerSummaryBar}>
              <Ionicons name="ribbon-outline" size={14} color={COLORS.ink} />
              <Text style={styles.careerSummaryText}>
                진로선택과목 성취도: A {gradeStats.careerCounts.A} · B {gradeStats.careerCounts.B} · C{' '}
                {gradeStats.careerCounts.C} (석차등급 평균에서 자동 제외)
              </Text>
            </View>
          )}

          {/* 2) 학기별 내신 추이 미니 그래프 */}
          {gradeStats.semesterTrend.length > 0 && (
            <View style={styles.trendCard}>
              <View style={styles.guideHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="trending-up-outline" size={16} color={COLORS.ink} />
                  <Text style={styles.guideTitle}>학기별 성적 추이</Text>
                </View>
                {gradeStats.trendDiff !== null ? (
                  <View
                    style={[
                      styles.trendBadge,
                      gradeStats.trendDiff > 0
                        ? { backgroundColor: '#dcfce7' }
                        : gradeStats.trendDiff < 0
                        ? { backgroundColor: '#fee2e2' }
                        : { backgroundColor: COLORS.sageCard },
                    ]}
                  >
                    <Text
                      style={[
                        styles.trendBadgeText,
                        gradeStats.trendDiff > 0
                          ? { color: '#15803d' }
                          : gradeStats.trendDiff < 0
                          ? { color: '#b91c1c' }
                          : { color: COLORS.muted },
                      ]}
                    >
                      {gradeStats.trendDiff > 0
                        ? `▲ ${gradeStats.trendDiff.toFixed(2)} 상승`
                        : gradeStats.trendDiff < 0
                        ? `▼ ${Math.abs(gradeStats.trendDiff).toFixed(2)} 하락`
                        : '유지 중'}
                    </Text>
                  </View>
                ) : (
                  <Text style={{ fontSize: 11, color: COLORS.muted, fontWeight: '600' }}>
                    2학기 이상 입력 시 추이 비교
                  </Text>
                )}
              </View>

              <View style={styles.trendBarGrid}>
                {SEMESTER_KEYS.map((semKey) => {
                  const found = gradeStats.semesterTrend.find((t) => t.key === semKey);
                  // 1등급일수록 막대가 높게(100%), 9등급일수록 낮게(16%)
                  const heightPct = found
                    ? Math.max(18, Math.min(100, ((9.5 - found.avg) / 8.5) * 100))
                    : 8;
                  const isActive = activeSemester === semKey;
                  return (
                    <TouchableOpacity
                      key={`bar-${semKey}`}
                      style={styles.trendBarCol}
                      onPress={() => setActiveSemester(semKey)}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.trendValText,
                          !found && { color: COLORS.muted, fontWeight: '500' },
                          isActive && found && { color: COLORS.accent },
                        ]}
                      >
                        {found ? found.avg.toFixed(2) : '-'}
                      </Text>
                      <View style={styles.trendBarTrack}>
                        <View
                          style={[
                            styles.trendBarFill,
                            {
                              height: `${heightPct}%`,
                              backgroundColor: !found
                                ? COLORS.border
                                : isActive
                                ? COLORS.accent
                                : COLORS.ink,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.trendSemLabel,
                          isActive && { color: COLORS.ink, fontWeight: '800' },
                        ]}
                      >
                        {semKey}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 3) 목표 내신 시뮬레이터 */}
          <View style={styles.simCard}>
            <View style={styles.simTopRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="flag-outline" size={15} color={COLORS.accent} />
                <Text style={styles.guideTitle}>목표 내신 시뮬레이터</Text>
              </View>
              <View style={styles.simInputWrap}>
                <Text style={styles.simInputLabel}>목표</Text>
                <TextInput
                  style={styles.simInput}
                  value={targetGpaText}
                  keyboardType="decimal-pad"
                  maxLength={4}
                  selectTextOnFocus
                  onChangeText={(txt) => {
                    const cleaned = txt.replace(/[^0-9.]/g, '');
                    setTargetGpaText(cleaned);
                  }}
                />
                <Text style={styles.simInputLabel}>등급</Text>
              </View>
            </View>

            <View style={styles.simResultBox}>
              {gradeStats.goalSim.status === 'achieved' && (
                <Text style={styles.simResultText}>
                  이미 목표 내신({gradeStats.goalSim.targetNum?.toFixed(2)}등급)을 달성했어요! 현재 페이스를 유지해 보세요.
                </Text>
              )}
              {gradeStats.goalSim.status === 'possible' && (
                <Text style={styles.simResultText}>
                  다음 학기(18단위 기준) 평균{' '}
                  <Text style={{ color: COLORS.accent, fontWeight: '900' }}>
                    {gradeStats.goalSim.requiredNext?.toFixed(2)}등급
                  </Text>{' '}
                  이상을 받으면 누적 {gradeStats.goalSim.targetNum?.toFixed(2)}등급을 달성할 수 있어요!
                </Text>
              )}
              {gradeStats.goalSim.status === 'hard' && (
                <Text style={styles.simResultText}>
                  다음 학기 올 1등급을 받아도 예상 누적은{' '}
                  <Text style={{ color: COLORS.accent, fontWeight: '900' }}>
                    {gradeStats.goalSim.bestPossible?.toFixed(2)}등급
                  </Text>
                  이에요. 남은 여러 학기에 걸쳐 단계적으로 끌어올려 보세요!
                </Text>
              )}
              {gradeStats.goalSim.status === 'invalid' && (
                <Text style={styles.simResultText}>
                  1.0 ~ 9.0 사이의 목표 등급을 입력하면 다음 학기 필요 평균을 계산해 드려요.
                </Text>
              )}
            </View>
          </View>

          {/* 4) 내신 등급 기반 1차 가늠 대학 리스트 + 어디가/전공게시판 연결 */}
          {gradeStats.matched && (
            <View style={styles.guideCard}>
              <View style={styles.guideHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Ionicons name="school-outline" size={16} color={COLORS.accent} />
                  <Text style={styles.guideTitle} numberOfLines={1}>
                    누적({gradeStats.coreAvg}) 1차 가늠 대학
                  </Text>
                </View>
                <View style={styles.trackPill}>
                  <Text style={styles.trackPillText} numberOfLines={1}>
                    {majorTrack.label}
                  </Text>
                </View>
              </View>

              {/* 수시 전형 선택 칩 (학생부교과 / 학생부종합 / 농어촌 / 지역인재 / 기회균형) */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.admissionTabRow}
              >
                {ADMISSION_TRACKS.map((track) => {
                  const active = admissionType === track.key;
                  return (
                    <TouchableOpacity
                      key={track.key}
                      style={[styles.admissionChip, active && styles.admissionChipActive]}
                      onPress={() => setAdmissionType(track.key)}
                      activeOpacity={0.78}
                    >
                      <Text
                        style={[
                          styles.admissionChipText,
                          active && styles.admissionChipTextActive,
                        ]}
                      >
                        {track.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.admissionHint}>{activeAdmission.desc}</Text>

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
                        <View key={`safe-${u.name}-${u.dept}`} style={styles.uniChipSafe}>
                          <Text style={styles.uniChipName}>
                            {u.name} {u.dept}
                          </Text>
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
                        <View key={`fit-${u.name}-${u.dept}`} style={styles.uniChipFit}>
                          <Text style={styles.uniChipName}>
                            {u.name} {u.dept}
                          </Text>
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
                        <View key={`reach-${u.name}-${u.dept}`} style={styles.uniChipReach}>
                          <Text style={styles.uniChipName}>
                            {u.name} {u.dept}
                          </Text>
                          <Text style={styles.uniChipCut}>~{u.cut.toFixed(1)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </View>

              {/* 정밀 입결(대교협 어디가) + 전공게시판 바로 질문하기 연결 */}
              <View style={styles.guideActionRow}>
                <TouchableOpacity
                  style={styles.guideActionBtnSecondary}
                  onPress={handleOpenAdiga}
                  activeOpacity={0.78}
                >
                  <Ionicons name="open-outline" size={14} color={COLORS.ink} />
                  <Text style={styles.guideActionBtnSecondaryText}>어디가 공식 입결</Text>
                </TouchableOpacity>
                {onNavigateMajorBoard && (
                  <TouchableOpacity
                    style={styles.guideActionBtnPrimary}
                    onPress={onNavigateMajorBoard}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={14} color="#ffffff" />
                    <Text style={styles.guideActionBtnPrimaryText}>전공게시판 질문하기</Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.guideDisclaimer}>
                * {activeAdmission.label} 기준 1차 가늠용 참고치입니다. 대학별 반영비율·수능 최저·정확한 50%/70% 입결은 대교협 어디가에서 확인하세요.
              </Text>
            </View>
          )}

          {/* 5) 학기 선택 탭 (1-1 ~ 3-1) */}
          <View style={styles.semesterTabRow}>
            {SEMESTER_KEYS.map((semKey) => {
              const active = activeSemester === semKey;
              const hasData = (semesterMap[semKey] || []).length > 0;
              return (
                <TouchableOpacity
                  key={semKey}
                  style={[styles.semesterTabBtn, active && styles.semesterTabBtnActive]}
                  onPress={() => {
                    setActiveSemester(semKey);
                    setIsAdding(false);
                  }}
                  activeOpacity={0.78}
                >
                  <Text
                    style={[
                      styles.semesterTabText,
                      active && styles.semesterTabTextActive,
                    ]}
                  >
                    {semKey}
                  </Text>
                  {hasData && (
                    <View
                      style={[
                        styles.semesterDot,
                        active && { backgroundColor: '#ffffff' },
                      ]}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.sectionMetaRow}>
            <Text style={styles.sectionMetaText}>
              {activeSemester} 학기 · 평균 {gradeStats.curSemAvg} ({subjects.length}과목 ·{' '}
              {gradeStats.curSemCredits}단위)
            </Text>
            <TouchableOpacity onPress={handleResetSemester} activeOpacity={0.7}>
              <Text style={styles.resetLink}>학기 초기화</Text>
            </TouchableOpacity>
          </View>

          {/* 과목별 단위수 & 등급/성취도 입력 카드 */}
          {subjects.length === 0 ? (
            <View style={styles.emptySemCard}>
              <Text style={styles.emptySemText}>
                아직 {activeSemester} 학기 성적이 입력되지 않았어요.
              </Text>
              <TouchableOpacity
                style={styles.initSemBtn}
                onPress={() => handleInitSemester(activeSemester)}
                activeOpacity={0.82}
              >
                <Ionicons name="add-circle-outline" size={16} color="#ffffff" />
                <Text style={styles.initSemBtnText}>
                  {activeSemester} 학기 기본 5과목 불러오기
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {subjects.map((sub) => {
                const isRequired = REQUIRED_SUBJECT_IDS.has(sub.id);
                const isCareer = sub.gradeType === 'career';
                return (
                  <View key={sub.id} style={styles.subjectCard}>
                    <View style={styles.subjectTop}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                        <Text style={styles.subjectName} numberOfLines={1}>
                          {sub.name}
                        </Text>
                        {isRequired ? (
                          <View style={[styles.coreBadge, styles.coreBadgeActive]}>
                            <Text style={[styles.coreBadgeText, styles.coreBadgeTextActive]}>
                              필수·주요
                            </Text>
                          </View>
                        ) : isCareer ? (
                          <View style={[styles.coreBadge, { backgroundColor: '#e0f2fe' }]}>
                            <Text style={[styles.coreBadgeText, { color: '#0369a1' }]}>
                              진로선택
                            </Text>
                          </View>
                        ) : (
                          <TouchableOpacity
                            style={[styles.coreBadge, sub.isCore && styles.coreBadgeActive]}
                            onPress={() => updateSubject(sub.id, { isCore: !sub.isCore })}
                            activeOpacity={0.75}
                          >
                            <Text
                              style={[
                                styles.coreBadgeText,
                                sub.isCore && styles.coreBadgeTextActive,
                              ]}
                            >
                              {sub.isCore ? '주요과목' : '기타'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {!isRequired && (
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

                      {isCareer ? (
                        /* 진로선택과목 성취도 (A / B / C) */
                        <View style={styles.stepperGroup}>
                          <Text style={styles.stepperLabel}>성취도</Text>
                          {(['A', 'B', 'C'] as const).map((level) => {
                            const selected = (sub.achievement || 'A') === level;
                            return (
                              <TouchableOpacity
                                key={level}
                                style={[
                                  styles.achievePill,
                                  selected && styles.achievePillActive,
                                ]}
                                onPress={() => updateSubject(sub.id, { achievement: level })}
                                activeOpacity={0.75}
                              >
                                <Text
                                  style={[
                                    styles.achievePillText,
                                    selected && styles.achievePillTextActive,
                                  ]}
                                >
                                  {level}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ) : (
                        /* 일반선택 석차등급 직접 입력 (1~9등급) */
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
                          <Text
                            style={[styles.unitSuffix, { color: COLORS.accent, fontWeight: '700' }]}
                          >
                            등급
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* 과목 추가 폼 (일반선택 1~9등급 / 진로선택 A·B·C 선택 가능) */}
          {subjects.length > 0 &&
            (isAdding ? (
              <View style={styles.addFormCard}>
                <View style={styles.addTypeRow}>
                  <TouchableOpacity
                    style={[
                      styles.addTypeChip,
                      newGradeType === 'rank' && styles.addTypeChipActive,
                    ]}
                    onPress={() => setNewGradeType('rank')}
                  >
                    <Text
                      style={[
                        styles.addTypeChipText,
                        newGradeType === 'rank' && styles.addTypeChipTextActive,
                      ]}
                    >
                      일반선택 (1~9등급)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.addTypeChip,
                      newGradeType === 'career' && styles.addTypeChipActive,
                    ]}
                    onPress={() => setNewGradeType('career')}
                  >
                    <Text
                      style={[
                        styles.addTypeChipText,
                        newGradeType === 'career' && styles.addTypeChipTextActive,
                      ]}
                    >
                      진로선택 (A/B/C)
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.addFormRow}>
                  <TextInput
                    style={styles.addInput}
                    value={newName}
                    onChangeText={setNewName}
                    placeholder={
                      newGradeType === 'career'
                        ? '진로선택 과목명 (예: 기하, 물리학Ⅱ)'
                        : '과목명 (예: 물리학Ⅰ, 미적분)'
                    }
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
              </View>
            ) : (
              <TouchableOpacity
                style={styles.addSubjectBtn}
                onPress={() => setIsAdding(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="add-circle-outline" size={17} color={COLORS.ink} />
                <Text style={styles.addSubjectBtnText}>
                  {activeSemester} 학기 과목 추가하기 (일반 · 진로선택)
                </Text>
              </TouchableOpacity>
            ))}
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
  trackPill: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    maxWidth: 130,
  },
  trackPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  admissionTabRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  admissionChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  admissionChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  admissionChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  admissionChipTextActive: {
    color: '#ffffff',
  },
  admissionHint: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    lineHeight: 16,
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
  careerSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  careerSummaryText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.ink,
    flex: 1,
  },
  trendCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 12,
  },
  trendBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  trendBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  trendBarGrid: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
  },
  trendBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  trendValText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  trendBarTrack: {
    width: '68%',
    height: 54,
    backgroundColor: COLORS.sageCard,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  trendBarFill: {
    width: '100%',
    borderRadius: 8,
  },
  trendSemLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  simCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  simTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  simInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  simInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  simInput: {
    width: 52,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.accent,
    backgroundColor: '#fff7f5',
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '900',
    color: COLORS.accent,
    paddingVertical: 0,
  },
  simResultBox: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  simResultText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
    lineHeight: 18,
  },
  guideActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  guideActionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    borderRadius: 11,
  },
  guideActionBtnSecondaryText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.ink,
  },
  guideActionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.ink,
    paddingVertical: 10,
    borderRadius: 11,
  },
  guideActionBtnPrimaryText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  semesterTabRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  semesterTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  semesterTabBtnActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  semesterTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  semesterTabTextActive: {
    color: '#ffffff',
    fontWeight: '800',
  },
  semesterDot: {
    width: 5,
    height: 5,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  emptySemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
  },
  emptySemText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  initSemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 11,
  },
  initSemBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  achievePill: {
    width: 30,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievePillActive: {
    backgroundColor: '#0369a1',
    borderColor: '#0369a1',
  },
  achievePillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.muted,
  },
  achievePillTextActive: {
    color: '#ffffff',
  },
  addFormCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 8,
  },
  addTypeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  addTypeChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
  },
  addTypeChipActive: {
    backgroundColor: COLORS.ink,
  },
  addTypeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  addTypeChipTextActive: {
    color: '#ffffff',
  },
});
