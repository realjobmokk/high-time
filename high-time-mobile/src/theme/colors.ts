// HighTime (고교타임) Figma v2.0 에디토리얼 디자인 토큰 (Design Tokens)
export const COLORS = {
  // 배경 (Backgrounds)
  bg: '#f5f7fb', // 시원하고 깨끗한 쿨 화이트 배경
  surface: '#ffffff', // 카드 및 내비게이션 표면
  sageSurface: '#e9eef8', // 홈 오늘의 학교생활 / 채팅 안내 카드 배경 (연한 블루그레이)
  sageCard: '#eef1f7', // 학사일정 / 진로 카드 / 비활성 칩 배경
  sageButton: '#eaeef6', // 1:1 채팅 / 필터 보조 버튼 배경
  searchBg: '#e8ecf4', // 검색 입력창 배경

  // 텍스트 (Typography)
  ink: '#1f2430', // 기본 진한 슬레이트 텍스트
  muted: '#6a7284', // 보조 설명 및 메타 텍스트
  navMuted: '#737b8c', // 비활성 하단 탭 텍스트/아이콘

  // 포인트 컬러 (Accent - 테라코타)
  accent: '#b64832', // 주요 강조 컬러
  accentSoft: '#f6e8e0', // 수능 디데이 뱃지 배경
  accentNavPill: '#f8eae3', // 활성 하단 탭 아이콘 배경

  // 경계선 (Borders)
  border: '#dfe4ee', // 카드 및 리스트 구분선
  navBorder: '#e3e7f0', // 하단 내비게이션 상단 구분선

  // 상태 및 아바타 (Status & Avatars)
  success: '#526044', // 인증 완료 텍스트 및 아바타 텍스트
  avatarGreenBg: '#e4ebf7', // 기본 아바타 배경 1
  avatarWarmBg: '#efe6dc', // 기본 아바타 배경 2
  avatarWarmInk: '#806146', // 기본 아바타 텍스트 2
} as const;
