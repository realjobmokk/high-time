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

/** 삭제 불가능한 기본 필수 과목 ID 목록 (국어·수학·영어·사회/한국사·과학) */
const REQUIRED_SUBJECT_IDS = new Set(DEFAULT_SUBJECTS.map((s) => s.id));

const STORAGE_KEY = 'hightime_grade_calculator_v1';
const ADMISSION_STORAGE_KEY = 'hightime_admission_type_v1';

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
}

export const StudyToolsPanel: React.FC<StudyToolsPanelProps> = ({ targetMajor }) => {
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

  // ===== 1. 내신 등급 계산기 상태 =====
  const [subjects, setSubjects] = useState<SubjectGradeItem[]>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // 기존 저장 데이터에 필수 과목이 빠져 있으면 자동으로 복원
            const existingIds = new Set(parsed.map((item: SubjectGradeItem) => item.id));
            const missingRequired = DEFAULT_SUBJECTS.filter((req) => !existingIds.has(req.id));
            return [...missingRequired, ...parsed];
          }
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
      matched:
        totalCredits > 0
          ? getMatchedUniversities(basisAvg, majorTrack.key, admissionType)
          : null,
      totalCredits,
    };
  }, [subjects, majorTrack.key, admissionType]);

  const updateSubject = (id: string, patch: Partial<SubjectGradeItem>) => {
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSubject = (id: string) => {
    // 기본 필수 과목(국어·수학·영어·사회/한국사·과학)은 삭제 불가
    if (REQUIRED_SUBJECT_IDS.has(id)) return;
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Ionicons name="school-outline" size={16} color={COLORS.accent} />
                  <Text style={styles.guideTitle} numberOfLines={1}>
                    내 등급({gradeStats.coreAvg}) 맞춤 추천 대학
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

              <Text style={styles.guideDisclaimer}>
                * {activeAdmission.label} 기준 예상 참고치이며, 실제 모집요강·수능 최저·세특 경쟁력·대학별 환산식에 따라 달라질 수 있습니다.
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
            {subjects.map((sub) => {
              const isRequired = REQUIRED_SUBJECT_IDS.has(sub.id);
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
                    ) : (
                      <TouchableOpacity
                        style={[styles.coreBadge, sub.isCore && styles.coreBadgeActive]}
                        onPress={() => updateSubject(sub.id, { isCore: !sub.isCore })}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.coreBadgeText, sub.isCore && styles.coreBadgeTextActive]}>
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
              );
            })}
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
});
