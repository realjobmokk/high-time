-- =============================================================================
-- 🎓 HighTime (고교타임) - AWS 서울 리전 기반 PostgreSQL 데이터베이스 스키마 (SQL)
-- Supabase 대시보드의 [SQL Editor] 창에 붙여넣고 [Run]을 누르면 테이블이 자동 생성됩니다.
-- =============================================================================

-- 1. 학생 사용자 및 학교 인증 테이블 (users)
CREATE TABLE IF NOT EXISTS public.users (
  user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  login_id TEXT UNIQUE,
  password TEXT,
  name TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '고2',
  school_id TEXT NOT NULL DEFAULT '',
  school_name TEXT NOT NULL DEFAULT '',
  pass_verified BOOLEAN NOT NULL DEFAULT true,
  cert_verified BOOLEAN NOT NULL DEFAULT true,
  verified_at TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 기존 users 테이블에 아이디(중복 불가)/비밀번호/개인 시간표 컬럼 추가
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS login_id TEXT UNIQUE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS timetable JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. 전국 전공게시판 테이블 (major_posts)
CREATE TABLE IF NOT EXISTS public.major_posts (
  id TEXT PRIMARY KEY,
  major_id TEXT NOT NULL,
  major_name TEXT NOT NULL,
  tag TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author_nickname TEXT NOT NULL,
  author_school TEXT NOT NULL,
  author_grade TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  avatar_color TEXT NOT NULL DEFAULT '#3b82f6',
  likes INTEGER NOT NULL DEFAULT 0,
  scraps INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  is_mine BOOLEAN NOT NULL DEFAULT true,
  created_at_label TEXT NOT NULL DEFAULT '방금 전',
  comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. 우리학교 전용 게시판 테이블 (school_posts)
CREATE TABLE IF NOT EXISTS public.school_posts (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL DEFAULT 'daehyeon',
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT NOT NULL,
  grade TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT true,
  is_mine BOOLEAN NOT NULL DEFAULT true,
  likes INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at_label TEXT NOT NULL DEFAULT '방금 전',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 기존 school_posts 테이블에 댓글(JSONB) 컬럼 추가
ALTER TABLE public.school_posts ADD COLUMN IF NOT EXISTS comments JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4. 1:1 질문 테이블 (direct_questions)
CREATE TABLE IF NOT EXISTS public.direct_questions (
  id TEXT PRIMARY KEY,
  target_author TEXT NOT NULL,
  topic TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  status TEXT NOT NULL DEFAULT '답변대기중',
  created_at_label TEXT NOT NULL DEFAULT '방금 전',
  answered_at_label TEXT,
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. 개발/실습 편의를 위해 Row Level Security(RLS) 읽기/쓰기 허용 정책 설정
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.major_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public access to users" ON public.users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public access to major_posts" ON public.major_posts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public access to school_posts" ON public.school_posts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public access to direct_questions" ON public.direct_questions FOR ALL USING (true) WITH CHECK (true);

-- 6. 1:1 채팅방 및 메시지 전용 테이블 (관계형 분리 구조)
CREATE TABLE IF NOT EXISTS public.chat_rooms (
  id TEXT PRIMARY KEY,
  user_a_key TEXT NOT NULL,
  user_a_name TEXT NOT NULL,
  user_a_school TEXT NOT NULL DEFAULT '',
  user_b_key TEXT NOT NULL,
  user_b_name TEXT NOT NULL,
  user_b_school TEXT NOT NULL DEFAULT '',
  avatar_bg TEXT NOT NULL DEFAULT '#dc2626',
  safety_notice TEXT NOT NULL DEFAULT '개인 연락처(전화번호·SNS) 요구 및 비속어는 자동 차단됩니다.',
  last_message TEXT NOT NULL DEFAULT '',
  last_time TEXT NOT NULL DEFAULT '방금 전',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
  sender_key TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  text TEXT NOT NULL,
  time_label TEXT NOT NULL DEFAULT '방금 전',
  read_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 채팅방별 메시지 시간순 조회 성능 향상을 위한 인덱스
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created
  ON public.chat_messages (room_id, created_at ASC);

-- 채팅 테이블 RLS 허용 정책
ALTER TABLE public.chat_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public access to chat_rooms" ON public.chat_rooms;
CREATE POLICY "Allow public access to chat_rooms" ON public.chat_rooms FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public access to chat_messages" ON public.chat_messages;
CREATE POLICY "Allow public access to chat_messages" ON public.chat_messages FOR ALL USING (true) WITH CHECK (true);

-- Supabase Realtime 실시간 구독 활성화
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_rooms;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.major_posts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.school_posts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 7. 입시 컨설팅 상담 전용 테이블 (admission_consults)
CREATE TABLE IF NOT EXISTS public.admission_consults (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT '수시/학종',
  target_major TEXT NOT NULL DEFAULT '',
  target_school TEXT NOT NULL DEFAULT '',
  grade_average TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  expert_advice TEXT NOT NULL DEFAULT '',
  expert_name TEXT NOT NULL DEFAULT 'HighTime 입시연구소',
  status TEXT NOT NULL DEFAULT '검토중',
  created_at_label TEXT NOT NULL DEFAULT '방금 전',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admission_consults ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public access to admission_consults" ON public.admission_consults;
CREATE POLICY "Allow public access to admission_consults" ON public.admission_consults FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.admission_consults;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- =============================================================================
-- 추가 기능 테이블: 급식 투표, 개인 달력 일정, 프로필 이미지 컬럼
-- =============================================================================

-- 1) 오늘의 급식 대존맛 투표 테이블
CREATE TABLE IF NOT EXISTS public.meal_votes (
  school_id TEXT NOT NULL,
  meal_date TEXT NOT NULL,
  user_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (school_id, meal_date, user_key)
);

-- 2) 사용자 개인 학사일정/시험 일정 동기화 테이블
CREATE TABLE IF NOT EXISTS public.user_calendar_events (
  user_key TEXT PRIMARY KEY,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3) users 테이블에 프로필 이미지(avatar_url) 컬럼 추가 (없을 때만)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 4) 게시글 첨부 이미지(images) JSONB 컬럼 추가 (없을 때만)
ALTER TABLE public.major_posts ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.school_posts ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 5) 게시글 신고 내역 테이블 (전공게시판 · 우리학교 게시판 공용)
CREATE TABLE IF NOT EXISTS public.post_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_type TEXT NOT NULL,
  post_id TEXT NOT NULL,
  post_title TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT,
  reporter_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.post_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public insert to post_reports" ON public.post_reports;
CREATE POLICY "Allow public insert to post_reports" ON public.post_reports FOR ALL USING (true) WITH CHECK (true);


-- =============================================================================
-- 10. 고교학점제(2022 개정 / 2028 대입) 대학별 전공 연계 권장과목 DB
-- - 복합 유니크 키: (university, department, admission_year)
-- - 로컬 PDF 정제 스크립트(scripts/ingest_electives.py)로 일괄 Upsert
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.university_electives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university TEXT NOT NULL,
  college TEXT DEFAULT '',
  department TEXT NOT NULL,
  major_track TEXT NOT NULL, -- cs_ai | med_bio | eng_sci | biz_econ | hum_soc | edu | art_design | general
  admission_year INTEGER NOT NULL DEFAULT 2028,
  curriculum_version TEXT NOT NULL DEFAULT '2022_개정',
  core_recommended TEXT[] NOT NULL DEFAULT '{}',
  recommended TEXT[] NOT NULL DEFAULT '{}',
  source_url TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (university, department, admission_year)
);

CREATE INDEX IF NOT EXISTS idx_uni_electives_lookup
  ON public.university_electives (university, major_track, admission_year);

ALTER TABLE public.university_electives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read university_electives" ON public.university_electives;
CREATE POLICY "Allow public read university_electives"
  ON public.university_electives FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow service upsert university_electives" ON public.university_electives;
CREATE POLICY "Allow service upsert university_electives"
  ON public.university_electives FOR ALL USING (true) WITH CHECK (true);

-- 주요 대학 공식 2028 대입 전공 연계 권장과목 초기 시드 데이터
INSERT INTO public.university_electives
  (university, college, department, major_track, admission_year, core_recommended, recommended, source_url)
VALUES
  ('서울대', '공과대학', '컴퓨터공학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '기하'], ARRAY['확률과 통계', '물리학', '정보'], 'https://admission.snu.ac.kr'),
  ('연세대', '인공지능융합대학', '컴퓨터과학과', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '확률과 통계', '물리학'], ARRAY['기하', '정보'], 'https://admission.yonsei.ac.kr'),
  ('고려대', '정보대학', '컴퓨터학과', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '확률과 통계', '정보'], ARRAY['인공지능 수학', '기하'], 'https://oku.korea.ac.kr'),
  ('성균관대', '소프트웨어융합대학', '소프트웨어학과', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '정보', '확률과 통계'], ARRAY['인공지능 기초', '물리학'], 'https://admission.skku.edu'),
  ('한양대', '공과대학', '컴퓨터소프트웨어학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '정보', '확률과 통계'], ARRAY['인공지능 기초', '물리학'], 'https://go.hanyang.ac.kr'),
  ('KAIST', '공과대학', '전산학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '기하', '물리학', '역학과 에너지'], ARRAY['화학', '정보', '확률과 통계'], 'https://admission.kaist.ac.kr'),
  ('서울대', '의과대학', '의예과', 'med_bio', 2028, ARRAY['생명과학', '화학', '세포와 물질대사', '생물의 유전', '미적분Ⅱ'], ARRAY['기하', '물질과 에너지'], 'https://admission.snu.ac.kr'),
  ('연세대', '의과대학', '의예과', 'med_bio', 2028, ARRAY['생명과학', '화학', '미적분Ⅱ', '세포와 물질대사'], ARRAY['기하', '확률과 통계'], 'https://admission.yonsei.ac.kr'),
  ('중앙대', '약학대학', '약학·생명계열', 'med_bio', 2028, ARRAY['생명과학', '화학', '물질과 에너지', '화학 반응의 세계', '세포와 물질대사', '생물의 유전'], ARRAY['미적분Ⅱ'], 'https://admission.cau.ac.kr'),
  ('경희대', '공과대학', '전자·컴퓨터공학', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '물리학', '역학과 에너지', '정보'], ARRAY['기하', '확률과 통계'], 'https://iphak.khu.ac.kr'),
  ('서강대', '공과대학', '컴퓨터공학', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '물리학'], ARRAY['기하', '확률과 통계', '정보'], 'https://admission.sogang.ac.kr'),
  ('서울시립대', '공과대학', '컴퓨터과학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ'], ARRAY['기하', '확률과 통계', '물리학', '정보'], 'https://admission.uos.ac.kr'),
  ('부산대', '정보의생명공학대학', '정보컴퓨터공학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '정보'], ARRAY['확률과 통계', '기하', '물리학'], 'https://go.pusan.ac.kr'),
  ('경북대', 'IT대학', '컴퓨터학부', 'cs_ai', 2028, ARRAY['미적분Ⅱ', '정보'], ARRAY['확률과 통계', '물리학'], 'https://ipsi1.knu.ac.kr'),
  ('서울대', '인문대학', '인문·사회계열', 'hum_soc', 2028, ARRAY['제2외국어'], ARRAY['사회·문화', '정치와 법', '세계사', '윤리와 사상'], 'https://admission.snu.ac.kr'),
  ('서울대', '경영대학', '경영학과', 'biz_econ', 2028, ARRAY['미적분Ⅰ', '확률과 통계'], ARRAY['경제', '경제 수학', '제2외국어'], 'https://admission.snu.ac.kr'),
  ('연세대', '상경대학', '경제학부', 'biz_econ', 2028, ARRAY['미적분Ⅰ', '확률과 통계', '경제'], ARRAY['경제 수학', '사회·문화'], 'https://admission.yonsei.ac.kr'),
  ('한국외대', '어문대학', '국제·어문계열', 'hum_soc', 2028, ARRAY['심화 영어', '제2외국어', '세계사'], ARRAY['사회·문화', '정치와 법', '경제'], 'https://adms.hufs.ac.kr'),
  ('서울교대', '교육대학', '초등교육과', 'edu', 2028, ARRAY['화법과 언어', '확률과 통계', '사회·문화', '윤리와 사상'], ARRAY['교육학', '심리학', '생명과학'], 'https://admission.snue.ac.kr')
ON CONFLICT (university, department, admission_year) DO UPDATE SET
  core_recommended = EXCLUDED.core_recommended,
  recommended = EXCLUDED.recommended,
  source_url = EXCLUDED.source_url,
  updated_at = NOW();
