// =============================================================================
// HighTime - 고교학점제(2022 개정) 전공별 선택과목 추천기
// 1) 주요 대학 공동연구 기준 전공별 핵심·일반 권장 이수 과목 제공
// 2) 우리 학교 NEIS 2·3학년 시간표 개설 이력 자동 대조 (구과목 ↔ 2022 신과목 매핑)
// 3) 우리 학교 편제표/안내문 붙여넣기 보정 + 개설 여부 직접 체크 + 미개설 시 공동교육과정 안내
// 4) 내 2·3학년 선택과목 수강 계획 담기 및 자동 저장
// =============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { School } from '../types';
import { COLORS } from '../theme/colors';
import { fetchNeisSchoolElectives } from '../services/neisService';
import {
  DynamicUniElectiveResult,
  fetchUniversityElectives,
  getCachedUniversityElectives,
} from '../services/electiveAiService';

type MajorTrackKey =
  | 'cs_ai'
  | 'med_bio'
  | 'biz_econ'
  | 'eng_sci'
  | 'hum_soc'
  | 'edu'
  | 'art_design'
  | 'general';

interface ElectiveRecommendation {
  id: string;
  name: string;           // 2022 개정 과목명
  legacyLabel?: string;   // 구 2015 개정 과목명 안내
  legacyAliases: string[]; // NEIS / 편제표 자동 매칭용 별칭
  category: '일반선택' | '진로선택' | '융합선택';
  level: 'core' | 'recommended'; // core: 핵심 권장, recommended: 일반 권장
  gradeHint: '2학년 추천' | '3학년 추천' | '2~3학년';
  reason: string;
}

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

/** 2022 개정 교육과정(고교학점제) 전공별 핵심·일반 권장 과목 DB */
const MAJOR_ELECTIVE_DB: Record<MajorTrackKey, ElectiveRecommendation[]> = {
  cs_ai: [
    {
      id: 'cs-calc2',
      name: '미적분Ⅱ',
      legacyLabel: '구 미적분',
      legacyAliases: ['미적분Ⅱ', '미적분2', '미적분'],
      category: '진로선택',
      level: 'core',
      gradeHint: '3학년 추천',
      reason: '알고리즘·머신러닝 최적화의 기초가 되는 이공계 핵심 수학',
    },
    {
      id: 'cs-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: 'AI 모델링·데이터 분석·베이즈 추론의 필수 기반 과목',
    },
    {
      id: 'cs-info',
      name: '정보',
      legacyAliases: ['정보', '프로그래밍'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '컴퓨터·SW 계열 학종에서 전공 적합성을 가장 직관적으로 증명',
    },
    {
      id: 'cs-geom',
      name: '기하',
      legacyAliases: ['기하', '기하와 벡터'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '컴퓨터 그래픽스·벡터·행렬 연산 이해에 유리',
    },
    {
      id: 'cs-ai',
      name: '인공지능 기초',
      legacyAliases: ['인공지능 기초', '인공지능기초', '인공지능 수학', '데이터 과학'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '3학년 추천',
      reason: 'AI·데이터 사이언스 세특 및 탐구 보고서 작성에 최적',
    },
    {
      id: 'cs-phys',
      name: '물리학',
      legacyLabel: '구 물리학Ⅰ',
      legacyAliases: ['물리학', '물리학Ⅰ', '물리학1', '물리'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '하드웨어·반도체·로보틱스 연계 공대 지원 시 가점 요소',
    },
  ],
  med_bio: [
    {
      id: 'med-bio',
      name: '생명과학',
      legacyLabel: '구 생명과학Ⅰ',
      legacyAliases: ['생명과학', '생명과학Ⅰ', '생명과학1'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '의약학·간호·바이오 전 계열 최우선 핵심 권장 과목',
    },
    {
      id: 'med-chem',
      name: '화학',
      legacyLabel: '구 화학Ⅰ',
      legacyAliases: ['화학', '화학Ⅰ', '화학1'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '생화학·약리학·물질 대사 이해를 위해 의약계열 필수 이수',
    },
    {
      id: 'med-calc2',
      name: '미적분Ⅱ',
      legacyLabel: '구 미적분',
      legacyAliases: ['미적분Ⅱ', '미적분2', '미적분'],
      category: '진로선택',
      level: 'core',
      gradeHint: '3학년 추천',
      reason: '상위권 의대·약대·생명공학부 핵심 수학 권장 과목',
    },
    {
      id: 'med-cell',
      name: '세포와 물질대사',
      legacyLabel: '구 생명과학Ⅱ',
      legacyAliases: ['세포와 물질대사', '생명의 유전', '생명과학Ⅱ', '생명과학2'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '3학년 추천',
      reason: '유전자·단백질·면역 심화 세특으로 의약학 전공 역량 강조',
    },
    {
      id: 'med-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '임상시험 통계·역학 조사 분석 역량 어필에 유리',
    },
    {
      id: 'med-ethics',
      name: '현대사회와 윤리',
      legacyLabel: '구 생활과 윤리',
      legacyAliases: ['현대사회와 윤리', '생활과 윤리', '윤리와 사상'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '생명윤리·의료윤리 면접(MMI) 및 세특 대비에 효과적',
    },
  ],
  eng_sci: [
    {
      id: 'eng-calc2',
      name: '미적분Ⅱ',
      legacyLabel: '구 미적분',
      legacyAliases: ['미적분Ⅱ', '미적분2', '미적분'],
      category: '진로선택',
      level: 'core',
      gradeHint: '3학년 추천',
      reason: '기계·전기전자·화공·자연과학대 전 학과 필수 핵심 과목',
    },
    {
      id: 'eng-phys',
      name: '물리학',
      legacyLabel: '구 물리학Ⅰ',
      legacyAliases: ['물리학', '물리학Ⅰ', '물리학1', '물리'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '공학 계열 대부분 대학에서 핵심 권장으로 지정',
    },
    {
      id: 'eng-mech',
      name: '역학과 에너지',
      legacyLabel: '구 물리학Ⅱ',
      legacyAliases: ['역학과 에너지', '전자기와 양자', '물리학Ⅱ', '물리학2'],
      category: '진로선택',
      level: 'core',
      gradeHint: '3학년 추천',
      reason: '기계·항공·반도체·전기전자 지망 시 학종 변별력 최고',
    },
    {
      id: 'eng-geom',
      name: '기하',
      legacyAliases: ['기하', '기하와 벡터'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '공간 도형·벡터 역학이 쓰이는 기계·건축·로봇공학에 권장',
    },
    {
      id: 'eng-chem',
      name: '화학',
      legacyLabel: '구 화학Ⅰ',
      legacyAliases: ['화학', '화학Ⅰ', '화학1'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '화공·신소재·배터리·반도체 공정 희망 시 필수 수준',
    },
    {
      id: 'eng-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '산업공학·품질관리·실험 데이터 오차 분석에 활용',
    },
  ],
  biz_econ: [
    {
      id: 'biz-econ',
      name: '경제',
      legacyAliases: ['경제', '경제 수학'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '경영·경제·금융 계열 전공 적합성의 가장 핵심이 되는 교과',
    },
    {
      id: 'biz-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '상경계열 데이터 분석·통계학 기초로 주요 대학 공통 권장',
    },
    {
      id: 'biz-calc1',
      name: '미적분Ⅰ',
      legacyLabel: '구 수학Ⅱ',
      legacyAliases: ['미적분Ⅰ', '미적분1', '수학Ⅱ', '수학2'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '경제학 한계효용·최적화 모델 이해에 필수적인 수학 역량',
    },
    {
      id: 'biz-soc',
      name: '사회와 문화',
      legacyLabel: '구 사회·문화',
      legacyAliases: ['사회와 문화', '사회·문화', '사회문화'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '마케팅·소비자 행동·설문 조사 연구방법론 세특에 유리',
    },
    {
      id: 'biz-econmath',
      name: '경제 수학',
      legacyAliases: ['경제 수학', '경제수학'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '3학년 추천',
      reason: '이자율·환율·탄력성 등 상경계 심화 수학 역량 어필',
    },
    {
      id: 'biz-eng',
      name: '영어 독해와 작문',
      legacyAliases: ['영어 독해와 작문', '영어독해와작문', '심화 영어'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '3학년 추천',
      reason: '국제통상·글로벌 경영 지망 시 원서 독해력 어필',
    },
  ],
  hum_soc: [
    {
      id: 'hum-soc',
      name: '사회와 문화',
      legacyLabel: '구 사회·문화',
      legacyAliases: ['사회와 문화', '사회·문화', '사회문화'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '사회과학·심리·언론·행정 계열의 공통 핵심 탐구 과목',
    },
    {
      id: 'hum-law',
      name: '정치 / 법과 사회',
      legacyLabel: '구 정치와 법',
      legacyAliases: ['정치', '법과 사회', '정치와 법', '정치와법'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2~3학년',
      reason: '법학·행정·정치외교·경찰행정 계열 학종 핵심 권장',
    },
    {
      id: 'hum-ethics',
      name: '현대사회와 윤리',
      legacyLabel: '구 생활과 윤리',
      legacyAliases: ['현대사회와 윤리', '생활과 윤리', '윤리와 사상'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '사회 갈등·인권·AI 윤리 등 폭넓은 인문사회 세특 연계 가능',
    },
    {
      id: 'hum-lang',
      name: '화법과 언어',
      legacyLabel: '구 화법과 작문/언매',
      legacyAliases: ['화법과 언어', '화법과 작문', '언어와 매체', '문학'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '어문·미디어·법학 계열 논리적 표현력·독해력 증명',
    },
    {
      id: 'hum-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '심리학·사회학·행정학의 양적 조사 및 통계 해석 기초',
    },
    {
      id: 'hum-issue',
      name: '사회문제 탐구',
      legacyAliases: ['사회문제 탐구', '사회문제탐구', '국제 관계의 이해'],
      category: '융합선택',
      level: 'recommended',
      gradeHint: '3학년 추천',
      reason: '실제 사회 이슈를 조사·발표하는 프로젝트형 세특에 최적',
    },
  ],
  edu: [
    {
      id: 'edu-soc',
      name: '사회와 문화',
      legacyLabel: '구 사회·문화',
      legacyAliases: ['사회와 문화', '사회·문화', '사회문화'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '교육 불평등·사회화 과정 등 교육학 핵심 이론과 직결',
    },
    {
      id: 'edu-ethics',
      name: '현대사회와 윤리',
      legacyLabel: '구 생활과 윤리',
      legacyAliases: ['현대사회와 윤리', '생활과 윤리', '윤리와 사상'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '교직 윤리·인성 교육·교대 면접 대비에 핵심적인 과목',
    },
    {
      id: 'edu-major',
      name: '희망 교과 심화 과목',
      legacyLabel: '수교→미적분Ⅱ / 영교→심화영어',
      legacyAliases: ['미적분Ⅱ', '미적분', '영어 독해와 작문', '문학', '물리학', '생명과학'],
      category: '진로선택',
      level: 'core',
      gradeHint: '3학년 추천',
      reason: '중등 사범대는 가르칠 전공 교과의 심화 이수가 최우선 평가 요소',
    },
    {
      id: 'edu-psych',
      name: '교육학 / 심리학',
      legacyAliases: ['교육학', '심리학', '인간 발달'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '학교에 개설되어 있다면 예비 교사 진로 의지를 강하게 어필',
    },
    {
      id: 'edu-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '교육 평가·학업 성취도 통계 분석 및 교대 전 과목 균형 이수',
    },
  ],
  art_design: [
    {
      id: 'art-create',
      name: '미술 창작 / 디자인',
      legacyAliases: ['미술 창작', '미술창작', '미술 감상과 비평', '디자인 일반'],
      category: '진로선택',
      level: 'core',
      gradeHint: '2~3학년',
      reason: '비실기 미대(홍익대 등) 미술활동보고서 작성의 핵심 교과',
    },
    {
      id: 'art-media',
      name: '언어와 매체 / 미디어',
      legacyAliases: ['언어와 매체', '화법과 언어', '미디어 콘텐츠 일반', '영상 제작 기초'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '미디어커뮤니케이션·영상·콘텐츠 기획 계열 필수 연계 교과',
    },
    {
      id: 'art-soc',
      name: '사회와 문화',
      legacyLabel: '구 사회·문화',
      legacyAliases: ['사회와 문화', '사회·문화', '사회문화'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '대중문화·트렌드·소비자 심리 분석 세특에 활용도 높음',
    },
    {
      id: 'art-info',
      name: '정보 / 인공지능 기초',
      legacyAliases: ['정보', '인공지능 기초', '인공지능기초'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: 'UI/UX 디자인·생성형 AI 디자인 융합 역량 어필에 강점',
    },
    {
      id: 'art-sport',
      name: '스포츠 생활 / 운동과 건강',
      legacyAliases: ['스포츠 생활', '운동과 건강', '체육 탐구'],
      category: '진로선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '체육교육·스포츠과학 지망 시 운동 역학·생리학 세특 연계',
    },
  ],
  general: [
    {
      id: 'gen-calc1',
      name: '미적분Ⅰ',
      legacyLabel: '구 수학Ⅱ',
      legacyAliases: ['미적분Ⅰ', '미적분1', '수학Ⅱ', '수학2'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '인문·자연 모든 자유전공에서 기본 수학 역량으로 평가',
    },
    {
      id: 'gen-prob',
      name: '확률과 통계',
      legacyAliases: ['확률과 통계', '확률과통계', '확통'],
      category: '일반선택',
      level: 'core',
      gradeHint: '2학년 추천',
      reason: '문·이과 구분 없이 데이터 리터러시를 증명하는 만능 선택과목',
    },
    {
      id: 'gen-soc',
      name: '사회와 문화',
      legacyLabel: '구 사회·문화',
      legacyAliases: ['사회와 문화', '사회·문화', '사회문화'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '진로 미정 시 인문·사회·경영 어디로든 확장하기 가장 좋은 과목',
    },
    {
      id: 'gen-sci',
      name: '물리학 또는 생명과학',
      legacyLabel: '구 물리학Ⅰ / 생명과학Ⅰ',
      legacyAliases: ['물리학', '물리학Ⅰ', '생명과학', '생명과학Ⅰ', '화학', '화학Ⅰ'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2학년 추천',
      reason: '이공계 진학 가능성을 열어두기 위해 과학 1~2과목 이수 권장',
    },
    {
      id: 'gen-info',
      name: '정보',
      legacyAliases: ['정보', '인공지능 기초'],
      category: '일반선택',
      level: 'recommended',
      gradeHint: '2~3학년',
      reason: '전 학문 분야에서 요구하는 디지털·융합 탐구 역량 어필',
    },
  ],
};

/** 목표 대학 빠른 선택 프리셋 (전공 연계 교과이수 권장 과목 발표 주요 대학) */
const TARGET_UNI_PRESETS: string[] = [
  '서울대',
  '연세대',
  '고려대',
  'KAIST',
  '서강대',
  '성균관대',
  '한양대',
  '중앙대',
  '경희대',
  '서울시립대',
  '건국대',
  '부산대',
  '경북대',
  '서울교대',
  '홍익대',
];

/**
 * 과목 ID별 주요 대학의 공식 권장 등급 매핑
 * (서울대 + 5개 대학 공동연구 「2028 대입 전공 연계 교과이수과목」 및 주요 대학 입학처 안내 기반)
 */
const UNIVERSITY_SUBJECT_PREFS: Record<string, Record<string, '핵심' | '권장'>> = {
  // 컴퓨터·IT
  'cs-calc2': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', KAIST: '핵심', 성균관대: '핵심', 한양대: '핵심', 서강대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'cs-prob': { 서울대: '권장', 연세대: '핵심', 고려대: '핵심', KAIST: '권장', 성균관대: '핵심', 한양대: '권장', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '권장', 건국대: '권장', 부산대: '권장', 경북대: '권장' },
  'cs-info': { 서울대: '권장', 연세대: '권장', 고려대: '핵심', KAIST: '권장', 성균관대: '핵심', 한양대: '핵심', 중앙대: '권장', 경희대: '핵심', 건국대: '권장', 부산대: '권장', 경북대: '핵심' },
  'cs-geom': { 서울대: '권장', 연세대: '권장', 고려대: '권장', KAIST: '핵심', 한양대: '권장', 서울시립대: '권장' },
  'cs-ai': { 고려대: '권장', 성균관대: '권장', 한양대: '권장', 중앙대: '권장', 경희대: '권장', 건국대: '권장', 부산대: '권장', 경북대: '권장' },
  'cs-phys': { 서울대: '권장', KAIST: '핵심', 연세대: '권장', 고려대: '권장', 한양대: '권장', 서강대: '권장', 중앙대: '권장' },

  // 의약학·바이오
  'med-bio': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 중앙대: '핵심', 경희대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'med-chem': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 중앙대: '핵심', 경희대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'med-calc2': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 중앙대: '권장', 경희대: '권장', 부산대: '권장' },
  'med-cell': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 중앙대: '핵심', 경희대: '핵심', 건국대: '권장', 부산대: '권장' },
  'med-prob': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 중앙대: '권장', 경희대: '권장', 부산대: '권장' },
  'med-ethics': { 서울대: '권장', 연세대: '권장', 경희대: '권장', 부산대: '권장' },

  // 자연·공학
  'eng-calc2': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', KAIST: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'eng-phys': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', KAIST: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'eng-mech': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', KAIST: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '권장', 경희대: '권장', 부산대: '권장', 경북대: '권장' },
  'eng-geom': { 서울대: '핵심', 연세대: '권장', 고려대: '권장', KAIST: '핵심', 한양대: '권장', 서울시립대: '권장', 부산대: '권장' },
  'eng-chem': { 서울대: '권장', 연세대: '핵심', 고려대: '권장', KAIST: '핵심', 서강대: '권장', 성균관대: '권장', 한양대: '권장', 중앙대: '권장', 경희대: '권장' },
  'eng-prob': { 연세대: '권장', 고려대: '권장', 성균관대: '권장', 한양대: '권장', 중앙대: '권장' },

  // 경영·경제
  'biz-econ': { 서울대: '권장', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'biz-prob': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '권장', 건국대: '권장', 부산대: '권장' },
  'biz-calc1': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '권장', 서울시립대: '핵심' },
  'biz-soc': { 연세대: '권장', 고려대: '권장', 성균관대: '권장', 중앙대: '권장', 경희대: '권장', 건국대: '권장', 부산대: '권장' },
  'biz-econmath': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 서강대: '권장', 중앙대: '권장', 경희대: '권장', 서울시립대: '권장' },
  'biz-eng': { 연세대: '권장', 고려대: '권장', 서강대: '권장', 성균관대: '권장', 경희대: '권장' },

  // 인문·사회·법행정
  'hum-soc': { 서울대: '권장', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '핵심' },
  'hum-law': { 서울대: '권장', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '핵심', 부산대: '권장' },
  'hum-ethics': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 성균관대: '권장', 중앙대: '권장', 경희대: '권장' },
  'hum-lang': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 서강대: '권장', 중앙대: '권장', 경희대: '권장' },
  'hum-prob': { 서울대: '권장', 연세대: '핵심', 고려대: '권장', 성균관대: '권장', 중앙대: '권장', 서울시립대: '권장' },
  'hum-issue': { 고려대: '권장', 성균관대: '권장', 한양대: '권장', 경희대: '권장', 건국대: '권장', 부산대: '권장' },

  // 교육·사범
  'edu-soc': { 서울대: '권장', 연세대: '핵심', 고려대: '핵심', 서울교대: '핵심', 성균관대: '핵심', 한양대: '권장', 중앙대: '권장', 부산대: '핵심', 경북대: '핵심' },
  'edu-ethics': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 서울교대: '핵심', 중앙대: '권장', 부산대: '권장' },
  'edu-major': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 건국대: '핵심', 부산대: '핵심', 경북대: '핵심' },
  'edu-psych': { 서울교대: '권장', 연세대: '권장', 고려대: '권장', 중앙대: '권장', 경희대: '권장' },
  'edu-prob': { 서울교대: '권장', 고려대: '권장', 성균관대: '권장', 부산대: '권장' },

  // 예체능·디자인
  'art-create': { 서울대: '핵심', 홍익대: '핵심', 건국대: '핵심', 국민대: '핵심', 중앙대: '권장', 경희대: '권장' },
  'art-media': { 연세대: '핵심', 고려대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 건국대: '권장' },
  'art-soc': { 연세대: '권장', 고려대: '권장', 중앙대: '권장', 경희대: '권장', 홍익대: '권장' },
  'art-info': { 홍익대: '권장', 성균관대: '권장', 중앙대: '권장', 건국대: '권장' },
  'art-sport': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 경희대: '핵심', 한양대: '권장' },

  // 자유전공
  'gen-calc1': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '핵심', 건국대: '권장', 부산대: '권장' },
  'gen-prob': { 서울대: '핵심', 연세대: '핵심', 고려대: '핵심', 서강대: '핵심', 성균관대: '핵심', 한양대: '핵심', 중앙대: '핵심', 경희대: '핵심', 서울시립대: '권장', 건국대: '권장', 부산대: '권장' },
  'gen-soc': { 연세대: '권장', 고려대: '권장', 서강대: '권장', 성균관대: '권장', 중앙대: '권장', 경희대: '권장', 건국대: '권장' },
  'gen-sci': { 서울대: '권장', 연세대: '권장', 고려대: '권장', 성균관대: '권장', 한양대: '권장', 중앙대: '권장' },
  'gen-info': { 고려대: '권장', 성균관대: '권장', 한양대: '권장', 중앙대: '권장', 경희대: '권장', 건국대: '권장' },
};

/** 사용자가 설정한 목표 대학 중 해당 과목을 원하는 대학 배지 목록 추출 (실시간 검색 결과 우선, 내장 DB 폴백) */
function getMatchedUniTags(
  item: ElectiveRecommendation,
  targetUniversities: string[],
  dynamicUniMap: Record<string, DynamicUniElectiveResult>
): { uni: string; tag: '핵심' | '권장' }[] {
  if (targetUniversities.length === 0) return [];
  const prefMap = UNIVERSITY_SUBJECT_PREFS[item.id] || {};
  const targets = [item.name, ...item.legacyAliases].map(normalizeMatchText);
  const result: { uni: string; tag: '핵심' | '권장' }[] = [];

  const subjectMatchesName = (name: string) => {
    const norm = normalizeMatchText(name);
    if (!norm) return false;
    return targets.some((t) => norm === t || norm.includes(t) || t.includes(norm));
  };

  for (const uni of targetUniversities) {
    const dyn = dynamicUniMap[uni];
    if (dyn) {
      if (dyn.core.some((c) => subjectMatchesName(c.name))) {
        result.push({ uni, tag: '핵심' });
        continue;
      }
      if (dyn.recommended.some((r) => subjectMatchesName(r.name))) {
        result.push({ uni, tag: '권장' });
        continue;
      }
      continue;
    }

    // 실시간 검색 전/실패 시 내장 DB 폴백
    const exact = prefMap[uni];
    if (exact) {
      result.push({ uni, tag: exact });
    } else if (!TARGET_UNI_PRESETS.includes(uni) && item.level === 'core') {
      result.push({ uni, tag: '권장' });
    }
  }
  return result;
}

type SchoolAvailability = 'offered' | 'unavailable';

interface SavedElectiveState {
  pickedIds: string[];
  overrides: Record<string, SchoolAvailability>;
  customOfferedNames: string[];
  targetUniversities: string[];
}

function getStorageKey(schoolId: string): string {
  return `hightime_elective_plan_v1_${schoolId || 'default'}`;
}

function normalizeMatchText(s: string): string {
  return s.replace(/\s+/g, '').replace(/[ⅠI1]/g, '1').replace(/[Ⅱ2]/g, '2').toLowerCase();
}

function matchesSubjectPool(item: ElectiveRecommendation, pool: string[]): boolean {
  if (pool.length === 0) return false;
  const targets = [item.name, ...item.legacyAliases].map(normalizeMatchText);
  return pool.some((raw) => {
    const norm = normalizeMatchText(raw);
    if (!norm) return false;
    return targets.some((t) => norm.includes(t) || t.includes(norm));
  });
}

interface ElectiveRecommenderPanelProps {
  targetMajor?: string;
  currentSchool?: School;
}

export const ElectiveRecommenderPanel: React.FC<ElectiveRecommenderPanelProps> = ({
  targetMajor,
  currentSchool,
}) => {
  const majorTrack = useMemo(() => resolveMajorTrack(targetMajor), [targetMajor]);
  const baseRecommendations = useMemo(
    () => MAJOR_ELECTIVE_DB[majorTrack.key] || MAJOR_ELECTIVE_DB.general,
    [majorTrack.key]
  );

  const schoolKey = currentSchool?.id || currentSchool?.name || 'default';

  // 로컬 저장 상태 (내가 담은 과목 + 목표 대학 + 우리 학교 개설/미개설 수동 체크 + 편제표 붙여넣기 과목)
  const [savedState, setSavedState] = useState<SavedElectiveState>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(getStorageKey(schoolKey));
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            pickedIds: Array.isArray(parsed.pickedIds) ? parsed.pickedIds : [],
            overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
            customOfferedNames: Array.isArray(parsed.customOfferedNames)
              ? parsed.customOfferedNames
              : [],
            targetUniversities: Array.isArray(parsed.targetUniversities)
              ? parsed.targetUniversities
              : [],
          };
        }
      }
    } catch {}
    return { pickedIds: [], overrides: {}, customOfferedNames: [], targetUniversities: [] };
  });

  // 모든 목표 대학별 실시간 검색 결과 맵 & 로딩 대학 목록
  const [dynamicUniMap, setDynamicUniMap] = useState<Record<string, DynamicUniElectiveResult>>({});
  const [loadingUnis, setLoadingUnis] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const unis = savedState.targetUniversities;
    if (unis.length === 0) {
      setLoadingUnis([]);
      return;
    }

    // 1) 캐시에 있는 대학은 즉시 반영
    const cachedUpdates: Record<string, DynamicUniElectiveResult> = {};
    const toFetch: string[] = [];
    for (const uni of unis) {
      if (dynamicUniMap[uni] && dynamicUniMap[uni].major === majorTrack.label) continue;
      const cached = getCachedUniversityElectives(uni, majorTrack.label);
      if (cached) {
        cachedUpdates[uni] = cached;
      } else {
        toFetch.push(uni);
      }
    }
    if (Object.keys(cachedUpdates).length > 0) {
      setDynamicUniMap((prev) => ({ ...prev, ...cachedUpdates }));
    }
    if (toFetch.length === 0) return;

    // 2) 캐시에 없는 대학은 서버리스 API(/api/university-electives)로 실시간 검색
    setLoadingUnis(toFetch);
    Promise.all(
      toFetch.map(async (uni) => {
        const res = await fetchUniversityElectives(uni, majorTrack.label);
        return { uni, res };
      })
    ).then((results) => {
      if (cancelled) return;
      const fetched: Record<string, DynamicUniElectiveResult> = {};
      for (const { uni, res } of results) {
        if (res) fetched[uni] = res;
      }
      if (Object.keys(fetched).length > 0) {
        setDynamicUniMap((prev) => ({ ...prev, ...fetched }));
      }
      setLoadingUnis((prev) => prev.filter((u) => !toFetch.includes(u)));
    });

    return () => {
      cancelled = true;
    };
  }, [savedState.targetUniversities, majorTrack.label]);

  // 기본 계열 권장 과목 + 실시간 검색에서 추가로 발견된 대학 특화 과목 병합
  const recommendations = useMemo(() => {
    const merged: ElectiveRecommendation[] = [...baseRecommendations];
    const hasSubject = (name: string) => {
      const norm = normalizeMatchText(name);
      return merged.some((existing) =>
        [existing.name, ...existing.legacyAliases]
          .map(normalizeMatchText)
          .some((t) => t === norm || t.includes(norm) || norm.includes(t))
      );
    };

    for (const uni of savedState.targetUniversities) {
      const dyn = dynamicUniMap[uni];
      if (!dyn) continue;
      for (const c of dyn.core) {
        if (!hasSubject(c.name)) {
          merged.push({
            id: `dyn-core-${normalizeMatchText(c.name)}`,
            name: c.name,
            legacyAliases: [c.name],
            category: c.category,
            level: 'core',
            gradeHint: '2~3학년',
            reason: c.reason,
          });
        }
      }
      for (const r of dyn.recommended) {
        if (!hasSubject(r.name)) {
          merged.push({
            id: `dyn-rec-${normalizeMatchText(r.name)}`,
            name: r.name,
            legacyAliases: [r.name],
            category: r.category,
            level: 'recommended',
            gradeHint: '2~3학년',
            reason: r.reason,
          });
        }
      }
    }
    return merged;
  }, [baseRecommendations, savedState.targetUniversities, dynamicUniMap]);

  const [showUniPicker, setShowUniPicker] = useState(false);
  const [customUniInput, setCustomUniInput] = useState('');

  const toggleTargetUni = (uniName: string) => {
    setSavedState((prev) => {
      const exists = prev.targetUniversities.includes(uniName);
      return {
        ...prev,
        targetUniversities: exists
          ? prev.targetUniversities.filter((u) => u !== uniName)
          : [...prev.targetUniversities, uniName],
      };
    });
  };

  const handleAddCustomUni = () => {
    const trimmed = customUniInput.trim();
    if (!trimmed) return;
    setSavedState((prev) => ({
      ...prev,
      targetUniversities: prev.targetUniversities.includes(trimmed)
        ? prev.targetUniversities
        : [...prev.targetUniversities, trimmed],
    }));
    setCustomUniInput('');
  };

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(getStorageKey(schoolKey), JSON.stringify(savedState));
      }
    } catch {}
  }, [schoolKey, savedState]);

  // NEIS 2·3학년 개설 이력 조회 상태
  const [neisSubjects, setNeisSubjects] = useState<string[]>([]);
  const [neisLoading, setNeisLoading] = useState(false);
  const [neisHasKey, setNeisHasKey] = useState(true);
  const [neisLoadedOnce, setNeisLoadedOnce] = useState(false);

  // 편제표 텍스트 붙여넣기 UI
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');

  const loadNeisElectives = async () => {
    if (!currentSchool) return;
    setNeisLoading(true);
    try {
      const res = await fetchNeisSchoolElectives(currentSchool);
      setNeisSubjects(res.subjects);
      setNeisHasKey(res.hasApiKey);
    } finally {
      setNeisLoading(false);
      setNeisLoadedOnce(true);
    }
  };

  useEffect(() => {
    if (currentSchool && !neisLoadedOnce) {
      loadNeisElectives();
    }
  }, [currentSchool?.id]);

  const togglePick = (id: string) => {
    setSavedState((prev) => {
      const exists = prev.pickedIds.includes(id);
      return {
        ...prev,
        pickedIds: exists
          ? prev.pickedIds.filter((x) => x !== id)
          : [...prev.pickedIds, id],
      };
    });
  };

  /** 개설 여부 순환 토글: 미확인/NEIS → 개설 O → 미개설 → 자동(초기화) */
  const cycleAvailability = (id: string, currentlyOfferedByAuto: boolean) => {
    setSavedState((prev) => {
      const cur = prev.overrides[id];
      const nextOverrides = { ...prev.overrides };
      if (!cur) {
        nextOverrides[id] = currentlyOfferedByAuto ? 'unavailable' : 'offered';
      } else if (cur === 'offered') {
        nextOverrides[id] = 'unavailable';
      } else {
        delete nextOverrides[id];
      }
      return { ...prev, overrides: nextOverrides };
    });
  };

  /** 학교 편제표/가정통신문 텍스트에서 과목명 일괄 추출 저장 */
  const handleApplyPastedCurriculum = () => {
    const tokens = pasteInput
      .split(/[\n,/·|]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    if (tokens.length === 0) return;

    setSavedState((prev) => {
      const merged = Array.from(new Set([...prev.customOfferedNames, ...tokens]));
      return { ...prev, customOfferedNames: merged };
    });
    setPasteInput('');
    setShowPasteBox(false);
  };

  const handleClearCustomCurriculum = () => {
    setSavedState((prev) => ({ ...prev, customOfferedNames: [], overrides: {} }));
  };

  // 핵심 권장 충족 현황
  const coreItems = recommendations.filter((r) => r.level === 'core');
  const pickedCoreCount = coreItems.filter((r) => savedState.pickedIds.includes(r.id)).length;
  const totalPickedCount = recommendations.filter((r) =>
    savedState.pickedIds.includes(r.id)
  ).length;

  return (
    <View style={{ gap: 14 }}>
      {/* 1) 목표 대학 & 우리 학교 NEIS 연동 카드 (Figma v2.0 리디자인) */}
      <View style={styles.headerCard}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.headerTitle}>내 목표 대학 권장과목</Text>
            <Text style={styles.headerSub}>
              {majorTrack.label} · 2022 개정 교육과정
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setShowUniPicker((v) => !v)}
            activeOpacity={0.75}
          >
            <Text style={styles.accentLink}>
              {showUniPicker ? '접기' : '+ 대학 추가'}
            </Text>
          </TouchableOpacity>
        </View>

        {savedState.targetUniversities.length > 0 ? (
          <View style={{ gap: 8 }}>
            <View style={styles.selectedUniWrap}>
              {savedState.targetUniversities.map((uni) => (
                <TouchableOpacity
                  key={`sel-${uni}`}
                  style={styles.selectedUniChip}
                  onPress={() => toggleTargetUni(uni)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.selectedUniText}>{uni}</Text>
                  <Ionicons name="close" size={12} color="#ffffff" />
                </TouchableOpacity>
              ))}
            </View>
            {loadingUnis.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ActivityIndicator size="small" color={COLORS.accent} />
                <Text style={styles.uniHintText}>
                  {loadingUnis.join(', ')} 권장과목 실시간 검색 중...
                </Text>
              </View>
            )}
            {loadingUnis.length === 0 &&
              savedState.targetUniversities.some((u) => Boolean(dynamicUniMap[u])) && (
                <Text style={styles.uniHintText}>
                  {savedState.targetUniversities
                    .filter((u) => Boolean(dynamicUniMap[u]))
                    .map((u) => `· ${dynamicUniMap[u].sourceNote}`)
                    .join('\n')}
                </Text>
              )}
          </View>
        ) : (
          <Text style={styles.uniHintText}>
            전국 어느 대학이든 추가하면 해당 대학이 원하는 권장과목을 실시간으로 표시합니다.
          </Text>
        )}

        {showUniPicker && (
          <View style={{ gap: 8 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              {TARGET_UNI_PRESETS.map((uni) => {
                const selected = savedState.targetUniversities.includes(uni);
                return (
                  <TouchableOpacity
                    key={`preset-${uni}`}
                    style={[styles.uniPresetChip, selected && styles.uniPresetChipActive]}
                    onPress={() => toggleTargetUni(uni)}
                    activeOpacity={0.78}
                  >
                    <Text
                      style={[
                        styles.uniPresetText,
                        selected && styles.uniPresetTextActive,
                      ]}
                    >
                      {uni}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.customUniRow}>
              <TextInput
                style={styles.customUniInput}
                value={customUniInput}
                onChangeText={setCustomUniInput}
                placeholder="다른 대학 직접 입력 (예: 인하대, 아주대)"
                placeholderTextColor={COLORS.muted}
                returnKeyType="done"
                onSubmitEditing={handleAddCustomUni}
              />
              <TouchableOpacity
                style={styles.customUniAddBtn}
                onPress={handleAddCustomUni}
                activeOpacity={0.8}
              >
                <Text style={styles.customUniAddText}>추가</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 우리 학교 NEIS 개설 이력 & 편제표 보정 슬림 바 */}
        <View style={styles.neisStrip}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              {neisLoading ? (
                <ActivityIndicator size="small" color={COLORS.ink} />
              ) : (
                <Ionicons name="school-outline" size={14} color={COLORS.ink} />
              )}
              <Text style={styles.neisStripText} numberOfLines={1}>
                {neisLoading
                  ? 'NEIS 개설 이력 확인 중...'
                  : neisSubjects.length > 0
                  ? `${currentSchool?.name || '우리 학교'} NEIS ${neisSubjects.length}과목 반영`
                  : `${currentSchool?.name || '우리 학교'} 개설 여부 직접 보정 가능`}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TouchableOpacity onPress={loadNeisElectives} disabled={neisLoading}>
                <Ionicons name="refresh-outline" size={15} color={COLORS.muted} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowPasteBox((v) => !v)}
                activeOpacity={0.75}
              >
                <Text style={styles.accentLink}>
                  {showPasteBox ? '닫기' : '편제표 보정'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {showPasteBox && (
            <View style={{ gap: 8, marginTop: 8 }}>
              <TextInput
                style={styles.pasteInput}
                value={pasteInput}
                onChangeText={setPasteInput}
                placeholder="학교 안내문에서 개설 과목을 복사해 붙여넣으세요 (예: 미적분Ⅱ, 확률과 통계, 정보)"
                placeholderTextColor={COLORS.muted}
                multiline
              />
              <View style={styles.rowBetween}>
                {(savedState.customOfferedNames.length > 0 ||
                  Object.keys(savedState.overrides).length > 0) ? (
                  <TouchableOpacity onPress={handleClearCustomCurriculum}>
                    <Text style={styles.mutedLink}>보정 초기화</Text>
                  </TouchableOpacity>
                ) : (
                  <View />
                )}
                <TouchableOpacity
                  style={styles.pasteApplyBtn}
                  onPress={handleApplyPastedCurriculum}
                  activeOpacity={0.82}
                >
                  <Text style={styles.pasteApplyText}>개설 과목 반영</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* 2) 전공별 핵심·일반 권장 과목 카드 리스트 */}
      {(['core', 'recommended'] as const).map((level) => {
        const items = recommendations
          .filter((r) => r.level === level)
          .sort((a, b) => {
            const aCount = getMatchedUniTags(a, savedState.targetUniversities, dynamicUniMap).length;
            const bCount = getMatchedUniTags(b, savedState.targetUniversities, dynamicUniMap).length;
            return bCount - aCount;
          });
        if (items.length === 0) return null;
        return (
          <View key={level} style={{ gap: 10 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                {level === 'core' ? '핵심 권장 과목' : '일반 권장 과목'}
              </Text>
              {level === 'core' ? (
                <Text style={styles.accentLink}>
                  내 플랜 {pickedCoreCount}/{coreItems.length} 담음
                </Text>
              ) : (
                <Text style={styles.mutedLink}>총 {totalPickedCount}과목 선택</Text>
              )}
            </View>

            {items.map((item) => {
              const isPicked = savedState.pickedIds.includes(item.id);
              const matchedNeis = matchesSubjectPool(item, neisSubjects);
              const matchedCustom = matchesSubjectPool(item, savedState.customOfferedNames);
              const autoOffered = matchedNeis || matchedCustom;
              const override = savedState.overrides[item.id];
              const uniTags = getMatchedUniTags(
                item,
                savedState.targetUniversities,
                dynamicUniMap
              );

              const status: 'neis' | 'offered' | 'unavailable' | 'unknown' =
                override === 'unavailable'
                  ? 'unavailable'
                  : override === 'offered' || matchedCustom
                  ? 'offered'
                  : matchedNeis
                  ? 'neis'
                  : 'unknown';

              return (
                <View
                  key={item.id}
                  style={[styles.subjectCard, isPicked && styles.subjectCardPicked]}
                >
                  <View style={styles.subjectTopRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.subjectName}>{item.name}</Text>
                      <Text style={styles.subjectSub}>
                        {item.legacyLabel ? `${item.legacyLabel} · ` : ''}
                        {item.category} · {item.gradeHint}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.pickPill, isPicked && styles.pickPillActive]}
                      onPress={() => togglePick(item.id)}
                      activeOpacity={0.78}
                    >
                      <Text style={[styles.pickPillText, isPicked && styles.pickPillTextActive]}>
                        {isPicked ? '✓ 담음' : '+ 담기'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {uniTags.length > 0 && (
                    <View style={styles.uniTagWrap}>
                      {uniTags.map(({ uni, tag }) => (
                        <View
                          key={`${item.id}-${uni}`}
                          style={[
                            styles.uniTagPill,
                            tag === '핵심' ? styles.uniTagCore : styles.uniTagRec,
                          ]}
                        >
                          <Text
                            style={[
                              styles.uniTagText,
                              tag === '핵심' ? { color: COLORS.accent } : { color: COLORS.ink },
                            ]}
                          >
                            {uni} {tag}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <Text style={styles.reasonText}>{item.reason}</Text>

                  <TouchableOpacity
                    onPress={() => cycleAvailability(item.id, autoOffered)}
                    activeOpacity={0.7}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    <Text
                      style={[
                        styles.availText,
                        status === 'neis' || status === 'offered'
                          ? { color: '#15803d' }
                          : status === 'unavailable'
                          ? { color: '#b45309' }
                          : { color: COLORS.muted },
                      ]}
                    >
                      {status === 'neis'
                        ? 'NEIS 개설 확인'
                        : status === 'offered'
                        ? '우리 학교 개설 확인'
                        : status === 'unavailable'
                        ? '미개설 → 공동교육과정 · 온라인학교 수강 추천'
                        : '개설 여부 탭하여 체크'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        );
      })}

      <Text style={styles.disclaimer}>
        * 주요 대학 2028 대입 전공 연계 과목 안내 기준입니다. 최종 개설 여부는 학교 편제표를 확인하세요.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  accentLink: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.accent,
  },
  mutedLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  selectedUniWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  selectedUniChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  selectedUniText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  uniHintText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.muted,
    lineHeight: 17,
  },
  uniPresetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
  },
  uniPresetChipActive: {
    backgroundColor: COLORS.accent,
  },
  uniPresetText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  uniPresetTextActive: {
    color: '#ffffff',
  },
  customUniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customUniInput: {
    flex: 1,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 7,
    paddingHorizontal: 2,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  customUniAddBtn: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9,
  },
  customUniAddText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  neisStrip: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  neisStripText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
    flex: 1,
  },
  pasteInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 10,
    minHeight: 60,
    fontSize: 12,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
  pasteApplyBtn: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  pasteApplyText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subjectCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    gap: 9,
  },
  subjectCardPicked: {
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  subjectTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  subjectName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  subjectSub: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.muted,
  },
  pickPill: {
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  pickPillActive: {
    backgroundColor: COLORS.accent,
  },
  pickPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.ink,
  },
  pickPillTextActive: {
    color: '#ffffff',
  },
  uniTagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  uniTagPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  uniTagCore: {
    backgroundColor: '#faeeea',
  },
  uniTagRec: {
    backgroundColor: COLORS.sageCard,
  },
  uniTagText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  reasonText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.muted,
    lineHeight: 18,
  },
  availText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  disclaimer: {
    fontSize: 11,
    color: COLORS.muted,
    lineHeight: 16,
    paddingHorizontal: 2,
  },
});
