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
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { School } from '../types';
import { COLORS } from '../theme/colors';
import { sendBrowserPushNotification } from '../services/pushNotificationService';
import { ElectiveRecommenderPanel } from './ElectiveRecommenderPanel';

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

const SEMESTER_STORAGE_KEY = 'hightime_grade_semesters_v3';
const TARGET_GPA_STORAGE_KEY = 'hightime_target_gpa_v1';
const ADMISSION_STORAGE_KEY = 'hightime_admission_type_v1';

/** 모든 학기를 빈 배열로 초기화 (사용자가 실제 수강 과목을 직접 추가) */
function createEmptySemesterMap(): SemesterGradesMap {
  return {
    '1-1': [],
    '1-2': [],
    '2-1': [],
    '2-2': [],
    '3-1': [],
  };
}

type AdmissionType = 'gyogwa' | 'jonghap' | 'rural' | 'regional' | 'opportunity';

interface AdmissionTrackMeta {
  key: AdmissionType;
  label: string;
  shortLabel: string;
  desc: string;
}

const ADMISSION_TRACKS: AdmissionTrackMeta[] = [
  {
    key: 'gyogwa',
    label: '학생부교과',
    shortLabel: '교과',
    desc: '내신 정량 평가 중심 · 기준 컷 그대로 적용 (수능 최저 확인 필수)',
  },
  {
    key: 'jonghap',
    label: '학생부종합',
    shortLabel: '종합',
    desc: '세특·진로활동 정성 평가 반영 · 교과 대비 약 0.3~0.5등급 완화',
  },
  {
    key: 'rural',
    label: '농어촌',
    shortLabel: '농어촌',
    desc: '정원외 농어촌 특별전형(6년/12년) · 일반 대비 약 0.5~0.8등급 완화',
  },
  {
    key: 'regional',
    label: '지역인재',
    shortLabel: '지역인재',
    desc: '비수도권 고교 출신 지역인재 전형 · 지방 거점·사립대 약 0.4~0.6등급 완화',
  },
  {
    key: 'opportunity',
    label: '기회균형',
    shortLabel: '기회균형',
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
  currentSchool?: School;
  onNavigateMajorBoard?: () => void;
}

export const StudyToolsPanel: React.FC<StudyToolsPanelProps> = ({
  targetMajor,
  currentSchool,
  onNavigateMajorBoard,
}) => {
  const majorTrack = useMemo(() => resolveMajorTrack(targetMajor), [targetMajor]);
  const [toolTab, setToolTab] = useState<'grade' | 'elective' | 'timer'>('grade');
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
        const saved = localStorage.getItem(SEMESTER_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<SemesterGradesMap>;
          const merged = createEmptySemesterMap();
          for (const key of SEMESTER_KEYS) {
            const arr = parsed[key];
            if (Array.isArray(arr)) merged[key] = arr;
          }
          return merged;
        }
      }
    } catch {}
    return createEmptySemesterMap();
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
  const [newGrade, setNewGrade] = useState<number>(2);
  const [newCredits, setNewCredits] = useState<number>(3);
  const [newAchievement, setNewAchievement] = useState<'A' | 'B' | 'C'>('A');
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showUniModal, setShowUniModal] = useState(false);
  const [uniTierTab, setUniTierTab] = useState<'safe' | 'fit' | 'reach'>('fit');

  // 과목 추가 시 빠르게 고를 수 있는 대표 고교 과목 목록
  const QUICK_RANK_SUBJECTS = [
    '국어',
    '수학',
    '영어',
    '한국사',
    '통합사회',
    '통합과학',
    '문학',
    '독서',
    '수학Ⅰ',
    '수학Ⅱ',
    '확률과 통계',
    '미적분',
    '물리학Ⅰ',
    '화학Ⅰ',
    '생명과학Ⅰ',
    '지구과학Ⅰ',
    '사회·문화',
    '생활과 윤리',
  ];
  const QUICK_CAREER_SUBJECTS = [
    '기하',
    '물리학Ⅱ',
    '화학Ⅱ',
    '생명과학Ⅱ',
    '지구과학Ⅱ',
    '경제 수학',
    '심화 국어',
    '영어권 문화',
    '사회문제 탐구',
  ];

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
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]: (prev[activeSemester] || []).filter((s) => s.id !== id),
    }));
  };

  const openAddSubjectSheet = () => {
    setEditingSubjectId(null);
    setNewName('');
    setNewGradeType('rank');
    setNewGrade(2);
    setNewCredits(3);
    setNewAchievement('A');
    setIsAdding(true);
  };

  const openEditSubjectSheet = (sub: SubjectGradeItem) => {
    setEditingSubjectId(sub.id);
    setNewName(sub.name);
    setNewGradeType(sub.gradeType === 'career' ? 'career' : 'rank');
    setNewGrade(sub.grade || 2);
    setNewCredits(sub.credits || 3);
    setNewAchievement(sub.achievement || 'A');
    setIsAdding(true);
  };

  const handleAddSubject = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (editingSubjectId) {
      updateSubject(editingSubjectId, {
        name: trimmed,
        credits: newCredits,
        grade: newGradeType === 'rank' ? newGrade : 1,
        isCore: newGradeType === 'rank',
        gradeType: newGradeType,
        achievement: newGradeType === 'career' ? newAchievement : undefined,
      });
    } else {
      setSemesterMap((prev) => ({
        ...prev,
        [activeSemester]: [
          ...(prev[activeSemester] || []),
          {
            id: `sub-${Date.now()}`,
            name: trimmed,
            credits: newCredits,
            grade: newGradeType === 'rank' ? newGrade : 1,
            isCore: newGradeType === 'rank',
            gradeType: newGradeType,
            achievement: newGradeType === 'career' ? newAchievement : undefined,
          },
        ],
      }));
    }
    setEditingSubjectId(null);
    setNewName('');
    setNewGrade(2);
    setNewCredits(3);
    setNewAchievement('A');
    setNewGradeType('rank');
    setIsAdding(false);
  };

  const handleResetSemester = () => {
    setSemesterMap((prev) => ({
      ...prev,
      [activeSemester]: [],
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

  // 가늠 대학 요약 텍스트 (첫 대표 대학 1개 + 외 N곳)
  const matchedSummary = useMemo(() => {
    if (!gradeStats.matched) return null;
    const all = [
      ...gradeStats.matched.fit,
      ...gradeStats.matched.safe,
      ...gradeStats.matched.reach,
    ];
    if (all.length === 0) return null;
    return all.length > 1 ? `${all[0].name} 외 ${all.length - 1}` : all[0].name;
  }, [gradeStats.matched]);

  return (
    <View style={{ gap: 20 }}>
      {/* 미니멀 3탭 전환 바 (내신 | 선택과목 | 타이머) */}
      <View style={styles.subTabBar}>
        {(
          [
            { key: 'grade', label: '내신' },
            { key: 'elective', label: '선택과목' },
            { key: 'timer', label: '타이머' },
          ] as const
        ).map((tab) => {
          const active = toolTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.subTabItem}
              onPress={() => setToolTab(tab.key)}
              activeOpacity={0.75}
            >
              <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                {tab.label}
              </Text>
              <View style={[styles.subTabLine, active && styles.subTabLineActive]} />
            </TouchableOpacity>
          );
        })}
      </View>

      {toolTab === 'elective' ? (
        <ElectiveRecommenderPanel targetMajor={targetMajor} currentSchool={currentSchool} />
      ) : toolTab === 'grade' ? (
        <View style={{ gap: 18 }}>
          {/* 1) 여백 중심 상단 히어로 (카드 없이 숫자만 깔끔하게) */}
          <View style={styles.heroPlain}>
            <View style={styles.rowBetween}>
              <Text style={styles.heroLabel}>내신 평균</Text>
              {gradeStats.trendDiff !== null && (
                <View
                  style={[
                    styles.trendChip,
                    gradeStats.trendDiff > 0
                      ? { backgroundColor: '#eafaf0' }
                      : gradeStats.trendDiff < 0
                      ? { backgroundColor: '#fef2f2' }
                      : { backgroundColor: COLORS.sageCard },
                  ]}
                >
                  <Text
                    style={[
                      styles.trendChipText,
                      gradeStats.trendDiff > 0
                        ? { color: '#15803d' }
                        : gradeStats.trendDiff < 0
                        ? { color: '#b91c1c' }
                        : { color: COLORS.muted },
                    ]}
                  >
                    {gradeStats.trendDiff > 0
                      ? `▲ ${gradeStats.trendDiff.toFixed(2)}`
                      : gradeStats.trendDiff < 0
                      ? `▼ ${Math.abs(gradeStats.trendDiff).toFixed(2)}`
                      : '유지'}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.heroNumRow}>
              <Text style={styles.heroBigNum}>{gradeStats.coreAvg}</Text>
              <Text style={styles.heroUnit}>등급</Text>
            </View>

            {/* 5개 학기 선택 알약 (누르면 해당 학기로 전환) */}
            <View style={styles.semRow}>
              {SEMESTER_KEYS.map((semKey) => {
                const found = gradeStats.semesterTrend.find((t) => t.key === semKey);
                const active = activeSemester === semKey;
                return (
                  <TouchableOpacity
                    key={semKey}
                    style={[styles.semPill, active && styles.semPillActive]}
                    onPress={() => setActiveSemester(semKey)}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.semPillTitle, active && styles.semPillTitleActive]}>
                      {semKey}
                    </Text>
                    <Text style={[styles.semPillAvg, active && styles.semPillAvgActive]}>
                      {found ? found.avg.toFixed(1) : '-'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 2) 2칸 핵심 요약 카드 (목표 등급 | 가늠 대학 — 탭하면 상세 바텀시트) */}
          <View style={styles.quickGrid}>
            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => setShowGoalModal(true)}
              activeOpacity={0.78}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="flag" size={13} color={COLORS.accent} />
                  <Text style={styles.quickLabel}>목표 등급</Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color={COLORS.muted} />
              </View>
              <Text style={styles.quickValue} numberOfLines={1}>
                {gradeStats.goalSim.status === 'achieved'
                  ? `${targetGpaText} 달성`
                  : `${targetGpaText || '2.0'}등급`}
              </Text>
              {gradeStats.goalSim.status === 'possible' && gradeStats.goalSim.requiredNext ? (
                <Text style={styles.quickSub} numberOfLines={1}>
                  다음 학기 {gradeStats.goalSim.requiredNext.toFixed(1)} 필요
                </Text>
              ) : (
                <Text style={styles.quickSub} numberOfLines={1}>
                  눌러서 목표 설정
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => setShowUniModal(true)}
              activeOpacity={0.78}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="school" size={14} color={COLORS.accent} />
                  <Text style={styles.quickLabel}>가늠 대학</Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color={COLORS.muted} />
              </View>
              <Text style={styles.quickValue} numberOfLines={1}>
                {matchedSummary || '과목 입력'}
              </Text>
              <Text style={styles.quickSub} numberOfLines={1}>
                {activeAdmission.label} 기준
              </Text>
            </TouchableOpacity>
          </View>

          {/* 3) 이번 학기 과목 리스트 (깔끔한 1줄 행 — 탭하면 수정/삭제) */}
          <View style={styles.listCard}>
            <View style={styles.listHeader}>
              <Text style={styles.listTitle}>{activeSemester} 학기</Text>
              <TouchableOpacity
                style={styles.addPillBtn}
                onPress={openAddSubjectSheet}
                activeOpacity={0.8}
              >
                <Ionicons name="add" size={15} color="#ffffff" />
                <Text style={styles.addPillText}>과목 추가</Text>
              </TouchableOpacity>
            </View>

            {subjects.length === 0 ? (
              <TouchableOpacity
                style={styles.emptyBox}
                onPress={openAddSubjectSheet}
                activeOpacity={0.75}
              >
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="add" size={20} color={COLORS.muted} />
                </View>
                <Text style={styles.emptyText}>과목을 추가해 보세요</Text>
              </TouchableOpacity>
            ) : (
              <View>
                {subjects.map((sub, idx) => {
                  const isCareer = sub.gradeType === 'career';
                  return (
                    <TouchableOpacity
                      key={sub.id}
                      style={[
                        styles.subjectRow,
                        idx < subjects.length - 1 && styles.subjectRowDivider,
                      ]}
                      onPress={() => openEditSubjectSheet(sub)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.subjectLeft}>
                        <Text style={styles.subjectName} numberOfLines={1}>
                          {sub.name}
                        </Text>
                        <Text style={styles.subjectMeta}>{sub.credits}단위</Text>
                      </View>
                      <View style={styles.subjectRight}>
                        {isCareer ? (
                          <View style={styles.gradeTagCareer}>
                            <Text style={styles.gradeTagCareerText}>
                              {sub.achievement || 'A'}
                            </Text>
                          </View>
                        ) : (
                          <Text style={styles.gradeText}>{sub.grade}등급</Text>
                        )}
                        <Ionicons name="chevron-forward" size={14} color={COLORS.border} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      ) : (
        /* ===== 3. 초미니멀 수능 타이머 ===== */
        <View style={{ gap: 20 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {TIMER_PRESETS.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.presetPill, active && styles.presetPillActive]}
                  onPress={() => handleSelectPreset(preset)}
                  activeOpacity={0.78}
                >
                  <Text style={[styles.presetPillText, active && styles.presetPillTextActive]}>
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.timerCard}>
            <Text style={styles.timerTitle}>
              {isFinished ? '종료됨' : selectedPreset.label}
            </Text>

            <Text style={[styles.timerDigits, isFinished && { color: COLORS.accent }]}>
              {formatTimerClock(remainingSec)}
            </Text>

            <View style={styles.timerProgressTrack}>
              <View style={[styles.timerProgressFill, { width: `${progressPct}%` }]} />
            </View>

            <View style={styles.timerBtnRow}>
              <TouchableOpacity
                style={[styles.timerPrimaryBtn, isRunning && styles.timerPauseBtn]}
                onPress={() => {
                  if (remainingSec === 0) {
                    setRemainingSec(selectedPreset.minutes * 60);
                    setIsFinished(false);
                  }
                  setIsRunning((v) => !v);
                }}
                activeOpacity={0.85}
              >
                <Ionicons name={isRunning ? 'pause' : 'play'} size={18} color="#ffffff" />
                <Text style={styles.timerPrimaryText}>
                  {isRunning ? '일시정지' : '시작'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.timerResetIconBtn}
                onPress={handleResetTimer}
                activeOpacity={0.75}
              >
                <Ionicons name="refresh" size={19} color={COLORS.ink} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* ===== 바텀시트 1: 과목 추가 / 수정 ===== */}
      <Modal
        visible={isAdding}
        transparent
        animationType="slide"
        onRequestClose={() => setIsAdding(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setIsAdding(false)}>
          <Pressable style={styles.sheetBox} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>
                {editingSubjectId ? '과목 수정' : `${activeSemester} 과목 추가`}
              </Text>
              <TouchableOpacity onPress={() => setIsAdding(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            {/* 일반 / 진로 토글 */}
            <View style={styles.segmentWrap}>
              <TouchableOpacity
                style={[styles.segmentBtn, newGradeType === 'rank' && styles.segmentBtnActive]}
                onPress={() => setNewGradeType('rank')}
              >
                <Text
                  style={[
                    styles.segmentText,
                    newGradeType === 'rank' && styles.segmentTextActive,
                  ]}
                >
                  일반선택
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, newGradeType === 'career' && styles.segmentBtnActive]}
                onPress={() => setNewGradeType('career')}
              >
                <Text
                  style={[
                    styles.segmentText,
                    newGradeType === 'career' && styles.segmentTextActive,
                  ]}
                >
                  진로선택
                </Text>
              </TouchableOpacity>
            </View>

            {/* 과목명 */}
            <View style={{ gap: 8 }}>
              <Text style={styles.fieldLabel}>과목명</Text>
              <TextInput
                style={styles.sheetInput}
                value={newName}
                onChangeText={setNewName}
                placeholder="과목 입력 또는 아래에서 선택"
                placeholderTextColor={COLORS.muted}
                returnKeyType="done"
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {(newGradeType === 'career'
                  ? QUICK_CAREER_SUBJECTS
                  : QUICK_RANK_SUBJECTS
                ).map((subj) => {
                  const sel = newName.trim() === subj;
                  return (
                    <TouchableOpacity
                      key={`q-${subj}`}
                      style={[styles.quickChip, sel && styles.quickChipActive]}
                      onPress={() => setNewName(subj)}
                    >
                      <Text style={[styles.quickChipText, sel && styles.quickChipTextActive]}>
                        {subj}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* 등급 / 성취도 */}
            <View style={{ gap: 8 }}>
              <Text style={styles.fieldLabel}>
                {newGradeType === 'career' ? '성취도' : '등급'}
              </Text>
              {newGradeType === 'career' ? (
                <View style={styles.pickerRow}>
                  {(['A', 'B', 'C'] as const).map((lv) => {
                    const sel = newAchievement === lv;
                    return (
                      <TouchableOpacity
                        key={lv}
                        style={[
                          styles.pickerBtn,
                          sel && { backgroundColor: '#15803d' },
                        ]}
                        onPress={() => setNewAchievement(lv)}
                      >
                        <Text style={[styles.pickerText, sel && { color: '#ffffff' }]}>
                          {lv}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.pickerRow}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => {
                    const sel = newGrade === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[
                          styles.pickerBtn,
                          sel && { backgroundColor: COLORS.accent },
                        ]}
                        onPress={() => setNewGrade(g)}
                      >
                        <Text style={[styles.pickerText, sel && { color: '#ffffff' }]}>
                          {g}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* 이수 단위 */}
            <View style={{ gap: 8 }}>
              <Text style={styles.fieldLabel}>단위수</Text>
              <View style={styles.pickerRow}>
                {[1, 2, 3, 4, 5, 6].map((c) => {
                  const sel = newCredits === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.pickerBtn,
                        sel && { backgroundColor: COLORS.ink },
                      ]}
                      onPress={() => setNewCredits(c)}
                    >
                      <Text style={[styles.pickerText, sel && { color: '#ffffff' }]}>
                        {c}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 하단 액션 */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              {editingSubjectId && (
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => {
                    removeSubject(editingSubjectId);
                    setEditingSubjectId(null);
                    setIsAdding(false);
                  }}
                >
                  <Text style={styles.deleteBtnText}>삭제</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[
                  styles.sheetPrimaryBtn,
                  !newName.trim() && { opacity: 0.4 },
                ]}
                disabled={!newName.trim()}
                onPress={handleAddSubject}
              >
                <Text style={styles.sheetPrimaryText}>
                  {editingSubjectId ? '저장' : '추가'}
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ===== 바텀시트 2: 목표 등급 설정 ===== */}
      <Modal
        visible={showGoalModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowGoalModal(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowGoalModal(false)}>
          <Pressable style={styles.sheetBox} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>목표 등급</Text>
              <TouchableOpacity onPress={() => setShowGoalModal(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.goalBigInputRow}>
              <TextInput
                style={styles.goalBigInput}
                value={targetGpaText}
                keyboardType="decimal-pad"
                maxLength={4}
                selectTextOnFocus
                onChangeText={(txt) => setTargetGpaText(txt.replace(/[^0-9.]/g, ''))}
              />
              <Text style={styles.goalBigUnit}>등급</Text>
            </View>

            <View style={styles.goalResultBox}>
              <Text style={styles.goalResultText}>
                {gradeStats.goalSim.status === 'achieved'
                  ? '이미 목표 등급을 달성했어요.'
                  : gradeStats.goalSim.status === 'possible'
                  ? `다음 학기 평균 ${gradeStats.goalSim.requiredNext?.toFixed(2)}등급이면 달성해요.`
                  : gradeStats.goalSim.status === 'hard'
                  ? `다음 학기 1.0등급 시 누적 ${gradeStats.goalSim.bestPossible?.toFixed(2)}등급이에요.`
                  : '과목을 입력하면 필요한 등급을 계산해요.'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.sheetPrimaryBtn}
              onPress={() => setShowGoalModal(false)}
            >
              <Text style={styles.sheetPrimaryText}>확인</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ===== 바텀시트 3: 전형별 가늠 대학 ===== */}
      <Modal
        visible={showUniModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowUniModal(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowUniModal(false)}>
          <Pressable style={[styles.sheetBox, { height: '72%' }]} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>가늠 대학 ({majorTrack.label})</Text>
              <TouchableOpacity onPress={() => setShowUniModal(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            {/* 1줄 전형 선택 바 (두 줄로 넘어가지 않는 깔끔한 단일 행) */}
            <View style={styles.admissionBar}>
              {ADMISSION_TRACKS.map((track) => {
                const active = admissionType === track.key;
                return (
                  <TouchableOpacity
                    key={track.key}
                    style={[styles.admissionTab, active && styles.admissionTabActive]}
                    onPress={() => setAdmissionType(track.key)}
                    activeOpacity={0.78}
                  >
                    <Text
                      style={[
                        styles.admissionTabText,
                        active && styles.admissionTabTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {track.shortLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!gradeStats.matched ? (
              <View style={[styles.emptyBox, { flex: 1, justifyContent: 'center' }]}>
                <Text style={styles.emptyText}>내신 과목을 입력하면 추천 대학이 표시돼요</Text>
              </View>
            ) : (
              <>
                {/* 큼직한 3칸 안정 · 적정 · 소신 전환 탭 */}
                <View style={styles.tierTabRow}>
                  {(
                    [
                      {
                        key: 'safe',
                        label: '안정',
                        color: '#15803d',
                        bg: '#eafaf0',
                        count: gradeStats.matched.safe.length,
                      },
                      {
                        key: 'fit',
                        label: '적정',
                        color: COLORS.accent,
                        bg: '#fef2f2',
                        count: gradeStats.matched.fit.length,
                      },
                      {
                        key: 'reach',
                        label: '소신',
                        color: '#b45309',
                        bg: '#fffbeb',
                        count: gradeStats.matched.reach.length,
                      },
                    ] as const
                  ).map((tier) => {
                    const active = uniTierTab === tier.key;
                    return (
                      <TouchableOpacity
                        key={tier.key}
                        style={[
                          styles.tierBigTab,
                          active && { backgroundColor: tier.bg, borderColor: tier.color },
                        ]}
                        onPress={() => setUniTierTab(tier.key)}
                        activeOpacity={0.78}
                      >
                        <Text
                          style={[
                            styles.tierBigTabLabel,
                            active && { color: tier.color },
                          ]}
                        >
                          {tier.label}
                        </Text>
                        <Text
                          style={[
                            styles.tierBigTabCount,
                            active && { color: tier.color },
                          ]}
                        >
                          {tier.count}곳
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* 선택된 구간의 대학 목록 (넓고 시원한 행 리스트) */}
                {(() => {
                  const activeList =
                    uniTierTab === 'safe'
                      ? gradeStats.matched.safe
                      : uniTierTab === 'fit'
                      ? gradeStats.matched.fit
                      : gradeStats.matched.reach;
                  const activeColor =
                    uniTierTab === 'safe'
                      ? '#15803d'
                      : uniTierTab === 'fit'
                      ? COLORS.accent
                      : '#b45309';

                  if (activeList.length === 0) {
                    return (
                      <View style={[styles.emptyBox, { flex: 1, justifyContent: 'center' }]}>
                        <Text style={styles.emptyText}>해당 구간의 추천 대학이 없어요</Text>
                      </View>
                    );
                  }

                  return (
                    <ScrollView
                      showsVerticalScrollIndicator={false}
                      style={{ flex: 1 }}
                      contentContainerStyle={{ paddingBottom: 4 }}
                    >
                      {activeList.map((u, idx) => (
                        <View
                          key={`${uniTierTab}-${u.name}-${u.dept}`}
                          style={[
                            styles.uniRow,
                            idx < activeList.length - 1 && styles.uniRowDivider,
                          ]}
                        >
                          <View style={styles.uniRowLeft}>
                            <Text style={styles.uniRowName} numberOfLines={1}>
                              {u.name}
                            </Text>
                            <Text style={styles.uniRowDept} numberOfLines={1}>
                              {u.dept}
                            </Text>
                          </View>
                          <View style={styles.uniCutBadge}>
                            <Text style={[styles.uniCutText, { color: activeColor }]}>
                              {u.cut.toFixed(1)}등급
                            </Text>
                          </View>
                        </View>
                      ))}
                    </ScrollView>
                  );
                })()}
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <TouchableOpacity style={styles.sheetSubBtn} onPress={handleOpenAdiga}>
                <Text style={styles.sheetSubBtnText}>어디가 입결 ↗</Text>
              </TouchableOpacity>
              {onNavigateMajorBoard && (
                <TouchableOpacity
                  style={styles.sheetPrimaryBtn}
                  onPress={() => {
                    setShowUniModal(false);
                    onNavigateMajorBoard();
                  }}
                >
                  <Text style={styles.sheetPrimaryText}>전공게시판 질문</Text>
                </TouchableOpacity>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subTabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  subTabItem: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 4,
    gap: 10,
  },
  subTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  subTabTextActive: {
    color: COLORS.accent,
    fontWeight: '800',
  },
  subTabLine: {
    height: 2.5,
    width: '60%',
    borderRadius: 2,
    backgroundColor: 'transparent',
  },
  subTabLineActive: {
    backgroundColor: COLORS.accent,
  },

  /* 상단 히어로 (배경 위 여백형) */
  heroPlain: {
    paddingHorizontal: 4,
    paddingTop: 4,
    gap: 10,
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  trendChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  trendChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  heroNumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroBigNum: {
    fontSize: 48,
    fontWeight: '900',
    color: COLORS.ink,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.muted,
  },
  semRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 6,
  },
  semPill: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  semPillActive: {
    backgroundColor: COLORS.accent,
  },
  semPillTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  semPillTitleActive: {
    color: '#ffffff',
  },
  semPillAvg: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    fontVariant: ['tabular-nums'],
  },
  semPillAvgActive: {
    color: 'rgba(255,255,255,0.75)',
  },

  /* 2칸 핵심 요약 카드 */
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quickCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    gap: 6,
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  quickValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 2,
  },
  quickSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.muted,
  },

  /* 과목 리스트 카드 */
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 18,
    gap: 10,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  addPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  addPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  subjectRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sageCard,
  },
  subjectLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flex: 1,
  },
  subjectName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  subjectMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },
  subjectRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  gradeText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  gradeTagCareer: {
    backgroundColor: '#eafaf0',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  gradeTagCareerText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
  },

  /* 타이머 */
  presetPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: COLORS.surface,
  },
  presetPillActive: {
    backgroundColor: COLORS.accent,
  },
  presetPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  presetPillTextActive: {
    color: '#ffffff',
  },
  timerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    paddingVertical: 44,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 24,
  },
  timerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.muted,
  },
  timerDigits: {
    fontSize: 64,
    fontWeight: '900',
    color: COLORS.ink,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  timerProgressTrack: {
    width: '100%',
    height: 5,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
    overflow: 'hidden',
  },
  timerProgressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  timerBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    marginTop: 6,
  },
  timerPrimaryBtn: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  timerPauseBtn: {
    backgroundColor: COLORS.ink,
  },
  timerPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  timerResetIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* 바텀시트 공통 */
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 18, 0.36)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 34,
    gap: 18,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.ink,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  segmentTextActive: {
    color: COLORS.ink,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  sheetInput: {
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
  },
  quickChipActive: {
    backgroundColor: COLORS.accent,
  },
  quickChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  quickChipTextActive: {
    color: '#ffffff',
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pickerBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  sheetPrimaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  sheetSubBtn: {
    paddingHorizontal: 18,
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSubBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  deleteBtn: {
    paddingHorizontal: 20,
    height: 50,
    borderRadius: 15,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#b91c1c',
  },
  goalBigInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  goalBigInput: {
    fontSize: 44,
    fontWeight: '900',
    color: COLORS.accent,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.accent,
    minWidth: 100,
    textAlign: 'center',
    paddingVertical: 4,
  },
  goalBigUnit: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.muted,
  },
  goalResultBox: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
  },
  goalResultText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  admissionBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    padding: 3,
    gap: 3,
    flexShrink: 0,
  },
  admissionTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  admissionTabActive: {
    backgroundColor: COLORS.surface,
  },
  admissionTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  admissionTabTextActive: {
    color: COLORS.ink,
    fontWeight: '800',
  },
  tierTabRow: {
    flexDirection: 'row',
    gap: 8,
    flexShrink: 0,
  },
  tierBigTab: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tierBigTabLabel: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.ink,
  },
  tierBigTabCount: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  uniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    gap: 10,
  },
  uniRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sageCard,
  },
  uniRowLeft: {
    flex: 1,
    gap: 2,
  },
  uniRowName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
  },
  uniRowDept: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  uniCutBadge: {
    backgroundColor: COLORS.bg,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  uniCutText: {
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
