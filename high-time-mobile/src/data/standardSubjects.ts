// =============================================================================
// HighTime - 2022 개정 교육과정 공식 선택과목 표준 사전 (2028 대입 기준)
// - 구과목명(미적분2, 물리학Ⅰ 등) 및 오타를 2022 개정 공식 과목명으로 정규화
// =============================================================================

export type ElectiveCategory = '일반선택' | '진로선택' | '융합선택';

export interface StandardSubjectMeta {
  name: string;
  category: ElectiveCategory;
  aliases: string[];
}

export const STANDARD_SUBJECTS: StandardSubjectMeta[] = [
  // 수학
  { name: '대수', category: '일반선택', aliases: ['수학Ⅰ', '수학1', '수1'] },
  { name: '미적분Ⅰ', category: '일반선택', aliases: ['수학Ⅱ', '수학2', '수2', '미적분1'] },
  { name: '확률과 통계', category: '일반선택', aliases: ['확통', '확률과통계'] },
  { name: '미적분Ⅱ', category: '진로선택', aliases: ['미적분', '미적분2', '미적2'] },
  { name: '기하', category: '진로선택', aliases: ['기하와 벡터', '기벡'] },
  { name: '경제 수학', category: '진로선택', aliases: ['경제수학'] },
  { name: '인공지능 수학', category: '진로선택', aliases: ['인공지능수학', 'AI수학'] },

  // 과학
  { name: '물리학', category: '일반선택', aliases: ['물리학Ⅰ', '물리학1', '물리1', '물리'] },
  { name: '역학과 에너지', category: '진로선택', aliases: ['물리학Ⅱ', '물리학2', '물리2', '역학'] },
  { name: '전자기와 양자', category: '진로선택', aliases: ['물리학Ⅱ', '전자기'] },
  { name: '화학', category: '일반선택', aliases: ['화학Ⅰ', '화학1', '화1'] },
  { name: '물질과 에너지', category: '진로선택', aliases: ['화학Ⅱ', '화학2', '화2'] },
  { name: '화학 반응의 세계', category: '진로선택', aliases: ['화학Ⅱ', '화학반응의세계'] },
  { name: '생명과학', category: '일반선택', aliases: ['생명과학Ⅰ', '생명과학1', '생명1', '생1'] },
  { name: '세포와 물질대사', category: '진로선택', aliases: ['생명과학Ⅱ', '생명과학2', '생명2', '생2'] },
  { name: '생물의 유전', category: '진로선택', aliases: ['생명과학Ⅱ', '생물의유전'] },
  { name: '지구과학', category: '일반선택', aliases: ['지구과학Ⅰ', '지구과학1', '지학1'] },
  { name: '지구시스템과학', category: '진로선택', aliases: ['지구과학Ⅱ', '지구과학2'] },
  { name: '행성우주과학', category: '진로선택', aliases: ['지구과학Ⅱ', '천문학'] },

  // 정보·기술
  { name: '정보', category: '일반선택', aliases: ['정보과학', '프로그래밍'] },
  { name: '인공지능 기초', category: '진로선택', aliases: ['인공지능기초', 'AI기초'] },
  { name: '데이터 과학', category: '진로선택', aliases: ['데이터과학', '빅데이터'] },

  // 국어·영어·제2외국어
  { name: '화법과 언어', category: '일반선택', aliases: ['화법과 작문', '언어와 매체', '화작', '언매'] },
  { name: '독서와 작문', category: '일반선택', aliases: ['독서', '작문'] },
  { name: '문학', category: '일반선택', aliases: ['현대문학', '고전문학'] },
  { name: '심화 영어', category: '진로선택', aliases: ['영어 독해와 작문', '심화영어', '심화 영어Ⅰ'] },
  { name: '제2외국어', category: '진로선택', aliases: ['중국어', '일본어', '프랑스어', '독일어', '스페인어'] },

  // 사회·인문·교육
  { name: '사회·문화', category: '일반선택', aliases: ['사회문화', '사문'] },
  { name: '경제', category: '일반선택', aliases: ['경제학'] },
  { name: '정치와 법', category: '일반선택', aliases: ['정치', '법과 정치', '정법'] },
  { name: '윤리와 사상', category: '일반선택', aliases: ['생활과 윤리', '생윤', '윤사'] },
  { name: '세계사', category: '일반선택', aliases: ['동아시아사', '역사'] },
  { name: '세계시민과 지리', category: '일반선택', aliases: ['세계지리', '한국지리'] },
  { name: '사회문제 탐구', category: '융합선택', aliases: ['사회문제탐구'] },
  { name: '교육학', category: '융합선택', aliases: ['교육'] },
  { name: '심리학', category: '융합선택', aliases: ['심리'] },

  // 예술·체육·미디어
  { name: '미술 창작', category: '진로선택', aliases: ['미술창작', '미술'] },
  { name: '디자인 일반', category: '진로선택', aliases: ['디자인일반', '조형'] },
  { name: '미디어 콘텐츠', category: '융합선택', aliases: ['미디어', '영상'] },
  { name: '스포츠 생활', category: '일반선택', aliases: ['체육', '스포츠과학'] },
];

function compactText(s: string): string {
  return s.replace(/\s+/g, '').replace(/[ⅠI1]/g, '1').replace(/[Ⅱ2]/g, '2').toLowerCase();
}

/** 비정형 과목명을 2022 개정 표준 과목 메타데이터로 정규화 */
export function normalizeStandardSubject(rawName: string): StandardSubjectMeta {
  const trimmed = rawName.trim();
  const norm = compactText(trimmed);

  // 1) 표준명 정확 일치
  for (const subj of STANDARD_SUBJECTS) {
    if (compactText(subj.name) === norm) return subj;
  }
  // 2) 별칭 정확 일치
  for (const subj of STANDARD_SUBJECTS) {
    if (subj.aliases.some((a) => compactText(a) === norm)) return subj;
  }
  // 3) 부분 포함 일치
  for (const subj of STANDARD_SUBJECTS) {
    if (norm.includes(compactText(subj.name)) || compactText(subj.name).includes(norm)) {
      return subj;
    }
  }
  return { name: trimmed, category: '일반선택', aliases: [trimmed] };
}
