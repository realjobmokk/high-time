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
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { School } from '../types';
import { COLORS } from '../theme/colors';
import { fetchNeisSchoolElectives } from '../services/neisService';
import {
  NormalizedUniCurriculum,
  fetchUniversityElectivesFromDb,
  computeElectiveMatchSummary,
} from '../services/electiveDbService';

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

/** 대한민국 실제 4년제 대학교·과기원·교대 공식 검증 목록 */
const KOREA_UNIVERSITIES: string[] = [
  // 서울 주요 대학
  '서울대', '연세대', '고려대', '서강대', '성균관대', '한양대', '중앙대', '경희대',
  '한국외대', '서울시립대', '이화여대', '건국대', '동국대', '홍익대', '숙명여대',
  '국민대', '숭실대', '세종대', '광운대', '명지대', '상명대', '서울과기대', '성신여대',
  '덕성여대', '동덕여대', '서울여대', '한성대', '서경대', '삼육대', '한국체대', '한예종',
  // 과학기술원
  'KAIST', '포스텍', 'UNIST', 'GIST', 'DGIST', '한국에너지공대',
  // 경기·인천 수도권 대학
  '인하대', '아주대', '가천대', '단국대', '가톨릭대', '한국항공대', '인천대', '경기대',
  '한양대(에리카)', '한국공학대', '수원대', '강남대', '용인대', '을지대', '차의과학대',
  '성결대', '안양대', '협성대', '평택대', '한신대', '대진대', '신한대', '중부대',
  // 지방 거점 국립대 및 주요 국립대
  '부산대', '경북대', '충남대', '전남대', '충북대', '전북대', '강원대', '경상국립대',
  '제주대', '부경대', '한국해양대', '공주대', '금오공대', '한밭대', '창원대', '군산대',
  '목포대', '순천대', '안동대', '강릉원주대', '한국교통대', '경국대',
  // 교육대 및 사범 특화
  '서울교대', '경인교대', '한국교원대', '부산교대', '대구교대', '광주교대',
  '전주교대', '청주교대', '공주교대', '춘천교대', '진주교대',
  // 충청·강원·영남·호남 주요 사립대
  '연세대(미래)', '고려대(세종)', '한림대', '영남대', '계명대', '동아대', '동의대',
  '인제대', '울산대', '조선대', '원광대', '전주대', '우석대', '순천향대', '백석대',
  '호서대', '한남대', '배재대', '목원대', '대전대', '우송대', '건양대', '청주대',
  '선문대', '남서울대', '한서대', '한동대', '대구대', '대구가톨릭대', '경성대', '신라대',
];

/** 자주 쓰는 별칭/풀네임 → 표준 대학명 매핑 */
const UNI_ALIAS_MAP: Record<string, string> = {
  설대: '서울대',
  연대: '연세대',
  고대: '고려대',
  성대: '성균관대',
  성균관: '성균관대',
  중대: '중앙대',
  외대: '한국외대',
  한국외국어대: '한국외대',
  시립대: '서울시립대',
  이대: '이화여대',
  건대: '건국대',
  동대: '동국대',
  홍대: '홍익대',
  숙대: '숙명여대',
  과기대: '서울과기대',
  서울과학기술대: '서울과기대',
  카이스트: 'KAIST',
  한국과학기술원: 'KAIST',
  포공: '포스텍',
  포항공대: '포스텍',
  포항공과대: '포스텍',
  postech: '포스텍',
  유니스트: 'UNIST',
  울산과학기술원: 'UNIST',
  지스트: 'GIST',
  광주과학기술원: 'GIST',
  디지스트: 'DGIST',
  대구경북과학기술원: 'DGIST',
  켄텍: '한국에너지공대',
  kentech: '한국에너지공대',
  교원대: '한국교원대',
  항공대: '한국항공대',
  에리카: '한양대(에리카)',
};

function normalizeUniQuery(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/대학교$/g, '대')
    .toLowerCase();
}

/** 입력값이 실제 등록된 대한민국 대학교인지 검증하고 표준 대학명 반환 (없으면 null) */
function resolveValidUniversity(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const norm = normalizeUniQuery(trimmed);

  // 1) 별칭 정확 매칭
  for (const [alias, canonical] of Object.entries(UNI_ALIAS_MAP)) {
    if (normalizeUniQuery(alias) === norm) return canonical;
  }
  // 2) 공식 목록 정확 매칭 (예: '서울대', '서울대학교', 'KAIST')
  const exact = KOREA_UNIVERSITIES.find((u) => normalizeUniQuery(u) === norm);
  if (exact) return exact;

  // 3) '학교' 빼고 매칭 (예: '서울'은 모호하므로 최소 2글자 + '대' 붙여서 정확 매칭)
  const withDae = KOREA_UNIVERSITIES.find((u) => normalizeUniQuery(u) === `${norm}대`);
  if (withDae) return withDae;

  return null;
}

/** 검색어로 실제 대학교 자동완성 목록 반환 */
function searchUniversities(query: string, exclude: string[]): string[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, '');
  if (!q) return [];
  const qNoSchool = q.replace(/대학교$/g, '대');
  const excludedSet = new Set(exclude);

  // 별칭에서 매칭되는 대학 우선
  const matched = new Set<string>();
  for (const [alias, canonical] of Object.entries(UNI_ALIAS_MAP)) {
    if (!excludedSet.has(canonical) && alias.toLowerCase().includes(qNoSchool)) {
      matched.add(canonical);
    }
  }
  for (const uni of KOREA_UNIVERSITIES) {
    if (excludedSet.has(uni)) continue;
    const uLow = uni.toLowerCase();
    const uFull = uLow.endsWith('대') ? `${uLow}학교` : uLow;
    if (uLow.includes(qNoSchool) || uFull.includes(q)) {
      matched.add(uni);
    }
  }
  return Array.from(matched).slice(0, 6);
}

const TARGET_UNI_PRESETS: string[] = KOREA_UNIVERSITIES;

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

/** 2028학년도 전공 연계 권장과목 공식 발표(또는 특화 기준) 반영 대학 목록 */
const OFFICIAL_PUBLISHED_UNIS = new Set<string>([
  '서울대', '연세대', '고려대', '경희대', '성균관대', '중앙대', '한양대',
  '서강대', '서울시립대', '건국대', '부산대', '경북대',
  'KAIST', '포스텍', 'UNIST', 'GIST', 'DGIST', '한국에너지공대',
  '한국외대', '서울교대', '경인교대', '한국교원대', '홍익대', '한예종',
]);

/** 대학별 공식 발표 기반(서울대·5개대 공동연구·거점국립대·과기원·교대·외대 특화) 실제 권장과목 생성 */
function getUniversityRequiredSubjects(
  uni: string,
  majorKey: MajorTrackKey
): { name: string; legacyAliases: string[]; category: '일반선택' | '진로선택' | '융합선택'; level: 'core' | 'recommended'; isOfficial: boolean }[] {
  const isOfficial = OFFICIAL_PUBLISHED_UNIS.has(uni);
  const s = (
    name: string,
    level: 'core' | 'recommended',
    category: '일반선택' | '진로선택' | '융합선택' = '일반선택',
    legacyAliases: string[] = []
  ) => ({ name, level, category, legacyAliases: [name, ...legacyAliases], isOfficial });

  // 1) 과학기술원 (이공계 특화 — 수학·물리·화학·정보 심화 중심)
  if (['KAIST', '포스텍', 'UNIST', 'GIST', 'DGIST', '한국에너지공대'].includes(uni)) {
    return [
      s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
      s('기하', 'core', '진로선택', ['기하']),
      s('물리학', 'core', '일반선택', ['물리학Ⅰ']),
      s('역학과 에너지', 'core', '진로선택', ['물리학Ⅱ']),
      s('화학', 'core', '일반선택', ['화학Ⅰ']),
      s('전자기와 양자', 'recommended', '진로선택', ['물리학Ⅱ']),
      s('정보', 'recommended', '일반선택', ['정보']),
      s('확률과 통계', 'recommended', '일반선택', ['확률과 통계']),
    ];
  }

  // 2) 교육대학교 (초등교육·전 과목 균형 + 교육·심리)
  if (uni.endsWith('교대') || uni === '한국교원대') {
    return [
      s('화법과 언어', 'core', '일반선택', ['화법과 작문', '언어와 매체']),
      s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
      s('사회·문화', 'core', '일반선택', ['사회·문화']),
      s('윤리와 사상', 'core', '일반선택', ['윤리와 사상', '생활과 윤리']),
      s('교육학', 'recommended', '융합선택', ['교육학']),
      s('심리학', 'recommended', '융합선택', ['심리학']),
      s('생명과학', 'recommended', '일반선택', ['생명과학Ⅰ']),
    ];
  }

  // 3) 외국어 특화 (한국외대)
  if (uni === '한국외대') {
    if (majorKey === 'cs_ai' || majorKey === 'eng_sci') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
        s('정보', 'core', '일반선택', ['정보']),
        s('심화 영어', 'recommended', '진로선택', ['심화 영어']),
        s('인공지능 기초', 'recommended', '진로선택', ['인공지능 기초']),
      ];
    }
    return [
      s('심화 영어', 'core', '진로선택', ['심화 영어', '영어 독해와 작문']),
      s('제2외국어', 'core', '진로선택', ['중국어', '일본어', '프랑스어', '독일어', '스페인어']),
      s('세계사', 'core', '일반선택', ['세계사']),
      s('사회·문화', 'recommended', '일반선택', ['사회·문화']),
      s('정치와 법', 'recommended', '일반선택', ['정치와 법']),
      s('경제', 'recommended', '일반선택', ['경제']),
    ];
  }

  // 4) 예술·디자인 특화 (한예종, 홍익대 예체능)
  if (uni === '한예종' || (uni === '홍익대' && majorKey === 'art_design')) {
    return [
      s('미술 창작', 'core', '진로선택', ['미술 창작', '미술']),
      s('디자인 일반', 'core', '진로선택', ['디자인 일반', '조형']),
      s('미디어 콘텐츠', 'core', '융합선택', ['미디어']),
      s('사회·문화', 'recommended', '일반선택', ['사회·문화']),
      s('세계사', 'recommended', '일반선택', ['세계사']),
    ];
  }

  // 5) 종합대학별 실제 입학처 차이 반영 (서울대·연세대·고려대·서강대·성균관대·한양대 등)
  if (majorKey === 'cs_ai') {
    if (uni === '서울대') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('기하', 'core', '진로선택', ['기하']),
        s('확률과 통계', 'recommended', '일반선택', ['확률과 통계']),
        s('물리학', 'recommended', '일반선택', ['물리학Ⅰ']),
        s('정보', 'recommended', '일반선택', ['정보']),
      ];
    }
    if (uni === '연세대') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
        s('물리학', 'core', '일반선택', ['물리학Ⅰ']),
        s('기하', 'recommended', '진로선택', ['기하']),
        s('정보', 'recommended', '일반선택', ['정보']),
      ];
    }
    if (uni === '고려대') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
        s('정보', 'core', '일반선택', ['정보']),
        s('인공지능 수학', 'recommended', '진로선택', ['인공지능 수학', '인공지능 기초']),
        s('기하', 'recommended', '진로선택', ['기하']),
      ];
    }
    if (uni === '성균관대' || uni === '한양대') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('정보', 'core', '일반선택', ['정보']),
        s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
        s('인공지능 기초', 'recommended', '진로선택', ['인공지능 기초']),
        s('물리학', 'recommended', '일반선택', ['물리학Ⅰ']),
      ];
    }
    if (uni === '서강대' || uni === '서울시립대') {
      return [
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('기하', 'recommended', '진로선택', ['기하']),
        s('확률과 통계', 'recommended', '일반선택', ['확률과 통계']),
        s('물리학', 'recommended', '일반선택', ['물리학Ⅰ']),
        s('정보', 'recommended', '일반선택', ['정보']),
      ];
    }
  }

  if (majorKey === 'med_bio') {
    if (uni === '서울대') {
      return [
        s('생명과학', 'core', '일반선택', ['생명과학Ⅰ']),
        s('화학', 'core', '일반선택', ['화학Ⅰ']),
        s('세포와 물질대사', 'core', '진로선택', ['생명과학Ⅱ']),
        s('생물의 유전', 'core', '진로선택', ['생명과학Ⅱ']),
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('기하', 'recommended', '진로선택', ['기하']),
        s('물질과 에너지', 'recommended', '진로선택', ['화학Ⅱ']),
      ];
    }
    if (uni === '중앙대') {
      return [
        s('생명과학', 'core', '일반선택', ['생명과학Ⅰ']),
        s('화학', 'core', '일반선택', ['화학Ⅰ']),
        s('물질과 에너지', 'core', '진로선택', ['화학Ⅱ']),
        s('화학 반응의 세계', 'core', '진로선택', ['화학Ⅱ']),
        s('세포와 물질대사', 'core', '진로선택', ['생명과학Ⅱ']),
        s('생물의 유전', 'core', '진로선택', ['생명과학Ⅱ']),
      ];
    }
    if (uni === '연세대' || uni === '고려대' || uni === '성균관대' || uni === '경희대') {
      return [
        s('생명과학', 'core', '일반선택', ['생명과학Ⅰ']),
        s('화학', 'core', '일반선택', ['화학Ⅰ']),
        s('미적분Ⅱ', 'core', '진로선택', ['미적분']),
        s('기하', 'recommended', '진로선택', ['기하']),
        s('세포와 물질대사', 'core', '진로선택', ['생명과학Ⅱ']),
        s('확률과 통계', 'recommended', '일반선택', ['확률과 통계']),
      ];
    }
  }

  if (majorKey === 'hum_soc' && uni === '서울대') {
    return [
      s('제2외국어', 'core', '진로선택', ['중국어', '일본어', '프랑스어', '독일어', '스페인어']),
      s('사회·문화', 'recommended', '일반선택', ['사회·문화']),
      s('정치와 법', 'recommended', '일반선택', ['정치와 법']),
      s('세계사', 'recommended', '일반선택', ['세계사']),
      s('윤리와 사상', 'recommended', '일반선택', ['윤리와 사상']),
    ];
  }

  if (majorKey === 'biz_econ') {
    if (uni === '서울대') {
      return [
        s('미적분Ⅰ', 'core', '일반선택', ['수학Ⅱ', '미적분']),
        s('확률과 통계', 'core', '일반선택', ['확률과 통계']),
        s('경제', 'recommended', '일반선택', ['경제']),
        s('경제 수학', 'recommended', '진로선택', ['경제 수학']),
        s('제2외국어', 'recommended', '진로선택', ['중국어', '일본어']),
      ];
    }
  }

  // 그 외 대학: 공식 발표 대학(부산대·경북대·건국대 등)은 공식, 미발표 대학(울산대 등)은 계열 표준 참고로 구분
  const base = MAJOR_ELECTIVE_DB[majorKey] || MAJOR_ELECTIVE_DB.general;
  return base.map((item) => ({
    name: item.name,
    legacyAliases: item.legacyAliases,
    category: item.category,
    level: item.level,
    isOfficial,
  }));
}

/** 사용자가 설정한 목표 대학 중 해당 과목을 원하는 대학 배지 목록 추출 (Supabase DB 우선, 내장 DB 폴백) */
function getMatchedUniTags(
  item: ElectiveRecommendation,
  targetUniversities: string[],
  dbUniMap: Record<string, NormalizedUniCurriculum>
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
    const dyn = dbUniMap[uni];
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

    // DB 미등록 대학은 내장 대학별 DB 우선 → 없으면 계열 표준 권장과목 매핑
    const exact = prefMap[uni];
    if (exact) {
      result.push({ uni, tag: exact });
    } else if (KOREA_UNIVERSITIES.includes(uni)) {
      result.push({ uni, tag: item.level === 'core' ? '핵심' : '권장' });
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
  const defaultTrack = useMemo(() => resolveMajorTrack(targetMajor), [targetMajor]);
  const [selectedMajorKey, setSelectedMajorKey] = useState<MajorTrackKey>(defaultTrack.key);
  const [showMajorPicker, setShowMajorPicker] = useState(false);

  const MAJOR_TRACK_OPTIONS: { key: MajorTrackKey; label: string }[] = [
    { key: 'cs_ai', label: '컴퓨터·IT·인공지능' },
    { key: 'med_bio', label: '의약학·생명·간호' },
    { key: 'eng_sci', label: '자연·공학계열' },
    { key: 'biz_econ', label: '경영·경제·상경' },
    { key: 'hum_soc', label: '인문·사회·법행정' },
    { key: 'edu', label: '교육·사범계열' },
    { key: 'art_design', label: '예체능·미디어·디자인' },
    { key: 'general', label: '자유전공·융합' },
  ];

  const majorTrack = useMemo(
    () =>
      MAJOR_TRACK_OPTIONS.find((m) => m.key === selectedMajorKey) || defaultTrack,
    [selectedMajorKey, defaultTrack]
  );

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
              ? Array.from(
                  new Set(
                    parsed.targetUniversities
                      .map((u: unknown) => resolveValidUniversity(String(u || '')))
                      .filter((u: string | null): u is string => Boolean(u))
                  )
                )
              : [],
          };
        }
      }
    } catch {}
    return { pickedIds: [], overrides: {}, customOfferedNames: [], targetUniversities: [] };
  });

  // Supabase `university_electives` 테이블에서 목표 대학별 공식 권장과목 직접 조회
  const [dynamicUniMap, setDynamicUniMap] = useState<Record<string, NormalizedUniCurriculum>>({});
  const [loadingUnis, setLoadingUnis] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const unis = savedState.targetUniversities;
    if (unis.length === 0) {
      setDynamicUniMap({});
      setLoadingUnis([]);
      return;
    }

    setLoadingUnis(unis);
    fetchUniversityElectivesFromDb(unis, majorTrack.key).then((dbMap) => {
      if (cancelled) return;
      setDynamicUniMap(dbMap);
      setLoadingUnis([]);
    });

    return () => {
      cancelled = true;
    };
  }, [savedState.targetUniversities, majorTrack.key]);

  // 대학교 중심 권장 과목 산출: 목표 대학이 있으면 그 대학들이 실제로 요구하는 과목만 동적 구성
  const recommendations = useMemo(() => {
    if (savedState.targetUniversities.length === 0) {
      return baseRecommendations.map((item) => ({
        ...item,
        _directUniBadges: [] as { uni: string; tag: '핵심' | '권장' }[],
      }));
    }

    type UniRecItem = ElectiveRecommendation & {
      _directUniBadges: { uni: string; tag: '핵심' | '권장' }[];
    };
    const merged: UniRecItem[] = [];

    const addOrMerge = (
      uni: string,
      name: string,
      tag: '핵심' | '권장',
      category: '일반선택' | '진로선택' | '융합선택',
      legacyAliases: string[],
      reason: string
    ) => {
      const norm = normalizeMatchText(name);
      const existing = merged.find((m) =>
        [m.name, ...m.legacyAliases]
          .map(normalizeMatchText)
          .some((t) => t === norm || t.includes(norm) || norm.includes(t))
      );
      if (existing) {
        if (!existing._directUniBadges.some((b) => b.uni === uni)) {
          existing._directUniBadges.push({ uni, tag });
        }
        if (tag === '핵심') existing.level = 'core';
      } else {
        merged.push({
          id: `uni-${norm}`,
          name,
          legacyAliases: legacyAliases.length > 0 ? legacyAliases : [name],
          category,
          level: tag === '핵심' ? 'core' : 'recommended',
          gradeHint: '2~3학년',
          reason,
          _directUniBadges: [{ uni, tag }],
        });
      }
    };

    for (const uni of savedState.targetUniversities) {
      const dyn = dynamicUniMap[uni];
      if (dyn && (dyn.core.length > 0 || dyn.recommended.length > 0)) {
        for (const c of dyn.core) {
          addOrMerge(
            uni,
            c.name,
            '핵심',
            c.category,
            c.aliases,
            `${uni} ${dyn.department || majorTrack.label} 핵심 권장`
          );
        }
        for (const r of dyn.recommended) {
          addOrMerge(
            uni,
            r.name,
            '권장',
            r.category,
            r.aliases,
            `${uni} ${dyn.department || majorTrack.label} 일반 권장`
          );
        }
      } else {
        const uniSubjects = getUniversityRequiredSubjects(uni, majorTrack.key);
        for (const subj of uniSubjects) {
          addOrMerge(
            subj.isOfficial ? uni : '계열 표준',
            subj.name,
            subj.level === 'core' ? '핵심' : '권장',
            subj.category,
            subj.legacyAliases,
            subj.isOfficial
              ? `${uni} ${majorTrack.label} ${subj.level === 'core' ? '핵심' : '일반'} 권장`
              : `${majorTrack.label} 2028 계열 표준 권장`
          );
        }
      }
    }

    return merged;
  }, [baseRecommendations, savedState.targetUniversities, dynamicUniMap, majorTrack.key, majorTrack.label]);

  // 공식 권장과목 DB(Supabase + 공식 발표 대학)에 아직 없는 대학 목록
  const unofficialUnis = useMemo(
    () =>
      savedState.targetUniversities.filter((uni) => {
        const dyn = dynamicUniMap[uni];
        const hasDb = Boolean(dyn && (dyn.core.length > 0 || dyn.recommended.length > 0));
        return !hasDb && !OFFICIAL_PUBLISHED_UNIS.has(uni);
      }),
    [savedState.targetUniversities, dynamicUniMap]
  );

  const [showUniPicker, setShowUniPicker] = useState(false);
  const [customUniInput, setCustomUniInput] = useState('');
  const [uniErrorMsg, setUniErrorMsg] = useState('');

  const toggleTargetUni = (uniName: string) => {
    setUniErrorMsg('');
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
    const validUni = resolveValidUniversity(trimmed);
    if (!validUni) {
      // 정확히 일치하지 않지만 자동완성 결과가 딱 1개뿐이면 그 대학으로 자동 선택
      const suggestions = searchUniversities(trimmed, savedState.targetUniversities);
      if (suggestions.length === 1) {
        toggleTargetUni(suggestions[0]);
        setCustomUniInput('');
        setUniErrorMsg('');
        return;
      }
      setUniErrorMsg('등록된 대학교를 찾을 수 없어요. 검색 결과에서 선택해 주세요.');
      return;
    }
    if (savedState.targetUniversities.includes(validUni)) {
      setUniErrorMsg(`이미 '${validUni}'가 등록되어 있어요.`);
      return;
    }
    setSavedState((prev) => ({
      ...prev,
      targetUniversities: [...prev.targetUniversities, validUni],
    }));
    setCustomUniInput('');
    setUniErrorMsg('');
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
  const [filterTab, setFilterTab] = useState<'all' | 'core' | 'picked'>('all');
  const coreItems = recommendations.filter((r) => r.level === 'core');
  const pickedCoreCount = coreItems.filter((r) => savedState.pickedIds.includes(r.id)).length;
  const totalPickedCount = recommendations.filter((r) =>
    savedState.pickedIds.includes(r.id)
  ).length;

  const enrichedItems = useMemo(() => {
    const combinedPool = [...neisSubjects, ...savedState.customOfferedNames];
    const list = recommendations.map((item) => {
      const autoOffered = matchesSubjectPool(item, combinedPool);
      const override = savedState.overrides[item.id];
      const status: 'offered' | 'unavailable' | 'unknown' = override
        ? override
        : autoOffered
        ? 'offered'
        : 'unknown';
      const uniBadges =
        item._directUniBadges && item._directUniBadges.length > 0
          ? item._directUniBadges
          : getMatchedUniTags(item, savedState.targetUniversities, dynamicUniMap);
      const picked = savedState.pickedIds.includes(item.id);
      const uniCoreCount = uniBadges.filter((u) => u.tag === '핵심').length;
      const uniRecCount = uniBadges.filter((u) => u.tag === '권장').length;
      // 목표 대학이 하나라도 '핵심'으로 요구하면 핵심 과목으로 승격
      const effectiveLevel: 'core' | 'recommended' =
        uniCoreCount > 0 ? 'core' : item.level;
      return {
        ...item,
        level: effectiveLevel,
        availability: { status, autoOffered },
        uniBadges,
        picked,
        _score: uniCoreCount * 100 + uniRecCount * 20 + (effectiveLevel === 'core' ? 10 : 0),
      };
    });

    // 목표 대학이 설정되어 있으면 목표 대학이 핵심/권장하는 과목 순으로 정렬
    if (savedState.targetUniversities.length > 0) {
      list.sort((a, b) => b._score - a._score);
    }
    return list;
  }, [
    recommendations,
    neisSubjects,
    savedState.customOfferedNames,
    savedState.overrides,
    savedState.targetUniversities,
    savedState.pickedIds,
    dynamicUniMap,
  ]);

  const matchSummary = useMemo(
    () => computeElectiveMatchSummary(enrichedItems),
    [enrichedItems]
  );

  const filteredItems = useMemo(() => {
    if (filterTab === 'core') return enrichedItems.filter((i) => i.level === 'core');
    if (filterTab === 'picked') return enrichedItems.filter((i) => i.picked);
    return enrichedItems;
  }, [enrichedItems, filterTab]);

  return (
    <View style={{ gap: 18 }}>
      {/* 1) 목표 대학 히어로 배너 카드 (시그니처 레드 — 아래 과목 리스트와 확실한 구분) */}
      <View style={styles.uniHeroCard}>
        <View style={styles.rowBetween}>
          <TouchableOpacity
            style={styles.majorBadge}
            onPress={() => setShowMajorPicker(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.majorBadgeText}>{majorTrack.label}</Text>
            <Ionicons name="chevron-down" size={13} color="#ffffff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.uniHeroAddBtn}
            onPress={() => setShowUniPicker(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="create-outline" size={14} color={COLORS.accent} />
            <Text style={styles.uniHeroAddText}>목표 편집</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.uniHeroTitle}>내 목표 대학</Text>

        <View style={styles.uniChipWrap}>
          {savedState.targetUniversities.length === 0 ? (
            <TouchableOpacity
              style={styles.uniAddGhost}
              onPress={() => setShowUniPicker(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={18} color="#ffffff" />
              <Text style={styles.uniAddGhostText}>목표 대학을 선택해 보세요</Text>
            </TouchableOpacity>
          ) : (
            savedState.targetUniversities.map((uni) => (
              <View key={`sel-${uni}`} style={styles.uniChip}>
                <Text style={styles.uniChipText}>{uni}</Text>
              </View>
            ))
          )}
        </View>

        {savedState.targetUniversities.length > 0 && matchSummary.coreTotal > 0 && (
          <View style={styles.heroProgressWrap}>
            <View style={styles.rowBetween}>
              <Text style={styles.heroProgressLabel}>
                핵심 권장 {matchSummary.corePicked}/{matchSummary.coreTotal}
              </Text>
              <Text style={styles.heroProgressPct}>{matchSummary.corePercent}%</Text>
            </View>
            <View style={styles.heroProgressTrack}>
              <View
                style={[
                  styles.heroProgressFill,
                  { width: `${matchSummary.corePercent}%` },
                ]}
              />
            </View>
          </View>
        )}

        {loadingUnis.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <ActivityIndicator size="small" color="#ffffff" />
            <Text style={styles.loadingText}>권장과목 불러오는 중...</Text>
          </View>
        )}
      </View>

      {/* 2) 필터 바 + 학교 편제표 설정 */}
      <View style={styles.rowBetween}>
        <View style={styles.filterRow}>
          {(
            [
              { key: 'all', label: '전체' },
              { key: 'core', label: '핵심' },
              { key: 'picked', label: `담음 ${totalPickedCount}` },
            ] as const
          ).map((f) => {
            const active = filterTab === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilterTab(f.key)}
                activeOpacity={0.75}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.schoolBtn}
          onPress={() => setShowPasteBox(true)}
          activeOpacity={0.75}
        >
          <Ionicons name="school-outline" size={14} color={COLORS.ink} />
          <Text style={styles.schoolBtnText}>
            {neisLoading ? '조회 중' : '우리학교'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 공식 발표 미등록 대학이 있을 때 정직하게 계열 표준 참고 안내 */}
      {unofficialUnis.length > 0 && (
        <View style={styles.unofficialNotice}>
          <Ionicons name="information-circle-outline" size={15} color={COLORS.muted} />
          <Text style={styles.unofficialNoticeText} numberOfLines={2}>
            {unofficialUnis.join(', ')} 공식 자료 미등록 · 계열 표준 권장과목 표시
          </Text>
        </View>
      )}

      {/* 3) 과목 리스트 카드 (초간결 2줄 행 + 동그란 담기 토글) */}
      <View style={styles.listCard}>
        {filteredItems.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {filterTab === 'picked'
                ? '아직 담은 과목이 없어요'
                : '표시할 과목이 없어요'}
            </Text>
          </View>
        ) : (
          filteredItems.map((item, idx) => {
            const avail = item.availability;
            const isOffered = avail.status === 'offered';
            const isUnavailable = avail.status === 'unavailable';
            const topUnis = item.uniBadges.slice(0, 2);

            return (
              <View
                key={item.id}
                style={[
                  styles.subjectRow,
                  idx < filteredItems.length - 1 && styles.subjectRowDivider,
                ]}
              >
                <TouchableOpacity
                  style={styles.subjectMain}
                  onPress={() => cycleAvailability(item.id, avail.autoOffered)}
                  activeOpacity={0.7}
                >
                  <View style={styles.subjectTitleRow}>
                    <Text style={styles.subjectName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View
                      style={[
                        styles.levelDotTag,
                        item.level === 'core'
                          ? { backgroundColor: '#faeeea' }
                          : { backgroundColor: COLORS.sageCard },
                      ]}
                    >
                      <Text
                        style={[
                          styles.levelDotTagText,
                          item.level === 'core'
                            ? { color: COLORS.accent }
                            : { color: COLORS.muted },
                        ]}
                      >
                        {item.level === 'core' ? '핵심' : '권장'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.subjectSubRow}>
                    <Text
                      style={[
                        styles.availLabel,
                        isOffered && { color: '#15803d' },
                        isUnavailable && { color: '#b45309' },
                      ]}
                    >
                      {isOffered ? '개설' : isUnavailable ? '미개설' : '개설 미확인'}
                    </Text>
                    {topUnis.length > 0 && (
                      <Text style={styles.uniMiniText} numberOfLines={1}>
                        · {topUnis.map((u) => `${u.uni} ${u.tag}`).join(' · ')}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pickCircle, item.picked && styles.pickCircleActive]}
                  onPress={() => togglePick(item.id)}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={item.picked ? 'checkmark' : 'add'}
                    size={16}
                    color={item.picked ? '#ffffff' : COLORS.ink}
                  />
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      {/* ===== 바텀시트 1: 목표 대학 편집 (검색 추가 + 내 목표 대학 삭제 관리) ===== */}
      <Modal
        visible={showUniPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowUniPicker(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowUniPicker(false)}>
          <Pressable style={[styles.sheetBox, { height: '66%' }]} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>목표 대학 편집</Text>
              <TouchableOpacity onPress={() => setShowUniPicker(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            {/* 대학 검색 / 추가 바 */}
            <View style={{ gap: 6, flexShrink: 0 }}>
              <View style={styles.searchAddBox}>
                <Ionicons name="search-outline" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchAddInput}
                  value={customUniInput}
                  onChangeText={(txt) => {
                    setCustomUniInput(txt);
                    if (uniErrorMsg) setUniErrorMsg('');
                  }}
                  placeholder="대학교 검색 (예: 서울대, 연세대, 부산대)"
                  placeholderTextColor={COLORS.muted}
                  returnKeyType="done"
                  onSubmitEditing={handleAddCustomUni}
                />
                {customUniInput.trim().length > 0 && (
                  <TouchableOpacity
                    style={styles.searchAddBtn}
                    onPress={handleAddCustomUni}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.searchAddBtnText}>추가</Text>
                  </TouchableOpacity>
                )}
              </View>
              {!!uniErrorMsg && (
                <Text style={styles.uniErrorText}>{uniErrorMsg}</Text>
              )}
            </View>

            {/* 검색어 입력 시에만 뜨는 실제 대학교 자동완성 */}
            {customUniInput.trim().length > 0 && (() => {
              const matches = searchUniversities(customUniInput, savedState.targetUniversities);
              if (matches.length === 0) {
                return (
                  <View style={styles.autoSuggestEmpty}>
                    <Text style={styles.autoSuggestEmptyText}>
                      일치하는 대학교가 없어요
                    </Text>
                  </View>
                );
              }
              return (
                <View style={styles.autoSuggestBox}>
                  {matches.slice(0, 4).map((uni, idx) => (
                    <TouchableOpacity
                      key={`sug-${uni}`}
                      style={[
                        styles.autoSuggestRow,
                        idx < Math.min(matches.length, 4) - 1 && styles.autoSuggestDivider,
                      ]}
                      onPress={() => {
                        toggleTargetUni(uni);
                        setCustomUniInput('');
                        setUniErrorMsg('');
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.autoSuggestText}>{uni}</Text>
                      <Ionicons name="add-circle" size={19} color={COLORS.accent} />
                    </TouchableOpacity>
                  ))}
                </View>
              );
            })()}

            {/* 내가 추가한 목표 대학 리스트 (삭제 관리) */}
            <View style={{ flex: 1, gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.myUniSectionLabel}>
                  등록된 목표 대학 ({savedState.targetUniversities.length})
                </Text>
              </View>

              {savedState.targetUniversities.length === 0 ? (
                <View style={styles.myUniEmptyBox}>
                  <Ionicons name="school-outline" size={28} color={COLORS.border} />
                  <Text style={styles.myUniEmptyText}>
                    위 검색창에서 목표 대학을 추가해 보세요
                  </Text>
                </View>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ gap: 8, paddingBottom: 6 }}
                >
                  {savedState.targetUniversities.map((uni) => (
                    <View key={`manage-${uni}`} style={styles.myUniRow}>
                      <View style={styles.myUniLeft}>
                        <View style={styles.myUniIconBadge}>
                          <Ionicons name="school" size={15} color={COLORS.accent} />
                        </View>
                        <Text style={styles.myUniName}>{uni}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.myUniDeleteBtn}
                        onPress={() => toggleTargetUni(uni)}
                        activeOpacity={0.75}
                      >
                        <Ionicons name="trash-outline" size={15} color={COLORS.accent} />
                        <Text style={styles.myUniDeleteText}>삭제</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>

            <TouchableOpacity
              style={styles.sheetDoneBtn}
              onPress={() => setShowUniPicker(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.sheetPrimaryText}>완료</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ===== 바텀시트 2: 우리 학교 개설 과목 보정 ===== */}
      <Modal
        visible={showPasteBox}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPasteBox(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowPasteBox(false)}>
          <Pressable style={styles.sheetBox} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>
                {currentSchool ? currentSchool.name : '우리 학교'} 개설 과목
              </Text>
              <TouchableOpacity onPress={() => setShowPasteBox(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.neisSummaryPill}>
              <Text style={styles.neisSummaryText}>
                {neisLoading
                  ? 'NEIS 시간표 불러오는 중...'
                  : neisSubjects.length > 0
                  ? `NEIS 자동 확인 ${neisSubjects.length}개 과목`
                  : 'NEIS 자동 확인 정보 없음'}
              </Text>
            </View>

            <TextInput
              style={styles.pasteInput}
              value={pasteInput}
              onChangeText={setPasteInput}
              placeholder="학교 선택과목 목록을 붙여넣어 보정할 수 있어요 (예: 미적분, 기하, 물리학)"
              placeholderTextColor={COLORS.muted}
              multiline
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {(savedState.customOfferedNames.length > 0 ||
                Object.keys(savedState.overrides).length > 0) && (
                <TouchableOpacity
                  style={styles.sheetSubBtn}
                  onPress={handleClearCustomCurriculum}
                >
                  <Text style={styles.sheetSubBtnText}>초기화</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.sheetPrimaryBtn}
                onPress={handleApplyPastedCurriculum}
              >
                <Text style={styles.sheetPrimaryText}>적용</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ===== 바텀시트 3: 희망 계열 선택 ===== */}
      <Modal
        visible={showMajorPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMajorPicker(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowMajorPicker(false)}>
          <Pressable style={styles.sheetBox} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>계열 선택</Text>
              <TouchableOpacity onPress={() => setShowMajorPicker(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8 }}>
              {MAJOR_TRACK_OPTIONS.map((opt) => {
                const active = opt.key === majorTrack.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.myUniRow,
                      active && {
                        backgroundColor: '#fef2f2',
                        borderWidth: 1.5,
                        borderColor: COLORS.accent,
                      },
                    ]}
                    onPress={() => {
                      setSelectedMajorKey(opt.key);
                      setShowMajorPicker(false);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.myUniName,
                        active && { color: COLORS.accent },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {active && (
                      <Ionicons name="checkmark-circle" size={20} color={COLORS.accent} />
                    )}
                  </TouchableOpacity>
                );
              })}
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
  uniHeroCard: {
    backgroundColor: COLORS.accent,
    borderRadius: 24,
    padding: 22,
    gap: 14,
  },
  majorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
  },
  majorBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  uniHeroAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  uniHeroAddText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.accent,
  },
  uniHeroTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.5,
  },
  uniChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  uniAddGhost: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderStyle: 'dashed',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
  },
  uniAddGhostText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  uniChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 99,
  },
  uniChipText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.accent,
  },
  loadingText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.88)',
  },
  heroProgressWrap: {
    marginTop: 4,
    gap: 6,
  },
  heroProgressLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.9)',
  },
  heroProgressPct: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroProgressTrack: {
    height: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    overflow: 'hidden',
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#ffffff',
  },

  /* 필터 바 */
  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.surface,
  },
  filterPillActive: {
    backgroundColor: COLORS.accent,
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.ink,
  },
  filterPillTextActive: {
    color: '#ffffff',
  },
  schoolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: COLORS.sageCard,
  },
  schoolBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  unofficialNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.sageCard,
  },
  unofficialNoticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
  },

  /* 과목 리스트 카드 */
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  subjectRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sageCard,
  },
  subjectMain: {
    flex: 1,
    gap: 4,
  },
  subjectTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  subjectName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  levelDotTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  levelDotTagText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  subjectSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  availLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.muted,
  },
  uniMiniText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
    flex: 1,
  },
  pickCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickCircleActive: {
    backgroundColor: COLORS.accent,
  },

  /* 바텀시트 */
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
    gap: 16,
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
  customInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sheetInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  searchAddBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 8,
    height: 48,
    flexShrink: 0,
  },
  searchAddInput: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.ink,
    paddingVertical: 4,
  },
  searchAddBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchAddBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  autoSuggestBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexShrink: 0,
  },
  autoSuggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
  },
  autoSuggestDivider: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  autoSuggestText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  uniErrorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
    paddingHorizontal: 4,
  },
  autoSuggestEmpty: {
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    flexShrink: 0,
  },
  autoSuggestEmptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.muted,
  },
  myUniSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.muted,
  },
  myUniEmptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  myUniEmptyText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.muted,
  },
  myUniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  myUniLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  myUniIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  myUniName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  myUniDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef2f2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  myUniDeleteText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.accent,
  },
  sheetDoneBtn: {
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  neisSummaryPill: {
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  neisSummaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  pasteInput: {
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    padding: 14,
    minHeight: 84,
    textAlignVertical: 'top',
    fontSize: 13.5,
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
});
